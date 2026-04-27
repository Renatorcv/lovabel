import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  ArrowDown, ArrowUp, Plus, ShieldCheck, Trash2, FileText, Users, ListChecks, BarChart3,
  Truck, MapPin, Route as RouteIcon, Activity, Eye,
} from "lucide-react";
import TripMap from "@/components/TripMap";

type Item = { id: string; label: string; category: "obrigatorio" | "avaria"; position: number; active: boolean };
type Trip = any;
type Profile = { id: string; full_name: string | null; phone: string | null };
type RoleRow = { user_id: string; role: "admin" | "motorista" };
type Vehicle = { id: string; chassi: string; plate: string | null; model: string | null; brand: string | null; year: number | null; active: boolean };
type Route = { id: string; name: string; origin_label: string | null; destination_label: string | null; distance_km: number | null; usage_count: number; learned: boolean; active: boolean };

export default function Admin() {
  const [items, setItems] = useState<Item[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [activeLocations, setActiveLocations] = useState<Record<string, { lat: number; lng: number }>>({});
  const [newItem, setNewItem] = useState({ label: "", category: "obrigatorio" as "obrigatorio" | "avaria" });
  const [newVehicle, setNewVehicle] = useState({ chassi: "", plate: "", model: "", brand: "", year: "" });
  const [newRoute, setNewRoute] = useState({ name: "", origin_label: "", destination_label: "" });

  useEffect(() => {
    document.title = "Admin – Checklist Pro";
    refresh();
  }, []);

  // Realtime das viagens em andamento
  useEffect(() => {
    const ch = supabase
      .channel("admin-trips")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips" }, () => refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "trip_locations" }, (payload) => {
        const loc = payload.new as any;
        setActiveLocations((p) => ({ ...p, [loc.trip_id]: { lat: loc.lat, lng: loc.lng } }));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  async function refresh() {
    const [it, tr, pr, ro, vh, rt] = await Promise.all([
      supabase.from("checklist_items").select("*").order("position"),
      supabase.from("trips").select("*").order("started_at", { ascending: false }).limit(200),
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("user_roles").select("user_id, role"),
      supabase.from("vehicles").select("*").order("chassi"),
      supabase.from("routes").select("*").order("usage_count", { ascending: false }).limit(50),
    ]);
    setItems((it.data as Item[]) ?? []);
    setTrips((tr.data as Trip[]) ?? []);
    setProfiles((pr.data as Profile[]) ?? []);
    setRoles((ro.data as RoleRow[]) ?? []);
    setVehicles((vh.data as Vehicle[]) ?? []);
    setRoutes((rt.data as Route[]) ?? []);
  }

  async function addItem() {
    if (!newItem.label.trim()) return;
    const max = items.filter(i => i.category === newItem.category).reduce((m, i) => Math.max(m, i.position), 0);
    const { error } = await supabase.from("checklist_items").insert({ label: newItem.label.toUpperCase(), category: newItem.category, position: max + 1 });
    if (error) return toast.error(error.message);
    setNewItem({ label: "", category: newItem.category });
    refresh();
  }
  async function toggleActive(it: Item) { await supabase.from("checklist_items").update({ active: !it.active }).eq("id", it.id); refresh(); }
  async function deleteItem(it: Item) {
    if (!confirm(`Excluir item "${it.label}"?`)) return;
    const { error } = await supabase.from("checklist_items").delete().eq("id", it.id);
    if (error) return toast.error(error.message);
    refresh();
  }
  async function move(it: Item, dir: -1 | 1) {
    const list = items.filter(i => i.category === it.category).sort((a, b) => a.position - b.position);
    const idx = list.findIndex(x => x.id === it.id);
    const swap = list[idx + dir];
    if (!swap) return;
    await supabase.from("checklist_items").update({ position: swap.position }).eq("id", it.id);
    await supabase.from("checklist_items").update({ position: it.position }).eq("id", swap.id);
    refresh();
  }
  async function toggleAdmin(p: Profile) {
    const isAdmin = roles.some(r => r.user_id === p.id && r.role === "admin");
    if (isAdmin) await supabase.from("user_roles").delete().eq("user_id", p.id).eq("role", "admin");
    else await supabase.from("user_roles").insert({ user_id: p.id, role: "admin" });
    refresh();
  }
  async function addVehicle() {
    if (!newVehicle.chassi.trim()) return toast.error("Chassi é obrigatório");
    const { error } = await supabase.from("vehicles").insert({
      chassi: newVehicle.chassi.toUpperCase().trim(),
      plate: newVehicle.plate.toUpperCase().trim() || null,
      model: newVehicle.model || null,
      brand: newVehicle.brand || null,
      year: newVehicle.year ? parseInt(newVehicle.year) : null,
    });
    if (error) return toast.error(error.message);
    setNewVehicle({ chassi: "", plate: "", model: "", brand: "", year: "" });
    refresh();
  }
  async function deleteVehicle(v: Vehicle) {
    if (!confirm(`Excluir ${v.chassi}?`)) return;
    await supabase.from("vehicles").delete().eq("id", v.id);
    refresh();
  }
  async function addRoute() {
    if (!newRoute.name.trim()) return;
    await supabase.from("routes").insert({ ...newRoute, learned: false });
    setNewRoute({ name: "", origin_label: "", destination_label: "" });
    refresh();
  }
  async function deleteRoute(r: Route) {
    if (!confirm(`Excluir rota "${r.name}"?`)) return;
    await supabase.from("routes").delete().eq("id", r.id);
    refresh();
  }
  async function deleteTrip(t: Trip) {
    if (!confirm("Excluir viagem? Esta ação não pode ser desfeita.")) return;
    await supabase.from("trips").delete().eq("id", t.id);
    refresh();
  }

  const driverName = (id: string) => profiles.find(p => p.id === id)?.full_name ?? id.slice(0, 6);
  const liveTrips = trips.filter(t => t.status === "em_viagem" || t.status === "chegada_pendente");

  const stats = {
    total: trips.length,
    concluded: trips.filter(t => t.status === "concluida").length,
    inTrip: trips.filter(t => t.status === "em_viagem").length,
    drivers: profiles.length,
    vehicles: vehicles.filter(v => v.active).length,
    totalKm: trips.reduce((s, t) => s + Number(t.distance_km ?? 0), 0),
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Painel</p>
        <h1 className="text-3xl font-bold flex items-center gap-2"><ShieldCheck className="h-7 w-7 text-primary" /> Administração</h1>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Viagens", v: stats.total, icon: BarChart3 },
          { label: "Em viagem", v: stats.inTrip, icon: Activity, highlight: true },
          { label: "Concluídas", v: stats.concluded, icon: FileText },
          { label: "Motoristas", v: stats.drivers, icon: Users },
          { label: "Veículos", v: stats.vehicles, icon: Truck },
          { label: "KM total", v: `${stats.totalKm.toFixed(0)}`, icon: RouteIcon },
        ].map((s, i) => (
          <Card key={i} className={`p-3 shadow-card ${s.highlight ? "border-success" : ""}`}>
            <s.icon className={`h-5 w-5 ${s.highlight ? "text-success" : "text-primary"}`} />
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">{s.label}</p>
            <p className="text-xl font-bold tabular-nums">{s.v}</p>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="live">
        <TabsList className="flex-wrap">
          <TabsTrigger value="live">Ao vivo ({liveTrips.length})</TabsTrigger>
          <TabsTrigger value="trips">Viagens</TabsTrigger>
          <TabsTrigger value="vehicles">Veículos</TabsTrigger>
          <TabsTrigger value="routes">Rotas</TabsTrigger>
          <TabsTrigger value="items">Checklist</TabsTrigger>
          <TabsTrigger value="users">Motoristas</TabsTrigger>
        </TabsList>

        {/* AO VIVO */}
        <TabsContent value="live">
          <Card className="p-4 shadow-card space-y-3">
            <h2 className="font-semibold flex items-center gap-2"><Activity className="h-4 w-4 text-success" /> Viagens em andamento</h2>
            {liveTrips.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma viagem ativa no momento.</p>}
            {liveTrips.map((t) => {
              const liveLoc = activeLocations[t.id] ?? (t.last_lat ? { lat: t.last_lat, lng: t.last_lng } : null);
              return (
                <Card key={t.id} className="p-3 border-l-4 border-l-success">
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                    <div>
                      <p className="font-bold">{driverName(t.driver_id)} · {t.chassi ?? "—"}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.vehicle ?? ""} {t.plate ? `· ${t.plate}` : ""} → {t.destination ?? "—"}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Badge className="bg-success text-success-foreground">{t.status}</Badge>
                      <Button asChild size="sm" variant="outline"><Link to={`/track/${t.share_token}`} target="_blank"><Eye className="h-4 w-4 mr-1" /> Rastrear</Link></Button>
                      <Button asChild size="sm"><Link to={`/viagem/${t.id}`}><FileText className="h-4 w-4 mr-1" /> Detalhes</Link></Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-xs mb-2">
                    <Mini label="Distância" v={`${Number(t.distance_km ?? 0).toFixed(1)} km`} />
                    <Mini label="Vel.máx" v={`${Number(t.max_speed ?? 0).toFixed(0)} km/h`} />
                    <Mini label="Paradas" v={String(t.stops_count ?? 0)} />
                    <Mini label="Atualizado" v={t.last_location_at ? new Date(t.last_location_at).toLocaleTimeString("pt-BR") : "—"} />
                  </div>
                  {liveLoc && (
                    <TripMap
                      current={liveLoc}
                      plannedRoute={(t.planned_route as [number, number][]) ?? []}
                      height="220px"
                    />
                  )}
                </Card>
              );
            })}
          </Card>
        </TabsContent>

        {/* VIAGENS */}
        <TabsContent value="trips">
          <Card className="p-4 shadow-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground border-b">
                <tr><th className="py-2">Data</th><th>Motorista</th><th>Chassi</th><th>Placa</th><th>KM</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {trips.map((t) => (
                  <tr key={t.id} className="border-b last:border-0">
                    <td className="py-2 whitespace-nowrap">{new Date(t.started_at).toLocaleString("pt-BR")}</td>
                    <td>{driverName(t.driver_id)}</td>
                    <td className="font-mono text-xs">{t.chassi ?? "—"}</td>
                    <td>{t.plate ?? "—"}</td>
                    <td className="tabular-nums">{Number(t.distance_km ?? 0).toFixed(1)}</td>
                    <td><Badge className={t.status === "concluida" ? "bg-success text-success-foreground" : t.status === "em_viagem" ? "bg-primary text-primary-foreground" : ""}>{t.status}</Badge></td>
                    <td className="text-right whitespace-nowrap">
                      <Link to={`/viagem/${t.id}`} className="text-primary inline-flex items-center gap-1 mr-2"><FileText className="h-4 w-4" /></Link>
                      <button onClick={() => deleteTrip(t)} className="text-destructive"><Trash2 className="h-4 w-4 inline" /></button>
                    </td>
                  </tr>
                ))}
                {trips.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-muted-foreground">Nenhuma viagem ainda.</td></tr>}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        {/* VEÍCULOS */}
        <TabsContent value="vehicles">
          <Card className="p-4 shadow-card space-y-4">
            <div className="grid sm:grid-cols-6 gap-2 items-end">
              <div className="sm:col-span-2"><Label>Chassi *</Label><Input value={newVehicle.chassi} onChange={(e) => setNewVehicle(s => ({ ...s, chassi: e.target.value.toUpperCase() }))} /></div>
              <div><Label>Placa</Label><Input value={newVehicle.plate} onChange={(e) => setNewVehicle(s => ({ ...s, plate: e.target.value.toUpperCase() }))} /></div>
              <div><Label>Marca</Label><Input value={newVehicle.brand} onChange={(e) => setNewVehicle(s => ({ ...s, brand: e.target.value }))} /></div>
              <div><Label>Modelo</Label><Input value={newVehicle.model} onChange={(e) => setNewVehicle(s => ({ ...s, model: e.target.value }))} /></div>
              <Button onClick={addVehicle}><Plus className="h-4 w-4 mr-1" /> Add</Button>
            </div>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground border-b">
                <tr><th className="py-2">Chassi</th><th>Placa</th><th>Marca/Modelo</th><th></th></tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.id} className="border-b last:border-0">
                    <td className="py-2 font-mono text-xs">{v.chassi}</td>
                    <td>{v.plate ?? "—"}</td>
                    <td>{[v.brand, v.model].filter(Boolean).join(" ") || "—"}</td>
                    <td className="text-right"><Button size="icon" variant="ghost" onClick={() => deleteVehicle(v)}><Trash2 className="h-4 w-4 text-destructive" /></Button></td>
                  </tr>
                ))}
                {vehicles.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">Nenhum veículo cadastrado.</td></tr>}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        {/* ROTAS */}
        <TabsContent value="routes">
          <Card className="p-4 shadow-card space-y-4">
            <div className="grid sm:grid-cols-4 gap-2 items-end">
              <div><Label>Nome</Label><Input value={newRoute.name} onChange={(e) => setNewRoute(s => ({ ...s, name: e.target.value }))} placeholder="Ex: Uruguaiana → Chile" /></div>
              <div><Label>Origem</Label><Input value={newRoute.origin_label} onChange={(e) => setNewRoute(s => ({ ...s, origin_label: e.target.value }))} /></div>
              <div><Label>Destino</Label><Input value={newRoute.destination_label} onChange={(e) => setNewRoute(s => ({ ...s, destination_label: e.target.value }))} /></div>
              <Button onClick={addRoute}><Plus className="h-4 w-4 mr-1" /> Add</Button>
            </div>
            <p className="text-xs text-muted-foreground">As rotas aprendidas automaticamente do GPS aparecem com a tag <em>"aprendida"</em>.</p>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground border-b">
                <tr><th className="py-2">Nome</th><th>Origem</th><th>Destino</th><th>KM</th><th>Uso</th><th></th><th></th></tr>
              </thead>
              <tbody>
                {routes.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="py-2">{r.name} {r.learned && <Badge variant="secondary" className="ml-1 text-[10px]">aprendida</Badge>}</td>
                    <td>{r.origin_label ?? "—"}</td>
                    <td>{r.destination_label ?? "—"}</td>
                    <td className="tabular-nums">{r.distance_km ?? "—"}</td>
                    <td className="tabular-nums">{r.usage_count}</td>
                    <td><Badge variant={r.active ? "default" : "secondary"}>{r.active ? "ativa" : "inativa"}</Badge></td>
                    <td className="text-right"><Button size="icon" variant="ghost" onClick={() => deleteRoute(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button></td>
                  </tr>
                ))}
                {routes.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-muted-foreground">Nenhuma rota cadastrada.</td></tr>}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        {/* CHECKLIST ITEMS */}
        <TabsContent value="items">
          <Card className="p-4 shadow-card space-y-4">
            <div className="grid sm:grid-cols-[1fr_200px_auto] gap-2 items-end">
              <div><Label>Novo item</Label><Input value={newItem.label} onChange={(e) => setNewItem(s => ({ ...s, label: e.target.value }))} placeholder="Ex: CINTO DE SEGURANÇA" /></div>
              <div>
                <Label>Categoria</Label>
                <Select value={newItem.category} onValueChange={(v: any) => setNewItem(s => ({ ...s, category: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="obrigatorio">Obrigatório</SelectItem><SelectItem value="avaria">Avaria</SelectItem></SelectContent>
                </Select>
              </div>
              <Button onClick={addItem}><Plus className="h-4 w-4 mr-1" /> Adicionar</Button>
            </div>
            {(["obrigatorio", "avaria"] as const).map((cat) => (
              <div key={cat}>
                <h3 className="font-semibold mb-2 mt-2">{cat === "obrigatorio" ? "Itens obrigatórios" : "Avarias"}</h3>
                <ul className="divide-y divide-border">
                  {items.filter(i => i.category === cat).sort((a, b) => a.position - b.position).map((it) => (
                    <li key={it.id} className="py-2 flex items-center gap-2">
                      <span className="text-xs font-mono w-6 text-muted-foreground">{it.position}</span>
                      <span className={`flex-1 ${it.active ? "" : "line-through text-muted-foreground"}`}>{it.label}</span>
                      <Button size="icon" variant="ghost" onClick={() => move(it, -1)}><ArrowUp className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => move(it, 1)}><ArrowDown className="h-4 w-4" /></Button>
                      <Button size="sm" variant="outline" onClick={() => toggleActive(it)}>{it.active ? "Desativar" : "Ativar"}</Button>
                      <Button size="icon" variant="ghost" onClick={() => deleteItem(it)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Card>
        </TabsContent>

        <TabsContent value="users">
          <Card className="p-4 shadow-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground border-b"><tr><th className="py-2">Nome</th><th>Telefone</th><th>Papel</th><th></th></tr></thead>
              <tbody>
                {profiles.map((p) => {
                  const isAdmin = roles.some(r => r.user_id === p.id && r.role === "admin");
                  return (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="py-2">{p.full_name ?? "—"}</td>
                      <td>{p.phone ?? "—"}</td>
                      <td><Badge variant={isAdmin ? "default" : "secondary"}>{isAdmin ? "Admin" : "Motorista"}</Badge></td>
                      <td className="text-right"><Button size="sm" variant="outline" onClick={() => toggleAdmin(p)}>{isAdmin ? "Remover admin" : "Tornar admin"}</Button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Mini({ label, v }: { label: string; v: string }) {
  return (
    <div className="rounded border bg-muted/30 px-2 py-1">
      <p className="text-[9px] uppercase text-muted-foreground">{label}</p>
      <p className="font-bold text-xs">{v}</p>
    </div>
  );
}
