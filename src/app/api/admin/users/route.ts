import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

async function getAdminContext(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || (!serviceKey && !anonKey)) {
    return {
      ok: false as const,
      response: NextResponse.json({ ok: false, error: "Supabase not configured." }, { status: 503 }),
    };
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return {
      ok: false as const,
      response: NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 }),
    };
  }

  const client = createClient(url, serviceKey ?? anonKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
    ...(serviceKey ? {} : { global: { headers: { Authorization: `Bearer ${token}` } } }),
  });

  const { data: authData, error: authErr } = await client.auth.getUser(token);
  if (authErr || !authData.user?.email) {
    return {
      ok: false as const,
      response: NextResponse.json({ ok: false, error: "Invalid session." }, { status: 401 }),
    };
  }

  const { data: caller, error: callerErr } = await client
    .from("company_people")
    .select("id, role, status, tenant_id")
    .ilike("email", authData.user.email)
    .maybeSingle();

  if (callerErr) {
    return {
      ok: false as const,
      response: NextResponse.json({ ok: false, error: callerErr.message }, { status: 500 }),
    };
  }

  if (!caller || caller.role !== "admin" || caller.status !== "Active") {
    return {
      ok: false as const,
      response: NextResponse.json({ ok: false, error: "Admin access required." }, { status: 403 }),
    };
  }

  return { ok: true as const, client, caller, serviceKey: Boolean(serviceKey) };
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getAdminContext(req);
    if (!ctx.ok) return ctx.response;
    const { client, caller, serviceKey } = ctx;

    const { personId, email, status, newPassword } = (await req.json()) as {
      personId?: string;
      email?: string;
      status?: "Active" | "In-Active";
      newPassword?: string;
    };

    if (!personId) {
      return NextResponse.json({ ok: false, error: "personId is required." }, { status: 400 });
    }
    if (
      newPassword !== undefined &&
      newPassword.trim().length > 0 &&
      newPassword.trim().length < 6
    ) {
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
            "Direct admin password reset requires SUPABASE_SERVICE_ROLE_KEY in environment variables.",
        },
        { status: 501 }
      );
    }

    if (serviceKey && !target.auth_user_id && newPassword && newPassword.trim().length >= 6) {
      const targetEmail = (email?.trim().toLowerCase() || target.email).toLowerCase();
      let resolvedAuthId: string | undefined;
      const { data: created, error: createErr } = await client.auth.admin.createUser({
        email: targetEmail,
        password: newPassword.trim(),
        email_confirm: true,
      });
      if (created?.user?.id) {
        resolvedAuthId = created.user.id;
      } else if (createErr && /already.*registered|exists/i.test(createErr.message)) {
        const { data: listed } = await client.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const existingAuth = listed?.users?.find(
          (u) => u.email?.toLowerCase() === targetEmail
        );
        if (existingAuth) {
          const { error: updErr } = await client.auth.admin.updateUserById(existingAuth.id, {
            password: newPassword.trim(),
            email_confirm: true,
          });
          if (updErr) {
            return NextResponse.json({ ok: false, error: updErr.message }, { status: 400 });
          }
          resolvedAuthId = existingAuth.id;
        }
      } else if (createErr) {
        return NextResponse.json({ ok: false, error: createErr.message }, { status: 400 });
      }
      if (resolvedAuthId) {
        await client
          .from("company_people")
          .update({ auth_user_id: resolvedAuthId })
          .eq("id", personId);
      }
      return NextResponse.json({ ok: true, authSynced: Boolean(resolvedAuthId) });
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

export async function DELETE(req: Request) {
  try {
    const ctx = await getAdminContext(req);
    if (!ctx.ok) return ctx.response;
    const { client, caller, serviceKey } = ctx;

    const { searchParams } = new URL(req.url);
    let personId = searchParams.get("personId") ?? undefined;
    if (!personId) {
      const body = (await req.json().catch(() => ({}))) as { personId?: string };
      personId = body.personId;
    }

    if (!personId) {
      return NextResponse.json({ ok: false, error: "personId is required." }, { status: 400 });
    }
    if (personId === caller.id) {
      return NextResponse.json(
        { ok: false, error: "You cannot delete your own active Admin account." },
        { status: 400 }
      );
    }

    const { data: target } = await client
      .from("company_people")
      .select("id, auth_user_id, tenant_id")
      .eq("id", personId)
      .eq("tenant_id", caller.tenant_id)
      .maybeSingle();

    if (!target) {
      return NextResponse.json({ ok: false, error: "Person not found." }, { status: 404 });
    }

    const { error: delErr } = await client
      .from("company_people")
      .delete()
      .eq("id", personId)
      .eq("tenant_id", caller.tenant_id);

    if (delErr) {
      return NextResponse.json({ ok: false, error: delErr.message }, { status: 400 });
    }

    if (serviceKey && target.auth_user_id) {
      await client.auth.admin.deleteUser(target.auth_user_id);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Delete failed." },
      { status: 500 }
    );
  }
}
