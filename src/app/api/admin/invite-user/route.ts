import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

async function verifyActiveAdmin(req: Request, url: string, key: string, isServiceRole: boolean) {
  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { ok: false as const, status: 401, error: "Authentication token required." };
  }

  const client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    ...(isServiceRole
      ? {}
      : { global: { headers: { Authorization: `Bearer ${token}` } } }),
  });

  const { data: userData, error: userErr } = await client.auth.getUser(token);
  if (userErr || !userData.user?.email) {
    return { ok: false as const, status: 401, error: "Invalid or expired session." };
  }

  const { data: callerPerson } = await client
    .from("company_people")
    .select("id, role, status, tenant_id")
    .ilike("email", userData.user.email)
    .maybeSingle();

  if (!callerPerson || callerPerson.role !== "admin" || callerPerson.status !== "Active") {
    return { ok: false as const, status: 403, error: "Admin privileges required." };
  }

  return { ok: true as const, client, callerPerson };
}

export async function POST(req: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || (!serviceKey && !anonKey)) {
      return NextResponse.json(
        { invited: false, message: "Supabase environment variables are not configured." },
        { status: 503 }
      );
    }

    const authCheck = await verifyActiveAdmin(
      req,
      url,
      serviceKey ?? anonKey!,
      Boolean(serviceKey)
    );
    if (!authCheck.ok) {
      return NextResponse.json(
        { invited: false, error: authCheck.error, message: authCheck.error },
        { status: authCheck.status }
      );
    }

    const { email, firstName, lastName, password, redirectTo } = (await req.json()) as {
      email?: string;
      firstName?: string;
      lastName?: string;
      password?: string;
      redirectTo?: string;
    };

    const cleanEmail = email?.trim().toLowerCase();
    if (!cleanEmail) {
      return NextResponse.json({ invited: false, error: "Email is required" }, { status: 400 });
    }

    if (!serviceKey) {
      if (password && password.length >= 6 && anonKey) {
        const anonClient = createClient(url, anonKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data, error } = await anonClient.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { first_name: firstName ?? "", last_name: lastName ?? "" },
            emailRedirectTo: redirectTo || undefined,
          },
        });
        if (error) {
          return NextResponse.json(
            { invited: false, message: `Auth creation failed: ${error.message}` },
            { status: 200 }
          );
        }
        return NextResponse.json({
          invited: true,
          authUserId: data.user?.id,
          message: data.session
            ? `Login created and confirmed for ${cleanEmail}.`
            : `Login created for ${cleanEmail}; email confirmation required (add SUPABASE_SERVICE_ROLE_KEY to auto-confirm without email limits).`,
        });
      }

      return NextResponse.json(
        {
          invited: false,
          message:
            "SUPABASE_SERVICE_ROLE_KEY is not configured. Add it in .env.local / Vercel or supply an Initial Password.",
        },
        { status: 503 }
      );
    }

    const adminClient = authCheck.client;

    if (password && password.length >= 6) {
      const { data, error } = await adminClient.auth.admin.createUser({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: { first_name: firstName ?? "", last_name: lastName ?? "" },
      });

      if (error) {
        return NextResponse.json(
          { invited: false, message: error.message },
          { status: 200 }
        );
      }

      return NextResponse.json({
        invited: true,
        authUserId: data.user?.id,
        message: `Account created and confirmed for ${cleanEmail}.`,
      });
    }

    const { data, error } = await adminClient.auth.admin.inviteUserByEmail(cleanEmail, {
      data: { first_name: firstName ?? "", last_name: lastName ?? "" },
      redirectTo: redirectTo || undefined,
    });

    if (error) {
      return NextResponse.json(
        { invited: false, message: error.message },
        { status: 200 }
      );
    }

    return NextResponse.json({
      invited: true,
      authUserId: data.user?.id,
      message: `Invite email sent to ${cleanEmail} to create their password.`,
    });
  } catch (err) {
    return NextResponse.json(
      { invited: false, message: err instanceof Error ? err.message : "Invite failed" },
      { status: 500 }
    );
  }
}
