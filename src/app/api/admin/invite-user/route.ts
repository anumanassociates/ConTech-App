import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  try {
    const { email, firstName, lastName, redirectTo } = (await req.json()) as {
      email?: string;
      firstName?: string;
      lastName?: string;
      redirectTo?: string;
    };

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !serviceKey) {
      return NextResponse.json(
        {
          invited: false,
          message:
            "SUPABASE_SERVICE_ROLE_KEY is not configured on the server. Person added to directory; share an Invite Code or add SUPABASE_SERVICE_ROLE_KEY in Vercel to send automatic invite emails.",
        },
        { status: 200 }
      );
    }

    const adminClient = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { error } = await adminClient.auth.admin.inviteUserByEmail(email, {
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
      message: `Invite email sent to ${email} to create their password.`,
    });
  } catch (err) {
    return NextResponse.json(
      { invited: false, message: err instanceof Error ? err.message : "Invite failed" },
      { status: 500 }
    );
  }
}
