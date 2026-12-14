import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  try {
    const { email, firstName, lastName, password, redirectTo } = (await req.json()) as {
      email?: string;
      firstName?: string;
      lastName?: string;
      password?: string;
      redirectTo?: string;
    };

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || !serviceKey) {
      // Fallback: if an initial password was given and anonKey is available, register via non-persisting signUp
      if (url && anonKey && password && password.length >= 6) {
        const anonClient = createClient(url, anonKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data, error } = await anonClient.auth.signUp({
          email,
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
        const autoConfirmed = Boolean(data.session);
        return NextResponse.json({
          invited: true,
          authUserId: data.user?.id,
          message: autoConfirmed
            ? `Login created and confirmed for ${email}.`
            : `Login created for ${email}, but email confirmation is required (or add SUPABASE_SERVICE_ROLE_KEY to .env.local to auto-confirm without emails).`,
        });
      }

      return NextResponse.json(
        {
          invited: false,
          message:
            "SUPABASE_SERVICE_ROLE_KEY is not configured in .env.local / Vercel. Add it (or supply an Initial Password) to create login credentials.",
        },
        { status: 200 }
      );
    }

    const adminClient = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // If Admin supplied an initial password, create & confirm user immediately (0 emails, no rate limit)
    if (password && password.length >= 6) {
      const { data, error } = await adminClient.auth.admin.createUser({
        email,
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
        message: `Account created and confirmed for ${email} (no email rate limit used). Share their initial password to sign in.`,
      });
    }

    // Otherwise, send an email invite link
    const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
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
      message: `Invite email sent to ${email} to create their password.`,
    });
  } catch (err) {
    return NextResponse.json(
      { invited: false, message: err instanceof Error ? err.message : "Invite failed" },
      { status: 500 }
    );
  }
}
