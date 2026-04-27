// Generate trip checklist PDF and store in 'trip-pdfs' bucket.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { PDFDocument, StandardFonts, rgb } from "https://esm.sh/pdf-lib@1.17.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { trip_id } = await req.json();
    if (!trip_id) throw new Error("trip_id required");

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
    const authHeader = req.headers.get("Authorization") ?? "";

    // user-scoped client to verify caller
    const userClient = createClient(SUPABASE_URL, ANON, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: u } = await userClient.auth.getUser();
    if (!u.user) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    // service client for full read + write
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const { data: trip, error: tErr } = await admin.from("trips").select("*").eq("id", trip_id).single();
    if (tErr) throw tErr;

    // permission check: driver of trip OR admin
    const { data: roleRows } = await admin.from("user_roles").select("role").eq("user_id", u.user.id);
    const isAdmin = (roleRows ?? []).some((r: any) => r.role === "admin");
    if (trip.driver_id !== u.user.id && !isAdmin) {
      return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: profile } = await admin.from("profiles").select("full_name, phone").eq("id", trip.driver_id).maybeSingle();

    const { data: rows } = await admin
      .from("trip_responses")
      .select("answer, photo_url, observation, phase, checklist_items(label, category, position)")
      .eq("trip_id", trip_id);
    const sorted = ((rows ?? []) as any[]).sort((a, b) => (a.checklist_items?.position ?? 0) - (b.checklist_items?.position ?? 0));

    // build PDF
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const fontB = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page = pdf.addPage([595, 842]); // A4
    const margin = 40;
    let y = 800;

    const drawHeader = () => {
      page.drawRectangle({ x: 0, y: 790, width: 595, height: 52, color: rgb(0.07, 0.13, 0.32) });
      page.drawText("RELATORIO DE VIAGEM", { x: margin, y: 818, size: 16, font: fontB, color: rgb(1, 1, 1) });
      page.drawText("Trans. Froli  ·  Checklist Pro", { x: margin, y: 800, size: 9, font, color: rgb(0.85, 0.9, 1) });
      const dateStr = new Date().toLocaleString("pt-BR");
      page.drawText(dateStr, { x: 595 - margin - font.widthOfTextAtSize(dateStr, 9), y: 800, size: 9, font, color: rgb(0.85, 0.9, 1) });
      y = 770;
    };
    drawHeader();

    const sanitize = (s: string) => (s ?? "").replace(/[^\x00-\xFF]/g, "");
    const line = (label: string, val: string) => {
      page.drawText(label, { x: margin, y, size: 9, font: fontB, color: rgb(0.3, 0.3, 0.3) });
      page.drawText(sanitize(val) || "-", { x: margin + 90, y, size: 10, font, color: rgb(0.05, 0.05, 0.05) });
      y -= 14;
    };
    line("Motorista:", profile?.full_name ?? "-");
    line("Chassi:", trip.chassi ?? "-");
    line("Veiculo:", trip.vehicle ?? "-");
    line("Placa:", trip.plate ?? "-");
    line("Destino:", trip.destination ?? "-");
    line("Inicio:", new Date(trip.started_at).toLocaleString("pt-BR"));
    if (trip.started_trip_at) line("Saida:", new Date(trip.started_trip_at).toLocaleString("pt-BR"));
    if (trip.finished_at) line("Chegada:", new Date(trip.finished_at).toLocaleString("pt-BR"));
    line("Conclusao:", trip.completed_at ? new Date(trip.completed_at).toLocaleString("pt-BR") : "-");
    if (trip.notes) line("Obs.:", trip.notes);

    // Stats da viagem
    y -= 4;
    page.drawRectangle({ x: margin, y: y - 50, width: 595 - margin * 2, height: 50, color: rgb(0.93, 0.95, 1) });
    page.drawText("ESTATISTICAS DO PERCURSO", { x: margin + 6, y: y - 12, size: 9, font: fontB, color: rgb(0.07, 0.13, 0.32) });
    const statsY = y - 28;
    const fmtDur = (s: number) => { const h = Math.floor(s/3600); const m = Math.floor((s%3600)/60); return h>0?`${h}h ${m}m`:`${m}m`; };
    const stats = [
      `Distancia: ${Number(trip.distance_km ?? 0).toFixed(2)} km`,
      `Vel. media: ${Number(trip.avg_speed ?? 0).toFixed(0)} km/h`,
      `Vel. maxima: ${Number(trip.max_speed ?? 0).toFixed(0)} km/h`,
      `Tempo rodando: ${fmtDur(trip.moving_seconds ?? 0)}`,
      `Tempo parado: ${fmtDur(trip.paused_seconds ?? 0)}`,
      `Paradas: ${trip.stops_count ?? 0}`,
    ];
    stats.forEach((s, i) => {
      const col = i % 3, row = Math.floor(i / 3);
      page.drawText(s, { x: margin + 6 + col * 175, y: statsY - row * 12, size: 9, font });
    });
    y -= 60;
    page.drawLine({ start: { x: margin, y }, end: { x: 595 - margin, y }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) });
    y -= 16;

    const drawSection = (title: string) => {
      if (y < 80) { page = pdf.addPage([595, 842]); drawHeader(); }
      page.drawRectangle({ x: margin, y: y - 4, width: 595 - margin * 2, height: 18, color: rgb(0.93, 0.95, 1) });
      page.drawText(title, { x: margin + 6, y: y + 1, size: 10, font: fontB, color: rgb(0.07, 0.13, 0.32) });
      y -= 22;
    };

    const drawRow = (idx: number, label: string, ans: string, hasPhoto: boolean, obs: string | null) => {
      if (y < 60) { page = pdf.addPage([595, 842]); drawHeader(); }
      page.drawText(`${idx}.`, { x: margin, y, size: 9, font, color: rgb(0.4, 0.4, 0.4) });
      const lbl = sanitize(label);
      page.drawText(lbl.length > 60 ? lbl.slice(0, 60) + "..." : lbl, { x: margin + 18, y, size: 10, font });
      const ansColor = ans === "sim" ? rgb(0.13, 0.55, 0.27) : rgb(0.78, 0.15, 0.15);
      const ansText = (ans ?? "").toUpperCase();
      const w = fontB.widthOfTextAtSize(ansText, 10);
      page.drawText(ansText, { x: 470 - w, y, size: 10, font: fontB, color: ansColor });
      if (hasPhoto) page.drawText("[FOTO]", { x: 480, y, size: 8, font, color: rgb(0.07, 0.13, 0.32) });
      y -= 13;
      if (obs) {
        page.drawText(sanitize(`obs: ${obs}`).slice(0, 90), { x: margin + 18, y, size: 8, font, color: rgb(0.4, 0.4, 0.4) });
        y -= 11;
      }
    };

    for (const phase of ["saida", "chegada"] as const) {
      const phaseRows = sorted.filter((r) => (r.phase ?? "saida") === phase);
      if (phaseRows.length === 0) continue;
      const obrig = phaseRows.filter((r) => r.checklist_items?.category === "obrigatorio");
      const avs = phaseRows.filter((r) => r.checklist_items?.category === "avaria");
      drawSection(`CHECKLIST DE ${phase.toUpperCase()} - ITENS OBRIGATORIOS`);
      obrig.forEach((r, i) => drawRow(i + 1, r.checklist_items?.label ?? "", r.answer, !!r.photo_url, r.observation));
      y -= 4;
      drawSection(`CHECKLIST DE ${phase.toUpperCase()} - AVARIAS`);
      avs.forEach((r, i) => drawRow(i + 1, r.checklist_items?.label ?? "", r.answer, !!r.photo_url, r.observation));
      y -= 6;
    }

    // summary
    if (y < 70) { page = pdf.addPage([595, 842]); drawHeader(); }
    y -= 10;
    const okCount = sorted.filter(r => r.answer === "sim").length;
    const issues = sorted.length - okCount;
    page.drawRectangle({ x: margin, y: y - 24, width: 595 - margin * 2, height: 28, color: rgb(0.96, 0.97, 0.99) });
    page.drawText(`Resumo: ${sorted.length} itens registrados - ${okCount} OK - ${issues} pendencias/avarias`, { x: margin + 8, y: y - 14, size: 10, font: fontB, color: rgb(0.07, 0.13, 0.32) });
    y -= 50;
    page.drawText("Assinatura do motorista: ______________________________________", { x: margin, y, size: 9, font, color: rgb(0.3, 0.3, 0.3) });

    const bytes = await pdf.save();
    const path = `${trip.driver_id}/${trip_id}-${Date.now()}.pdf`;
    const { error: upErr } = await admin.storage.from("trip-pdfs").upload(path, bytes, { contentType: "application/pdf", upsert: true });
    if (upErr) throw upErr;

    await admin.from("trip_pdfs").insert({ trip_id, storage_path: path });

    const { data: signed } = await admin.storage.from("trip-pdfs").createSignedUrl(path, 3600);
    return new Response(JSON.stringify({ ok: true, path, url: signed?.signedUrl ?? null }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error(e);
    return new Response(JSON.stringify({ error: e?.message ?? String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
