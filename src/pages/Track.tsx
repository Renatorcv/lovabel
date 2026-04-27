import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { createClient } from "@supabase/supabase-js";
import TripMap from "@/components/TripMap";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Truck, Gauge, Timer, Flag, MapPin, Pause } from "lucide-react";
import { formatDuration } from "@/lib/geo";

// Cliente anônimo separado (sem persistência) — para acesso público sem login
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
const sbAnon = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Trip = any;
type Loc = { lat: number; lng: number; speed_kmh: number; captured_at: string };

export default function Track() {
  const { token } = useParams<{ token: string }>();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [locations, setLocations] = useState<Loc[]>([]);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    document.title = "Rastreamento ao vivo – Checklist Pro";
  }, []);

  useEffect(() => {
    if (!token) return;
    (async () => {
      const { data, error } = await sbAnon.from("trips").select("*").eq("share_token", token).maybeSingle();
      if (error || !data) { setNotFound(true); return; }
      setTrip(data);
      const { data: locs } = await sbAnon
        .from("trip_locations").select("lat,lng,speed_kmh,captured_at")
        .eq("trip_id", data.id).order("captured_at");
      setLocations((locs as Loc[]) ?? []);
    })();
  }, [token]);

  // Realtime
  useEffect(() => {
    if (!trip) return;
    const ch = sbAnon
      .channel(`track-${trip.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "trip_locations", filter: `trip_id=eq.${trip.id}` },
        (payload) => setLocations((p) => [...p, payload.new as Loc]))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips", filter: `id=eq.${trip.id}` },
        (payload) => setTrip(payload.new))
      .subscribe();
    return () => { sbAnon.removeChannel(ch); };
  }, [trip?.id]);

  const current = useMemo(() => locations.length ? { lat: locations.at(-1)!.lat, lng: locations.at(-1)!.lng } : null, [locations]);
  const lastSpeed = locations.at(-1)?.speed_kmh ?? 0;

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="p-6 text-center max-w-md">
          <h1 className="text-2xl font-bold">Link inválido</h1>
          <p className="text-muted-foreground mt-2">Esta viagem não foi encontrada ou o link expirou.</p>
        </Card>
      </div>
    );
  }
  if (!trip) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando…</div>;
  }

  const statusMap: Record<string, { label: string; cls: string }> = {
    em_viagem: { label: "🟢 Em viagem", cls: "bg-success text-success-foreground" },
    chegada_pendente: { label: "🟡 Aguardando chegada", cls: "bg-accent text-accent-foreground" },
    concluida: { label: "✅ Concluída", cls: "" },
    em_andamento: { label: "Preparando saída", cls: "" },
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-primary text-primary-foreground px-4 py-3 flex items-center gap-3">
        <Truck className="h-6 w-6" />
        <div className="flex-1">
          <h1 className="font-bold leading-tight">Checklist Pro – Rastreamento ao vivo</h1>
          <p className="text-xs opacity-80">Chassi {trip.chassi ?? "—"} • {trip.plate ?? trip.vehicle ?? ""}</p>
        </div>
        <Badge className={statusMap[trip.status]?.cls}>{statusMap[trip.status]?.label ?? trip.status}</Badge>
      </header>

      <div className="p-3 space-y-3 max-w-5xl mx-auto">
        <TripMap
          plannedRoute={(trip.planned_route as [number, number][]) ?? []}
          traveled={locations.map((l) => ({ lat: l.lat, lng: l.lng }))}
          current={current}
          height="55vh"
          follow
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Stat icon={Gauge} label="Distância" value={`${Number(trip.distance_km ?? 0).toFixed(2)} km`} />
          <Stat icon={Gauge} label="Vel. atual" value={`${Number(lastSpeed).toFixed(0)} km/h`} />
          <Stat icon={Gauge} label="Vel. máx" value={`${Number(trip.max_speed ?? 0).toFixed(0)} km/h`} />
          <Stat icon={Gauge} label="Vel. média" value={`${Number(trip.avg_speed ?? 0).toFixed(0)} km/h`} />
          <Stat icon={Timer} label="Tempo rodando" value={formatDuration(trip.moving_seconds ?? 0)} />
          <Stat icon={Pause} label="Tempo parado" value={formatDuration(trip.paused_seconds ?? 0)} />
          <Stat icon={Flag} label="Paradas" value={String(trip.stops_count ?? 0)} />
          <Stat icon={MapPin} label="Destino" value={trip.destination ?? "—"} />
        </div>

        <Card className="p-3 text-xs text-muted-foreground text-center">
          Esta página atualiza em tempo real conforme o motorista se movimenta.
        </Card>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <Card className="p-3">
      <Icon className="h-4 w-4 text-muted-foreground" />
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">{label}</p>
      <p className="font-bold tabular-nums truncate">{value}</p>
    </Card>
  );
}
