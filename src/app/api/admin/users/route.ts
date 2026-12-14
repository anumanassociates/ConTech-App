import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function PATCH(req: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || (!serviceKey && !anonKey)) {
      return NextResponse.json({ ok: false, error: "Supabase not configured." }, { status: 503 });
    }

    const authHeader = req.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
    }

    const client = createClient(url, serviceKey ?? anonKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
      ...(serviceKey ? {} : { global: { headers: { Authorization: `Bearer ${token}` } } }),
    });

    const { data: authData, error: authErr } = await client.auth.getUser(token);
    if (authErr || !authData.user?.email) {
      return NextResponse.json({ ok: false, error: "Invalid session." }, { status: 401 });
    }

    const { data: caller } = await client
      .from("company_people")
      .select("id, role, status, tenant_id")
      .ilike("email", authData.user.email)
      .maybeSingle();

    if (!caller || caller.role !== "admin" || caller.status !== "Active") {
      return NextResponse.json({ ok: false, error: "Admin access required." }, { status: 403 });
    }

    const { personId, email, status, newPassword } = (await req.json()) as {
      personId?: string;
      email?: string;
      status?: "Active" | "In-Active";
      newPassword?: string;
    };

    if (!personId) {
      return NextResponse.json({ ok: false, error: "personId is required." }, { status: 400 });
    }
    if (newPassword !== undefined && newPassword.trim().length > 0 && newPassword.trim().length < 6) {
      return NextResponse.json(
        { ok: false, error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const { data: target } = await client
      .from("company_people")
      .select("id, auth_user_id, email, tenant_id")
      .eq("id", personId)
      .eq("tenant_id", caller.tenant_id)
      .maybeSingle();

    if (!target) {
      return NextResponse.json({ ok: false, error: "Person not found." }, { status: 404 });
    }

    if (newPassword && newPassword.trim().length >= 6 && !serviceKey) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Direct admin password reset requires SUPABASE_SERVICE_ROLE_KEY in environment variables. Use Supabase Dashboard -> Authentication -> Users -> Send password recovery instead.",
        },
        { status: 501 }
      );
    }

    if (serviceKey && target.auth_user_id) {
      const authPatch: { email?: string; email_confirm?: boolean; password?: string } = {};
      if (email && email.trim().toLowerCase() !== target.email.toLowerCase()) {
        authPatch.email = email.trim().toLowerCase();
        authPatch.email_confirm = true;
      }
      if (newPassword && newPassword.trim().length >= 6) {
        authPatch.password = newPassword.trim();
        authPatch.email_confirm = true;
      }
      if (Object.keys(authPatch).length > 0) {
        const { error: updAuthErr } = await client.auth.admin.updateUserById(
          target.auth_user_id,
          authPatch
        );
        if (updAuthErr) {
          return NextResponse.json({ ok: false, error: updAuthErr.message }, { status: 400 });
        }
      }
      if (status === "In-Active") {
        await client.auth.admin.signOut(target.auth_user_id);
      }
    }

    return NextResponse.json({
      ok: true,
      authSynced: Boolean(serviceKey && target.auth_user_id),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Update failed." },
      { status: 500 }
    );
  }
}
