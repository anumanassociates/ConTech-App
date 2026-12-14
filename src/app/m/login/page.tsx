"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckSquare, KeyRound, WifiOff } from "lucide-react";
import { useApp } from "@/lib/store/AppContext";

export default function MobileLoginPage() {
  const router = useRouter();
  const {
    isCloudConnected,
    signIn,
    signUpWithInvite,
    resetPassword,
    people,
    signInAsPerson,
  } = useApp();
  const [tab, setTab] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    const res = await signIn(email, password);
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? "Sign in failed");
      return;
    }
    router.push("/m");
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    const res = await signUpWithInvite({
      inviteCode,
      firstName,
      lastName,
      email,
      phone,
      password,
    });
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? "Sign up failed");
      return;
    }
    if (res.needsVerification) {
      setInfo("Account created! Verify your email, then sign in.");
      setTab("signin");
      return;
    }
    router.push("/m");
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    const res = await resetPassword(email);
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? "Failed to send reset link");
      return;
    }
    setInfo(
      `Reset request submitted for ${email}. Check Inbox & Spam (Supabase built-in SMTP is rate-limited to 2/hr unless custom SMTP is configured).`
    );
  };

  return (
    <div className="min-h-screen bg-[#ECEEF0] flex justify-center">
      <div className="w-full max-w-[430px] min-h-screen bg-[#F7F9FB] border-x border-[#C4C5D7] p-5 flex flex-col justify-center space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[6px] bg-[#0037B0] text-white flex items-center justify-center">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-headline font-bold text-xl text-[#191C1E]">
              SiteCheck RFI
            </h1>
            <p className="text-xs text-[#434655]">Field &amp; QC Inspections</p>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-4">
          <div className="grid grid-cols-2 bg-[#F2F4F6] p-1 rounded-[6px]">
            <button
              type="button"
              onClick={() => {
                setTab("signin");
                setError("");
                setInfo("");
              }}
              className={`py-1.5 rounded-[4px] text-xs font-bold ${
                tab === "signin" || tab === "forgot"
                  ? "bg-[#FFFFFF] text-[#0037B0]"
                  : "text-[#434655]"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("signup");
                setEmail("");
                setPassword("");
                setError("");
                setInfo("");
              }}
              className={`py-1.5 rounded-[4px] text-xs font-bold ${
                tab === "signup" ? "bg-[#FFFFFF] text-[#0037B0]" : "text-[#434655]"
              }`}
            >
              Sign up (Invite)
            </button>
          </div>

          {error && (
            <div className="p-2.5 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
              {error}
            </div>
          )}
          {info && (
            <div className="p-2.5 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-bold text-[#14532D]">
              {info}
            </div>
          )}

          {tab === "signin" ? (
            <form onSubmit={handleSignIn} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#191C1E] mb-1">
                  Work email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-[#191C1E]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setTab("forgot");
                      setError("");
                      setInfo("");
                    }}
                    className="text-xs font-bold text-[#0037B0] hover:underline"
                  >
                    Forgot?
                  </button>
                </div>
                <input
                  type="password"
                  required={isCloudConnected}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3 py-2.5 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-[6px] bg-[#0037B0] disabled:opacity-60 text-white text-sm font-bold"
              >
                {loading ? "Verifying..." : "Sign in"}
              </button>
            </form>
          ) : tab === "forgot" ? (
            <form onSubmit={handleForgot} className="space-y-3">
              <p className="text-xs text-[#434655]">
                Enter your work email to receive a password reset link.
              </p>
              <input
                type="email"
                required
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2.5 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-[6px] bg-[#0037B0] text-white text-sm font-bold"
              >
                {loading ? "Sending..." : "Send Reset Link"}
              </button>
              <button
                type="button"
                onClick={() => setTab("signin")}
                className="w-full text-xs font-bold text-[#434655]"
              >
                Back to Sign in
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignUp} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#191C1E] mb-1">
                  Invite Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
                  <input
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="APEX-RES-2026"
                    className="w-full pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
                <input
                  required
                  placeholder="Last name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <input
                type="email"
                required
                placeholder="Work email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <input
                required
                placeholder="Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Create Password (min 6 chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-[6px] bg-[#006A63] disabled:opacity-60 text-white text-sm font-bold"
              >
                {loading ? "Creating account..." : "Join Project"}
              </button>
            </form>
          )}

          <div className="flex items-center gap-2 text-[11px] text-[#434655] pt-1">
            <WifiOff className="w-3.5 h-3.5 text-[#006A63] shrink-0" />
            Offline drafts sync automatically when site connectivity returns.
          </div>
        </div>

        {/* Quick Mobile Role Switcher — ONLY in Local Demo Mode */}
        {!isCloudConnected && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase text-[#747686]">
              Quick Field Sign-In (Local Demo Only)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {people
                .filter((p) => p.status === "Active")
                .slice(0, 5)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      signInAsPerson(p.id);
                      router.push("/m");
                    }}
                    className="px-2.5 py-1 rounded-[4px] border border-[#C4C5D7] bg-[#FFFFFF] text-[11px] font-bold"
                  >
                    {p.firstName} ({p.role.replace("_", " ")})
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
