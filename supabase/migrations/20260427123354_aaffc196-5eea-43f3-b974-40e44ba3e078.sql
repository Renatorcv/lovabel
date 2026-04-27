
-- ============ ENUMS ============
CREATE TYPE public.app_role AS ENUM ('admin', 'motorista');
CREATE TYPE public.item_category AS ENUM ('obrigatorio', 'avaria');
CREATE TYPE public.trip_status AS ENUM ('em_andamento', 'concluida');

-- ============ PROFILES ============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ============ USER ROLES ============
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

-- ============ CHECKLIST ITEMS (admin-managed) ============
CREATE TABLE public.checklist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL,
  category public.item_category NOT NULL,
  position INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.checklist_items ENABLE ROW LEVEL SECURITY;

-- ============ TRIPS ============
CREATE TABLE public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vehicle TEXT,
  plate TEXT,
  destination TEXT,
  notes TEXT,
  status public.trip_status NOT NULL DEFAULT 'em_andamento',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
CREATE INDEX trips_driver_idx ON public.trips(driver_id);

-- ============ TRIP RESPONSES ============
CREATE TABLE public.trip_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.checklist_items(id) ON DELETE CASCADE,
  answer TEXT NOT NULL,            -- 'sim' | 'nao' | 'falta'
  photo_url TEXT,
  observation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (trip_id, item_id)
);
ALTER TABLE public.trip_responses ENABLE ROW LEVEL SECURITY;

-- ============ TRIP PDFS ============
CREATE TABLE public.trip_pdfs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.trip_pdfs ENABLE ROW LEVEL SECURITY;

-- ============ RLS POLICIES ============
-- profiles
CREATE POLICY "view own profile or admin" ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "update own profile" ON public.profiles FOR UPDATE
  USING (auth.uid() = id);
CREATE POLICY "admin update any profile" ON public.profiles FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "insert own profile" ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- user_roles
CREATE POLICY "view own roles" ON public.user_roles FOR SELECT
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admin manage roles" ON public.user_roles FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- checklist_items: all logged-in read; admin writes
CREATE POLICY "all read items" ON public.checklist_items FOR SELECT
  TO authenticated USING (true);
CREATE POLICY "admin manage items" ON public.checklist_items FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- trips
CREATE POLICY "driver view own trips" ON public.trips FOR SELECT
  USING (auth.uid() = driver_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "driver insert own trip" ON public.trips FOR INSERT
  WITH CHECK (auth.uid() = driver_id);
CREATE POLICY "driver update own trip" ON public.trips FOR UPDATE
  USING (auth.uid() = driver_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admin delete trip" ON public.trips FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));

-- trip_responses
CREATE POLICY "view responses for own trip or admin" ON public.trip_responses FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND (t.driver_id = auth.uid() OR public.has_role(auth.uid(),'admin'))));
CREATE POLICY "insert responses to own trip" ON public.trip_responses FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND t.driver_id = auth.uid()));
CREATE POLICY "update responses to own trip" ON public.trip_responses FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND (t.driver_id = auth.uid() OR public.has_role(auth.uid(),'admin'))));

-- trip_pdfs
CREATE POLICY "view pdfs own trip or admin" ON public.trip_pdfs FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND (t.driver_id = auth.uid() OR public.has_role(auth.uid(),'admin'))));
CREATE POLICY "insert pdf own trip" ON public.trip_pdfs FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND t.driver_id = auth.uid()));

-- ============ TRIGGER: auto-create profile + default role on signup ============
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)));
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'motorista');
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- updated_at trigger for profiles
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============ STORAGE BUCKETS ============
INSERT INTO storage.buckets (id, name, public) VALUES ('checklist-photos','checklist-photos', true)
  ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('trip-pdfs','trip-pdfs', false)
  ON CONFLICT (id) DO NOTHING;

-- Photos: anyone authenticated can view (public bucket); driver uploads under their uid folder
CREATE POLICY "public read photos" ON storage.objects FOR SELECT
  USING (bucket_id = 'checklist-photos');
CREATE POLICY "auth upload photos" ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (bucket_id = 'checklist-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "auth update own photos" ON storage.objects FOR UPDATE
  TO authenticated USING (bucket_id = 'checklist-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

-- PDFs: driver of trip and admins can read; service writes
CREATE POLICY "read own pdfs" ON storage.objects FOR SELECT
  TO authenticated USING (
    bucket_id = 'trip-pdfs' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.has_role(auth.uid(),'admin')
    )
  );
CREATE POLICY "insert own pdfs" ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (
    bucket_id = 'trip-pdfs' AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============ SEED CHECKLIST ITEMS (28 do anexo) ============
INSERT INTO public.checklist_items (label, category, position) VALUES
  ('CHAVE DE IGNIÇÃO','obrigatorio',1),
  ('CHAVES DE TANQUE','obrigatorio',2),
  ('CHAVE DE PORTAS','obrigatorio',3),
  ('CHAVE DE ARLA','obrigatorio',4),
  ('MACACO','obrigatorio',5),
  ('TRIÂNGULO','obrigatorio',6),
  ('CHAVE DE RODA','obrigatorio',7),
  ('ESTEPE','obrigatorio',8),
  ('TAMPA DE COMBUSTÍVEL','obrigatorio',9),
  ('REBOCADOR','obrigatorio',10),
  ('CAMBÃO','obrigatorio',11),
  ('EXTINTOR','obrigatorio',12),
  ('MANUAL DA FÁBRICA','obrigatorio',13),
  ('MANUAL DO RÁDIO','obrigatorio',14),
  ('RÁDIO','obrigatorio',15),
  ('MICROFONE','obrigatorio',16),
  ('DISCO E TACÓGRAFO','obrigatorio',17),
  ('CHAVE DO TANQUE DE ARLA','obrigatorio',18),
  ('DOCUMENTAÇÃO DO VEÍCULO','obrigatorio',19),
  ('DOCUMENTOS PESSOAIS DO MOTORISTA','obrigatorio',20),
  ('PARA-CHOQUE TRASEIRO','avaria',21),
  ('PARA-CHOQUE DIANTEIRO','avaria',22),
  ('ESPELHO RETROVISOR DIREITO','avaria',23),
  ('ESPELHO RETROVISOR ESQUERDO','avaria',24),
  ('LATERAL LADO DIREITO','avaria',25),
  ('LATERAL LADO ESQUERDO','avaria',26),
  ('PNEUS','avaria',27),
  ('BATERIA','avaria',28);
