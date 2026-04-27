import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTripTracker } from "@/hooks/useTripTracker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Camera, CheckCircle2, Loader2, ListChecks, AlertTriangle, Play, Pause, StopCircle,
  History, MapPin, Share2, Truck, Gauge, Timer, Flag,
} from "lucide-react";
import TripMap from "@/components/TripMap";
import { formatDuration, osrmRoute } from "@/lib/geo";

type Item = { id: string; label: string; category: "obrigatorio" | "avaria"; position: number };
type Resp = { answer: "sim" | "nao" | "falta" | null; photo_url: string | null; observation: string };
type Vehicle = { id: string; chassi: string; plate: string | null; model: string | null };
type Phase = "saida" | "em_viagem" | "chegada" | "concluida";

export default function Motorista() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [items, setItems] = useState<Item[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [tripId, setTripId] = useState<string | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("saida");
  const [chassi, setChassi] = useState("");
  const [plate, setPlate] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [destination, setDestination] = useState("");
  const [destLatLng, setDestLatLng] = useState<{ lat: number; lng: number } | null>(null);
  const [originLatLng, setOriginLatLng] = useState<{ lat: number; lng: number } | null>(null);
  const [plannedRoute, setPlannedRoute] = useState<[number, number][]>([]);
  const [notes, setNotes] = useState("");
  const [responses, setResponses] = useState<Record<string, Record<"saida" | "chegada", Resp>>>({});
  const [busy, setBusy] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [paused, setPaused] = useState(false);
  const [pauseId, setPauseId] = useState<string | null>(null);
  const [stopsCount, setStopsCount] = useState(0);
  const [pausedSeconds, setPausedSeconds] = useState(0);
  const [pauseStart, setPauseStart] = useState<number | null>(null);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const tracker = useTripTracker({ tripId, enabled: phase === "em_viagem", paused });

  useEffect(() => {
    document.title = "Motorista – Checklist Pro";
    (async () => {
      const [{ data: it }, { data: vh }, { data: trips }] = await Promise.all([
        supabase.from("checklist_items").select("*").eq("active", true).order("position"),
        supabase.from("vehicles").select("id,chassi,plate,model").eq("active", true).order("chassi"),
        supabase
          .from("trips")
          .select("*, trip_responses(item_id, answer, photo_url, observation, phase)")
          .eq("driver_id", user!.id)
          .in("status", ["em_andamento", "em_viagem", "chegada_pendente"])
          .order("started_at", { ascending: false })
          .limit(1),
      ]);
      setItems((it as Item[]) ?? []);
      setVehicles((vh as Vehicle[]) ?? []);

      const active = trips?.[0];
      if (active) {
        setTripId(active.id);
        setShareToken(active.share_token);
        setChassi(active.chassi ?? "");
        setPlate(active.plate ?? "");
        setVehicleModel(active.vehicle ?? "");
        setDestination(active.destination ?? "");
        setNotes(active.notes ?? "");
        setStopsCount(active.stops_count ?? 0);
        setPausedSeconds(active.paused_seconds ?? 0);
        if (active.planned_route) setPlannedRoute(active.planned_route as [number, number][]);
        const r: Record<string, Record<"saida" | "chegada", Resp>> = {};
        (active as any).trip_responses?.forEach((x: any) => {
          if (!r[x.item_id]) r[x.item_id] = { saida: emptyResp(), chegada: emptyResp() };
          r[x.item_id][x.phase as "saida" | "chegada"] = {
            answer: x.answer, photo_url: x.photo_url, observation: x.observation ?? "",
          };
        });
        setResponses(r);
        if (active.status === "em_viagem") setPhase("em_viagem");
        else if (active.status === "chegada_pendente") setPhase("chegada");
        else setPhase("saida");
      }
    })();
  }, [user]);

  const obligatorios = useMemo(() => items.filter((i) => i.category === "obrigatorio"), [items]);
  const avarias = useMemo(() => items.filter((i) => i.category === "avaria"), [items]);
  const total = items.length;

  const currentPhaseKey: "saida" | "chegada" = phase === "chegada" ? "chegada" : "saida";
  const filled = items.filter((i) => responses[i.id]?.[currentPhaseKey]?.answer).length;
  const progress = total ? Math.round((filled / total) * 100) : 0;

  function emptyResp(): Resp { return { answer: null, photo_url: null, observation: "" }; }

  async function getCurrentLatLng(): Promise<{ lat: number; lng: number } | null> {
    return new Promise((resolve) => {
      if (!("geolocation" in navigator)) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  async function ensureTrip(): Promise<string | null> {
    if (tripId) return tripId;
    if (!chassi.trim()) { toast.error("Informe o número do chassi."); return null; }
    const { data, error } = await supabase
      .from("trips")
      .insert({
        driver_id: user!.id,
        chassi: chassi.toUpperCase().trim(),
        plate: plate.toUpperCase().trim() || null,
        vehicle: vehicleModel || null,
        destination: destination || null,
        notes: notes || null,
      })
      .select("id, share_token")
      .single();
    if (error) { toast.error(error.message); return null; }
    setTripId(data.id);
    setShareToken(data.share_token);
    return data.id;
  }

  async function setAnswer(item: Item, ans: "sim" | "nao" | "falta") {
    const tid = await ensureTrip();
    if (!tid) return;
    const cur = responses[item.id]?.[currentPhaseKey] ?? emptyResp();
    const next: Resp = { ...cur, answer: ans };
    setResponses((r) => ({
      ...r,
      [item.id]: { ...(r[item.id] ?? { saida: emptyResp(), chegada: emptyResp() }), [currentPhaseKey]: next },
    }));
    const { error } = await supabase.from("trip_responses").upsert(
      { trip_id: tid, item_id: item.id, answer: ans, photo_url: cur.photo_url, observation: cur.observation, phase: currentPhaseKey },
      { onConflict: "trip_id,item_id,phase" }
    );
    if (error) toast.error(error.message);
  }

  async function uploadPhoto(item: Item, file: File) {
    const tid = await ensureTrip();
    if (!tid) return;
    setBusy(true);
    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `${user!.id}/${tid}/${currentPhaseKey}-${item.id}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("checklist-photos").upload(path, file, { upsert: true });
    if (upErr) { setBusy(false); return toast.error(upErr.message); }
    const { data: signed } = await supabase.storage.from("checklist-photos").createSignedUrl(path, 60 * 60 * 24 * 7);
    const url = signed?.signedUrl ?? null;
    const cur = responses[item.id]?.[currentPhaseKey] ?? emptyResp();
    setResponses((r) => ({
      ...r,
      [item.id]: { ...(r[item.id] ?? { saida: emptyResp(), chegada: emptyResp() }), [currentPhaseKey]: { ...cur, photo_url: url } },
    }));
    await supabase.from("trip_responses").upsert(
      { trip_id: tid, item_id: item.id, answer: cur.answer ?? "sim", photo_url: path, observation: cur.observation, phase: currentPhaseKey },
      { onConflict: "trip_id,item_id,phase" }
    );
    setBusy(false);
    toast.success("Foto enviada");
  }

  async function startTrip() {
    if (!tripId) return;
    if (filled < total) return toast.error(`Complete o checklist de saída (${filled}/${total})`);
    setBusy(true);
    const origin = await getCurrentLatLng();
    setOriginLatLng(origin);

    // Geocode rápido do destino via Nominatim (gratuito)
    let dest: { lat: number; lng: number } | null = null;
    if (destination.trim()) {
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(destination)}`);
        const j = await r.json();
        if (j[0]) dest = { lat: parseFloat(j[0].lat), lng: parseFloat(j[0].lon) };
      } catch {}
    }
    setDestLatLng(dest);

    let route: [number, number][] = [];
    if (origin && dest) {
      const r = await osrmRoute(origin, dest);
      if (r) route = r.coords;
    }
    setPlannedRoute(route);

    await supabase.from("trips").update({
      status: "em_viagem",
      started_trip_at: new Date().toISOString(),
      planned_route: route.length ? route : null,
    }).eq("id", tripId);

    setPhase("em_viagem");
    setBusy(false);
    toast.success("Viagem iniciada — rastreamento GPS ativo");
  }

  async function togglePause() {
    if (!tripId) return;
    if (!paused) {
      const loc = await getCurrentLatLng();
      const { data } = await supabase.from("trip_pauses").insert({
        trip_id: tripId, lat: loc?.lat, lng: loc?.lng,
      }).select("id").single();
      setPauseId(data?.id ?? null);
      setPauseStart(Date.now());
      setPaused(true);
      setStopsCount((n) => n + 1);
      await supabase.from("trips").update({ stops_count: stopsCount + 1 }).eq("id", tripId);
      toast.info("Viagem pausada");
    } else {
      const dur = pauseStart ? Math.floor((Date.now() - pauseStart) / 1000) : 0;
      if (pauseId) {
        await supabase.from("trip_pauses").update({
          resumed_at: new Date().toISOString(), duration_seconds: dur,
        }).eq("id", pauseId);
      }
      const newPaused = pausedSeconds + dur;
      setPausedSeconds(newPaused);
      await supabase.from("trips").update({ paused_seconds: newPaused }).eq("id", tripId);
      setPaused(false); setPauseId(null); setPauseStart(null);
      toast.success("Viagem retomada");
    }
  }

  async function finishTrip() {
    if (!tripId) return;
    setBusy(true);
    await supabase.from("trips").update({
      status: "chegada_pendente",
      finished_at: new Date().toISOString(),
      distance_km: Number(tracker.distanceKm.toFixed(2)),
      max_speed: Number(tracker.maxSpeed.toFixed(2)),
      avg_speed: Number(tracker.avgSpeed.toFixed(2)),
      moving_seconds: tracker.movingSeconds,
    }).eq("id", tripId);
    setPhase("chegada");
    setBusy(false);
    toast.success("Viagem finalizada — preencha o checklist de chegada");
  }

  async function archiveTrip() {
    if (!tripId) return;
    if (filled < total) return toast.error(`Complete o checklist de chegada (${filled}/${total})`);
    setCompleting(true);
    await supabase.from("trips").update({
      status: "concluida", completed_at: new Date().toISOString(),
    }).eq("id", tripId);
    const { error: fnErr } = await supabase.functions.invoke("generate-trip-pdf", { body: { trip_id: tripId } });
    setCompleting(false);
    if (fnErr) toast.error("Arquivada, mas houve erro ao gerar o PDF.");
    else toast.success("Viagem arquivada com sucesso!");
    nav(`/viagem/${tripId}`);
  }

  function copyShareLink() {
    if (!shareToken) return;
    const url = `${window.location.origin}/track/${shareToken}`;
    navigator.clipboard.writeText(url);
    toast.success("Link copiado! Compartilhe com quem quiser.");
  }

  // ============ RENDERS ============
  const renderRow = (item: Item) => {
    const r = responses[item.id]?.[currentPhaseKey];
    const isAvaria = item.category === "avaria";
    return (
      <Card key={item.id} className="p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3 shadow-card">
        <div className="text-xs font-mono text-muted-foreground w-6">{item.position}</div>
        <div className="flex-1">
          <p className="font-medium text-sm">{item.label}</p>
          {r?.photo_url && <a href={r.photo_url} target="_blank" rel="noreferrer" className="text-[11px] text-primary underline">ver foto</a>}
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant={r?.answer === "sim" ? "default" : "outline"}
            onClick={() => setAnswer(item, "sim")}
            className={r?.answer === "sim" ? "bg-success hover:bg-success/90 text-success-foreground" : ""}>SIM</Button>
          <Button type="button" size="sm"
            variant={r?.answer === (isAvaria ? "nao" : "falta") ? "default" : "outline"}
            onClick={() => setAnswer(item, isAvaria ? "nao" : "falta")}
            className={r?.answer === (isAvaria ? "nao" : "falta") ? "bg-destructive hover:bg-destructive/90 text-destructive-foreground" : ""}>
            {isAvaria ? "NÃO" : "FALTA"}
          </Button>
          <input ref={(el) => (fileInputs.current[item.id] = el)}
            type="file" accept="image/*" capture="environment" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadPhoto(item, f); e.currentTarget.value = ""; }} />
          <Button type="button" size="sm" variant="secondary" onClick={() => fileInputs.current[item.id]?.click()}>
            <Camera className="h-4 w-4" />
          </Button>
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Acesso Motorista</p>
          <h1 className="text-3xl font-bold flex items-center gap-2"><Truck className="h-7 w-7 text-primary" /> Painel do Motorista</h1>
          <PhaseBadge phase={phase} />
        </div>
        <Button asChild variant="outline"><Link to="/historico"><History className="h-4 w-4 mr-1.5" />Minhas viagens</Link></Button>
      </div>

      {/* Dados da viagem */}
      {phase === "saida" && (
        <Card className="p-4 shadow-card">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Label>Chassi do veículo *</Label>
              <Input value={chassi} onChange={(e) => setChassi(e.target.value.toUpperCase())} placeholder="Ex: 9BWZZZ377VT004251" disabled={!!tripId} list="chassi-options" />
              <datalist id="chassi-options">
                {vehicles.map((v) => <option key={v.id} value={v.chassi}>{v.model} {v.plate ? `– ${v.plate}` : ""}</option>)}
              </datalist>
            </div>
            <div><Label>Placa</Label><Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="ABC-1D23" disabled={!!tripId} /></div>
            <div><Label>Modelo</Label><Input value={vehicleModel} onChange={(e) => setVehicleModel(e.target.value)} placeholder="Ex: VW Constellation" disabled={!!tripId} /></div>
            <div className="sm:col-span-2"><Label>Destino</Label><Input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Cidade / endereço (será roteado automaticamente)" disabled={!!tripId} /></div>
            <div className="sm:col-span-2"><Label>Observações</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!!tripId} /></div>
          </div>
        </Card>
      )}

      {/* Mapa em tempo real (durante viagem ou após) */}
      {(phase === "em_viagem" || phase === "chegada") && (
        <>
          <Card className="p-4 shadow-card">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <h2 className="font-bold flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" /> Rastreamento ao vivo</h2>
              <Button variant="outline" size="sm" onClick={copyShareLink}><Share2 className="h-4 w-4 mr-1.5" />Compartilhar localização</Button>
            </div>
            <TripMap
              plannedRoute={plannedRoute}
              traveled={tracker.points}
              current={tracker.current ?? originLatLng}
              origin={originLatLng}
              destination={destLatLng}
              follow={phase === "em_viagem"}
              height="45vh"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-center">
              <Stat icon={Gauge} label="Distância" value={`${tracker.distanceKm.toFixed(2)} km`} />
              <Stat icon={Gauge} label="Vel. atual" value={`${tracker.points.at(-1)?.speed_kmh.toFixed(0) ?? 0} km/h`} />
              <Stat icon={Gauge} label="Vel. máx" value={`${tracker.maxSpeed.toFixed(0)} km/h`} />
              <Stat icon={Timer} label="Tempo rodando" value={formatDuration(tracker.movingSeconds)} />
              <Stat icon={Pause} label="Tempo parado" value={formatDuration(pausedSeconds + (pauseStart ? Math.floor((Date.now() - pauseStart) / 1000) : 0))} />
              <Stat icon={Flag} label="Paradas" value={String(stopsCount)} />
              <Stat icon={Gauge} label="Vel. média" value={`${tracker.avgSpeed.toFixed(0)} km/h`} />
              <Stat icon={Truck} label="Chassi" value={chassi.slice(-6) || "—"} />
            </div>
            {tracker.error && <p className="text-xs text-destructive mt-2">GPS: {tracker.error}</p>}
          </Card>

          {phase === "em_viagem" && (
            <div className="sticky bottom-3 z-30 grid grid-cols-2 gap-2">
              <Button size="lg" variant={paused ? "default" : "secondary"} onClick={togglePause} disabled={busy}
                className={paused ? "bg-accent hover:bg-accent/90 text-accent-foreground" : ""}>
                {paused ? <Play className="h-5 w-5 mr-2" /> : <Pause className="h-5 w-5 mr-2" />}
                {paused ? "Retomar" : "Pausar"}
              </Button>
              <Button size="lg" variant="destructive" onClick={finishTrip} disabled={busy}>
                <StopCircle className="h-5 w-5 mr-2" /> Finalizar
              </Button>
            </div>
          )}
        </>
      )}

      {/* Checklist (saída ou chegada) */}
      {(phase === "saida" || phase === "chegada") && items.length > 0 && (
        <>
          <Card className="p-4 shadow-card">
            <div className="flex items-center gap-3">
              <Progress value={progress} className="flex-1" />
              <span className="text-sm font-medium tabular-nums">{filled} / {total}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Checklist de <strong>{phase === "chegada" ? "CHEGADA" : "SAÍDA"}</strong>
            </p>
          </Card>

          <section>
            <h2 className="text-lg font-bold flex items-center gap-2 mb-2"><ListChecks className="h-5 w-5 text-primary" /> Itens obrigatórios</h2>
            <div className="grid gap-2">{obligatorios.map(renderRow)}</div>
          </section>
          <section>
            <h2 className="text-lg font-bold flex items-center gap-2 mb-2"><AlertTriangle className="h-5 w-5 text-accent" /> Avarias no veículo</h2>
            <div className="grid gap-2">{avarias.map(renderRow)}</div>
          </section>
        </>
      )}

      {/* CTAs */}
      {phase === "saida" && (
        <div className="sticky bottom-3 z-30">
          <Button size="lg" className="w-full gradient-primary text-primary-foreground shadow-elegant text-base" disabled={busy} onClick={startTrip}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : <Play className="h-5 w-5 mr-2" />}
            Iniciar Viagem ( {filled} / {total} )
          </Button>
        </div>
      )}

      {phase === "chegada" && (
        <div className="sticky bottom-3 z-30">
          <Button size="lg" className="w-full gradient-primary text-primary-foreground shadow-elegant text-base" disabled={completing} onClick={archiveTrip}>
            {completing ? <Loader2 className="h-5 w-5 animate-spin mr-2" /> : <CheckCircle2 className="h-5 w-5 mr-2" />}
            Arquivar Viagem ( {filled} / {total} )
          </Button>
        </div>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-card p-2.5">
      <Icon className="h-4 w-4 mx-auto text-muted-foreground" />
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">{label}</p>
      <p className="font-bold tabular-nums text-sm">{value}</p>
    </div>
  );
}

function PhaseBadge({ phase }: { phase: Phase }) {
  const map = {
    saida: { label: "Checklist de Saída", className: "bg-primary text-primary-foreground" },
    em_viagem: { label: "Em viagem", className: "bg-success text-success-foreground" },
    chegada: { label: "Checklist de Chegada", className: "bg-accent text-accent-foreground" },
    concluida: { label: "Concluída", className: "" },
  } as const;
  return <Badge className={`mt-1 ${map[phase].className}`}>{map[phase].label}</Badge>;
}
