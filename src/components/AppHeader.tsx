import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ClipboardCheck, LogOut, ShieldCheck, Truck } from "lucide-react";

export default function AppHeader() {
  const { isAdmin, user } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();

  const logout = async () => {
    await supabase.auth.signOut();
    nav("/auth", { replace: true });
  };

  const linkCls = (active: boolean) =>
    `px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
      active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <div className="container mx-auto flex items-center justify-between gap-3 py-3">
        <Link to="/" className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-xl gradient-primary grid place-items-center shadow-elegant">
            <Truck className="h-5 w-5 text-primary-foreground" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold">Checklist Pro</p>
            <p className="text-[10px] text-muted-foreground -mt-0.5">Trans. Froli</p>
          </div>
        </Link>

        <nav className="hidden sm:flex items-center gap-1">
          <Link to="/motorista" className={linkCls(pathname.startsWith("/motorista"))}>
            <span className="inline-flex items-center gap-1.5"><ClipboardCheck className="h-4 w-4" /> Motorista</span>
          </Link>
          {isAdmin && (
            <Link to="/admin" className={linkCls(pathname.startsWith("/admin"))}>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" /> Admin</span>
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <span className="hidden md:inline text-xs text-muted-foreground max-w-[160px] truncate">{user?.email}</span>
          <Button variant="outline" size="sm" onClick={logout}>
            <LogOut className="h-4 w-4 mr-1.5" /> Sair
          </Button>
        </div>
      </div>
    </header>
  );
}
