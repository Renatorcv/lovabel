import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Download, Loader2, RefreshCw, MapPin, Gauge, Timer, Pause, Flag, Truck, Share2 } from "lucide-react";
import { toast } from "sonner";
import TripMap from "@/components/TripMap";
import { formatDuration } from "@/lib/geo";

type ItemRow = {
  item_id: string; answer: string; photo_url: string | null; observation: string | null;
  phase: "saida" | "chegada";
  checklist_items: { label: string; category: string; position: number } | null;
};

export default function ViagemDetalhe() {
  const { id } = useParams();
  const [trip, setTrip] = useState<any>(null);
  const [rows, setRows] = useState<ItemRow[]>([]);
  const [locations, setLocations] = useState<{ lat: number; lng: number }[]>([]);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);

  async function load() {
    setLoading(true);
    const { data: t } = await supabase.from("trips").select("*").eq("id", id!).maybeSingle();
    setTrip(t);
    const { data: r } = await supabase
      .from("trip_responses")
      .select("item_id, answer, photo_url, observation, phase, checklist_items(label, category, position)")
      .eq("trip_id", id!);
    const sorted = ((r ?? []) as any[]).sort((a, b) => (a.checklist_items?.position ?? 0) - (b.checklist_items?.position ?? 0));
    for (const row of sorted) {
      if (row.photo_url && !row.photo_url.startsWith("http")) {
        const { data } = await supabase.storage.from("checklist-photos").createSignedUrl(row.photo_url, 3600);
        row.photo_url = data?.signedUrl ?? null;
      }
    }
    setRows([...sorted as ItemRow[]]);

    const { data: locs } = await supabase
      .from("trip_locations").select("lat,lng").eq("trip_id", id!).order("captured_at");
    setLocations((locs as any[]) ?? []);

    const { data: pdf } = await supabase.from("trip_pdfs").select("storage_path").eq("trip_id", id!).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (pdf) {
      const { data: signed } = await supabase.storage.from("trip-pdfs").createSignedUrl(pdf.storage_path, 3600);
      setPdfUrl(signed?.signedUrl ?? null);
    } else setPdfUrl(null);
    setLoading(false);
  }

  useEffect(() => { load(); }, [id]);

  async function regenerate() {
    setRegenerating(true);
    const { error } = await supabase.functions.invoke("generate-trip-pdf", { body: { trip_id: id } });
    setRegenerating(false);
    if (error) return toast.error("Erro ao gerar PDF");
    toast.success("PDF gerado");
    load();
  }

  function shareLink() {
    if (!trip?.share_token) return;
    const url = `${window.location.origin}/track/${trip.share_token}`;
    navigator.clipboard.writeText(url);
    toast.success("Link de rastreamento copiado");
  }

  const phases = useMemo(() => ({
    saida: rows.filter(r => (r.phase ?? "saida") === "saida"),
    chegada: rows.filter(r => r.phase === "chegada"),
  }), [rows]);

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!trip) return <p>Viagem não encontrada.</p>;

  const statusBadge = trip.status === "concluida"
    ? "bg-success text-success-foreground"
    : trip.status === "em_viagem" ? "bg-primary text-primary-foreground" : "";

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Viagem</p>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Truck className="h-6 w-6 text-primary" />
            {trip.vehicle ?? "—"} {trip.plate ? `· ${trip.plate}` : ""}
          </h1>
          <p className="text-xs text-muted-foreground">Chassi {trip.chassi ?? "—"} · iniciada em {new Date(trip.started_at).toLocaleString("pt-BR")}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Badge className={statusBadge}>{trip.status}</Badge>
          {trip.share_token && <Button variant="outline" size="sm" onClick={shareLink}><Share2 className="h-4 w-4 mr-1.5" />Link público</Button>}
          {pdfUrl
            ? <Button asChild><a href={pdfUrl} target="_blank" rel="noreferrer"><Download className="h-4 w-4 mr-1.5" /> Baixar PDF</a></Button>
            : <Button onClick={regenerate} disabled={regenerating}>{regenerating ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1.5" />} Gerar PDF</Button>
          }
          {pdfUrl && <Button variant="outline" onClick={regenerate} disabled={regenerating}><RefreshCw className="h-4 w-4" /></Button>}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat icon={Gauge} label="Distância" value={`${Number(trip.distance_km ?? 0).toFixed(2)} km`} />
        <Stat icon={Gauge} label="Vel. média" value={`${Number(trip.avg_speed ?? 0).toFixed(0)} km/h`} />
        <Stat icon={Gauge} label="Vel. máx" value={`${Number(trip.max_speed ?? 0).toFixed(0)} km/h`} />
        <Stat icon={Timer} label="Rodando" value={formatDuration(trip.moving_seconds ?? 0)} />
        <Stat icon={Pause} label="Parado" value={formatDuration(trip.paused_seconds ?? 0)} />
        <Stat icon={Flag} label="Paradas" value={String(trip.stops_count ?? 0)} />
        <Stat icon={MapPin} label="Destino" value={trip.destination ?? "—"} />
        <Stat icon={Truck} label="Motorista" value={trip.driver_id?.slice(0, 8) ?? "—"} />
      </div>

      {/* Mapa */}
      {(locations.length > 0 || (trip.planned_route && trip.planned_route.length)) && (
        <Card className="p-3 shadow-card">
          <h2 className="font-semibold mb-2 flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" /> Rota percorrida</h2>
          <TripMap
            plannedRoute={(trip.planned_route as [number, number][]) ?? []}
            traveled={locations}
            current={locations.at(-1) ?? null}
            height="50vh"
          />
        </Card>
      )}

      {/* Checklists */}
      <Tabs defaultValue="saida">
        <TabsList>
          <TabsTrigger value="saida">Checklist Saída ({phases.saida.length})</TabsTrigger>
          <TabsTrigger value="chegada">Checklist Chegada ({phases.chegada.length})</TabsTrigger>
        </TabsList>
        {(["saida", "chegada"] as const).map((p) => (
          <TabsContent value={p} key={p}>
            <Card className="p-4 shadow-card">
              {phases[p].length === 0
                ? <p className="text-muted-foreground text-sm">Nenhuma resposta nesta fase.</p>
                : <ul className="divide-y divide-border">
                    {phases[p].map((r) => (
                      <li key={r.item_id} className="py-2 flex items-center justify-between gap-3 text-sm">
                        <div className="flex-1">
                          <p className="font-medium">{r.checklist_items?.position}. {r.checklist_items?.label}</p>
                          {r.observation && <p className="text-xs text-muted-foreground">{r.observation}</p>}
                        </div>
                        <Badge variant="outline" className={r.answer === "sim" ? "border-success text-success" : "border-destructive text-destructive"}>
                          {r.answer.toUpperCase()}
                        </Badge>
                        {r.photo_url && <a href={r.photo_url} target="_blank" rel="noreferrer"><img loading="lazy" src={r.photo_url} alt="" className="h-12 w-12 object-cover rounded" /></a>}
                      </li>
                    ))}
                  </ul>
              }
            </Card>
          </TabsContent>
        ))}
      </Tabs>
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
