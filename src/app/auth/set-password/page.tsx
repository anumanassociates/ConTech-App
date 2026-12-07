"use client";

import React, { useEffect, useState } from "react";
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

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) {
      setError("Supabase is not configured.");
      return;
    }
    // Supabase automatically exchanges hash/code tokens on page load
    sb.auth.getSession().then(() => {
      setReady(true);
    });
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
              disabled={!ready || loading}
              className="w-full py-2.5 rounded-[6px] bg-[#0037B0] disabled:opacity-60 text-white text-sm font-bold"
            >
              {loading ? "Saving..." : "Save Password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
