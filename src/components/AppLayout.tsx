import { Outlet } from "react-router-dom";
import AppHeader from "@/components/AppHeader";

export default function AppLayout() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container mx-auto py-6 px-4">
        <Outlet />
      </main>
    </div>
  );
}
