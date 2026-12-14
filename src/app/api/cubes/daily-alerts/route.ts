import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") ?? "";

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return NextResponse.json(
      {
        ok: false,
        error: "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.",
      },
      { status: 503 }
    );
  }

  const sb = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date()
  );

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

  const projectIds = Array.from(new Set(dueOrOverdue.map((s) => s.project_id)));
  const resendKey = process.env.RESEND_API_KEY;
  let notifiedCount = 0;

  if (resendKey && projectIds.length > 0) {
    for (const projId of projectIds) {
      const projSamples = dueOrOverdue.filter((s) => s.project_id === projId);

      // Include legacy QC roles AND 'employee' users assigned to active QC/Cube project groups
      const [{ data: members }, { data: groups }, { data: people }] = await Promise.all([
        sb.from("project_members").select("person_id, role, group_id, group_ids").eq("project_id", projId).eq("active", true),
        sb.from("project_groups").select("id, matrix, modules").eq("project_id", projId),
        sb.from("company_people").select("id, email, role, status").eq("status", "Active"),
      ]);

      const qcGroupIds = new Set(
        (groups ?? [])
          .filter((g) => {
            const m = g.matrix as Record<string, { view?: boolean; edit?: boolean; admin?: boolean }> | null;
            if (m && Object.keys(m).length > 0) {
              return Boolean(m["quality.cube"]?.edit || m["quality.qcQueue"]?.view);
            }
            const mods = g.modules as { cube?: boolean; qcQueue?: boolean } | null;
            return Boolean(mods?.cube || mods?.qcQueue);
          })
          .map((g) => g.id)
      );

      const memberPersonIds = new Set(
        (members ?? [])
          .filter((m) => {
            if (["qc_lead", "qc_inspector", "pm_qc", "admin"].includes(m.role)) return true;
            const gIds = Array.isArray(m.group_ids) ? m.group_ids : m.group_id ? [m.group_id] : [];
            return gIds.some((gid) => qcGroupIds.has(gid));
          })
          .map((m) => m.person_id)
      );

      const toEmails = (people ?? [])
        .filter((p) => p.status === "Active" && (p.role === "admin" || memberPersonIds.has(p.id)))
        .map((p) => p.email)
        .filter(Boolean);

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
            subject: `[SiteCheck] ${projSamples.length} Concrete Cube Test(s) Due / Overdue`,
            text: projSamples
              .map((s) => `${s.cube_id} · ${s.grade} · ${s.element} (7d: ${s.due_7d?.slice(0, 10)}, 28d: ${s.due_28d?.slice(0, 10)})`)
              .join("\n"),
          }),
        });
        notifiedCount += toEmails.length;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    date: today,
    dueOrOverdueCount: dueOrOverdue.length,
    projectCount: projectIds.length,
    notifiedCount,
  });
}
