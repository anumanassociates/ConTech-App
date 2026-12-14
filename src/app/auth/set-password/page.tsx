"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, KeyRound } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";

export default function SetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) {
      setError("Supabase is not configured.");
      setReady(true);
      return;
    }

    let cancelled = false;
    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (
        session &&
        (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN" || event === "INITIAL_SESSION")
      ) {
        setHasSession(true);
        setError("");
        setReady(true);
      }
    });

    const initRecovery = async () => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));

        const urlErrorDesc =
          hashParams.get("error_description") ||
          searchParams.get("error_description") ||
          hashParams.get("error") ||
          searchParams.get("error");
        if (urlErrorDesc) {
          if (!cancelled) {
            setError(decodeURIComponent(urlErrorDesc.replace(/\+/g, " ")));
            setReady(true);
          }
          return;
        }

        const code = searchParams.get("code");
        const tokenHash = searchParams.get("token_hash");
        const otpType = searchParams.get("type");

        if (code) {
          const { data, error: exErr } = await sb.auth.exchangeCodeForSession(code);
          if (!cancelled) {
            if (exErr) setError(exErr.message);
            else if (data.session) setHasSession(true);
          }
        } else if (tokenHash && (otpType === "recovery" || otpType === "invite" || otpType === "email")) {
          const { data, error: otpErr } = await sb.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          if (!cancelled) {
            if (otpErr) setError(otpErr.message);
            else if (data.session) setHasSession(true);
          }
        } else {
          const { data } = await sb.auth.getSession();
          if (!cancelled && data.session) {
            setHasSession(true);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to verify recovery link.");
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    };

    void initRecovery();
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    const sb = getSupabaseClient();
    if (!sb) return;
    setLoading(true);
    const { error: updateErr } = await sb.auth.updateUser({ password });
    setLoading(false);
    if (updateErr) {
      setError(updateErr.message);
      return;
    }
    setDone(true);
    setTimeout(() => router.push("/login"), 1800);
  };

  return (
    <div className="min-h-screen bg-[#F7F9FB] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[6px] bg-[#0037B0] text-white flex items-center justify-center">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-headline font-bold text-xl text-[#191C1E]">
              Set Your Password
            </h1>
            <p className="text-xs text-[#434655]">
              Anuman App — SiteCheck RFI
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
            {error}
          </div>
        )}

        {ready && !hasSession && !done && !error && (
          <div className="p-3 rounded-[6px] bg-[#FEF3C7] border border-[#FDE68A] text-xs font-bold text-[#78350F] space-y-1">
            <div>No active recovery session detected.</div>
            <p className="font-normal">
              Open this page directly from your password reset / invite email link, or request a fresh reset link on the login screen.
            </p>
          </div>
        )}

        {done ? (
          <div className="p-4 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-bold text-[#14532D]">
            Password saved! Redirecting you to Sign in...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#191C1E] mb-1">
                New Password (min 6 characters)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full pl-9 pr-3 py-2.5 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#191C1E] mb-1">
                Confirm Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3 py-2.5 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={!ready || !hasSession || loading}
              className="w-full py-2.5 rounded-[6px] bg-[#0037B0] disabled:opacity-60 text-white text-sm font-bold"
            >
              {loading ? "Saving..." : "Save Password"}
            </button>
            <div className="text-center">
              <Link href="/login" className="text-xs font-bold text-[#0037B0] hover:underline">
                Back to Sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
