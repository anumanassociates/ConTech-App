import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return NextResponse.json({
      ok: true,
      mode: "dry-run",
      message: "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to dispatch live daily cube alerts.",
    });
  }

  const sb = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const today = new Date().toISOString().slice(0, 10);
  const { data: samples, error } = await sb
    .from("cube_samples")
    .select("id, cube_id, project_id, element, grade, status, due_7d, due_28d")
    .in("status", ["Curing", "Due", "Overdue"]);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const dueOrOverdue = (samples ?? []).filter((s) => {
    const d7 = (s.due_7d ?? "").slice(0, 10);
    const d28 = (s.due_28d ?? "").slice(0, 10);
    return (d7 && d7 <= today) || (d28 && d28 <= today);
  });

  // Optional Resend email dispatch if RESEND_API_KEY is configured
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey && dueOrOverdue.length > 0) {
    const { data: leads } = await sb
      .from("company_people")
      .select("email")
      .in("role", ["qc_lead", "qc_inspector"])
      .eq("status", "Active");

    const toEmails = (leads ?? []).map((l) => l.email).filter(Boolean);
    if (toEmails.length > 0) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "SiteCheck QC <alerts@anuman-app.com>",
          to: toEmails,
          subject: `[SiteCheck] ${dueOrOverdue.length} Concrete Cube Test(s) Due / Overdue`,
          text: dueOrOverdue
            .map((s) => `${s.cube_id} · ${s.grade} · ${s.element} (7d: ${s.due_7d?.slice(0, 10)}, 28d: ${s.due_28d?.slice(0, 10)})`)
            .join("\n"),
        }),
      });
    }
  }

  return NextResponse.json({
    ok: true,
    date: today,
    dueOrOverdueCount: dueOrOverdue.length,
    samples: dueOrOverdue,
  });
}
