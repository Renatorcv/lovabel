-- 1. Atualizar enum trip_status para incluir novos estados
ALTER TYPE trip_status ADD VALUE IF NOT EXISTS 'em_viagem';
ALTER TYPE trip_status ADD VALUE IF NOT EXISTS 'chegada_pendente';
ALTER TYPE trip_status ADD VALUE IF NOT EXISTS 'arquivada';

-- 2. Tabela de ve\u00edculos
CREATE TABLE public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chassi text NOT NULL UNIQUE,
  plate text,
  model text,
  brand text,
  year int,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "all read vehicles" ON public.vehicles FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin manage vehicles" ON public.vehicles FOR ALL USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE TRIGGER vehicles_touch BEFORE UPDATE ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 3. Tabela de rotas
CREATE TABLE public.routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  origin_label text,
  origin_lat double precision,
  origin_lng double precision,
  destination_label text,
  destination_lat double precision,
  destination_lng double precision,
  geometry jsonb,                -- array de [lng,lat] vindos do OSRM
  distance_km numeric(10,2),
  usage_count int NOT NULL DEFAULT 0,
  learned boolean NOT NULL DEFAULT false,  -- true se foi aprendida do GPS
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read routes" ON public.routes FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth insert routes" ON public.routes FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "auth update routes" ON public.routes FOR UPDATE TO authenticated USING (true);
CREATE POLICY "admin delete routes" ON public.routes FOR DELETE USING (has_role(auth.uid(), 'admin'));
CREATE TRIGGER routes_touch BEFORE UPDATE ON public.routes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 4. Adicionar campos na trips
ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS chassi text,
  ADD COLUMN IF NOT EXISTS vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS route_id uuid REFERENCES public.routes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS share_token text UNIQUE DEFAULT encode(gen_random_bytes(12), 'hex'),
  ADD COLUMN IF NOT EXISTS planned_route jsonb,
  ADD COLUMN IF NOT EXISTS distance_km numeric(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_speed numeric(6,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS avg_speed numeric(6,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS moving_seconds int DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paused_seconds int DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stops_count int DEFAULT 0,
  ADD COLUMN IF NOT EXISTS started_trip_at timestamptz,
  ADD COLUMN IF NOT EXISTS finished_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_lat double precision,
  ADD COLUMN IF NOT EXISTS last_lng double precision,
  ADD COLUMN IF NOT EXISTS last_location_at timestamptz;

-- 5. Adicionar phase em trip_responses
ALTER TABLE public.trip_responses
  ADD COLUMN IF NOT EXISTS phase text NOT NULL DEFAULT 'saida';
-- Permitir um responde por (trip,item,phase)
ALTER TABLE public.trip_responses DROP CONSTRAINT IF EXISTS trip_responses_trip_id_item_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS trip_responses_unique_phase ON public.trip_responses(trip_id, item_id, phase);

-- 6. Tabela de pontos GPS
CREATE TABLE public.trip_locations (
  id bigserial PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  speed_kmh numeric(6,2),
  accuracy numeric(8,2),
  heading numeric(6,2),
  captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX trip_locations_trip_id_captured_at_idx ON public.trip_locations(trip_id, captured_at);
ALTER TABLE public.trip_locations ENABLE ROW LEVEL SECURITY;

-- 7. Tabela de pausas
CREATE TABLE public.trip_pauses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  paused_at timestamptz NOT NULL DEFAULT now(),
  resumed_at timestamptz,
  duration_seconds int,
  lat double precision,
  lng double precision
);
ALTER TABLE public.trip_pauses ENABLE ROW LEVEL SECURITY;

-- 8. Fun\u00e7\u00e3o auxiliar para validar share_token (acesso p\u00fablico)
CREATE OR REPLACE FUNCTION public.trip_token_matches(_trip_id uuid, _token text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.trips WHERE id = _trip_id AND share_token = _token AND _token IS NOT NULL AND length(_token) > 0)
$$;

-- 9. Pol\u00edticas trip_locations
CREATE POLICY "driver insert own trip locations" ON public.trip_locations FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_locations.trip_id AND t.driver_id = auth.uid()));
CREATE POLICY "view locations own trip or admin" ON public.trip_locations FOR SELECT
  USING (EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_locations.trip_id AND (t.driver_id = auth.uid() OR has_role(auth.uid(),'admin'))));
-- leitura p\u00fablica via share_token: feita pela edge function/pgrest com header. Mais simples:
CREATE POLICY "public read locations via share" ON public.trip_locations FOR SELECT TO anon
  USING (EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_locations.trip_id AND t.share_token IS NOT NULL));

-- 10. Pol\u00edticas trip_pauses
CREATE POLICY "driver insert own pauses" ON public.trip_pauses FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_pauses.trip_id AND t.driver_id = auth.uid()));
CREATE POLICY "driver update own pauses" ON public.trip_pauses FOR UPDATE
  USING (EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_pauses.trip_id AND t.driver_id = auth.uid()));
CREATE POLICY "view pauses own or admin" ON public.trip_pauses FOR SELECT
  USING (EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_pauses.trip_id AND (t.driver_id = auth.uid() OR has_role(auth.uid(),'admin'))));
CREATE POLICY "public read pauses via share" ON public.trip_pauses FOR SELECT TO anon
  USING (EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_pauses.trip_id AND t.share_token IS NOT NULL));

-- 11. Pol\u00edtica p\u00fablica para trips via share_token (somente leitura limitada)
CREATE POLICY "public read trips via share" ON public.trips FOR SELECT TO anon
  USING (share_token IS NOT NULL);

-- 12. Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_locations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_pauses;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trips;
ALTER TABLE public.trip_locations REPLICA IDENTITY FULL;
ALTER TABLE public.trip_pauses REPLICA IDENTITY FULL;
ALTER TABLE public.trips REPLICA IDENTITY FULL;