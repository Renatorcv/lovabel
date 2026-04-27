import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FileText } from "lucide-react";

type Trip = { id: string; vehicle: string | null; plate: string | null; destination: string | null; status: string; started_at: string; completed_at: string | null };

export default function Historico() {
  const { user } = useAuth();
  const [trips, setTrips] = useState<Trip[]>([]);

  useEffect(() => {
    document.title = "Minhas viagens – Checklist Pro";
    (async () => {
      const { data } = await supabase.from("trips").select("*").eq("driver_id", user!.id).order("started_at", { ascending: false });
      setTrips((data as Trip[]) ?? []);
    })();
  }, [user]);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold">Minhas viagens</h1>
      {trips.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma viagem ainda.</p>}
      <div className="space-y-2">
        {trips.map((t) => (
          <Card key={t.id} className="p-4 flex items-center justify-between shadow-card">
            <div>
              <p className="font-medium">{t.vehicle ?? "—"} {t.plate ? `· ${t.plate}` : ""}</p>
              <p className="text-xs text-muted-foreground">{new Date(t.started_at).toLocaleString("pt-BR")} {t.destination ? `· ${t.destination}` : ""}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant={t.status === "concluida" ? "default" : "secondary"} className={t.status === "concluida" ? "bg-success text-success-foreground" : ""}>
                {t.status === "concluida" ? "Concluída" : "Em andamento"}
              </Badge>
              <Link to={`/viagem/${t.id}`} className="text-primary inline-flex items-center gap-1 text-sm">
                <FileText className="h-4 w-4" /> abrir
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
