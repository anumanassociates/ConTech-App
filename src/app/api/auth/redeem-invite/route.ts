import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || (!serviceKey && !anonKey)) {
      return NextResponse.json(
        { ok: false, error: "Supabase is not configured." },
        { status: 503 }
      );
    }

    const { inviteCode, firstName, lastName, email, phone, password } =
      (await req.json()) as {
        inviteCode?: string;
        firstName?: string;
        lastName?: string;
        email?: string;
        phone?: string;
        password?: string;
      };

    const cleanCode = inviteCode?.trim() ?? "";
    const cleanEmail = email?.trim().toLowerCase() ?? "";
    if (!cleanCode || !firstName?.trim() || !lastName?.trim() || !cleanEmail || !phone?.trim()) {
      return NextResponse.json(
        { ok: false, error: "All fields are required." },
        { status: 400 }
      );
    }
    if (!password || password.length < 6) {
      return NextResponse.json(
        { ok: false, error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const dbClient = createClient(url, serviceKey ?? anonKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Pre-verify invite code before creating any auth user
    const { data: verifyRes, error: verifyErr } = await dbClient.rpc(
      "verify_invite_code",
      { p_code: cleanCode }
    );
    if (verifyErr) {
      return NextResponse.json(
        { ok: false, error: verifyErr.message },
        { status: 500 }
      );
    }
    if (!verifyRes?.ok) {
      return NextResponse.json(
        { ok: false, error: verifyRes?.error ?? "Invalid invite code." },
        { status: 400 }
      );
    }

    // 2. Create auth user
    let authUserId: string | undefined;
    let needsVerification = false;

    if (serviceKey) {
      const { data: created, error: createErr } = await dbClient.auth.admin.createUser({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
        },
      });
      if (createErr || !created.user) {
        return NextResponse.json(
          { ok: false, error: createErr?.message ?? "Failed to create auth user." },
          { status: 400 }
        );
      }
      authUserId = created.user.id;
    } else {
      const { data: signed, error: signUpErr } = await dbClient.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
          },
        },
      });
      if (signUpErr || !signed.user) {
        return NextResponse.json(
          { ok: false, error: signUpErr?.message ?? "Failed to create auth user." },
          { status: 400 }
        );
      }
      authUserId = signed.user.id;
      needsVerification = !signed.session;
    }

    // 3. Atomically register company_people, project_members, and mark invite code used
    const { data: redeemRes, error: redeemErr } = await dbClient.rpc(
      "redeem_invite_signup",
      {
        p_code: cleanCode,
        p_first_name: firstName.trim(),
        p_last_name: lastName.trim(),
        p_phone: phone.trim(),
        p_email: cleanEmail,
        p_auth_user_id: authUserId,
      }
    );

    if (redeemErr || !redeemRes?.ok) {
      // Roll back orphaned auth user when serviceKey is available
      if (serviceKey && authUserId) {
        await dbClient.auth.admin.deleteUser(authUserId);
      }
      return NextResponse.json(
        {
          ok: false,
          error: redeemErr?.message ?? redeemRes?.error ?? "Invite redemption failed.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      needsVerification,
      personId: redeemRes.personId,
      memberId: redeemRes.memberId,
      tenantId: redeemRes.tenantId,
      orgId: redeemRes.orgId,
      projectId: redeemRes.projectId,
      role: redeemRes.role,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Invite failed." },
      { status: 500 }
    );
  }
}
