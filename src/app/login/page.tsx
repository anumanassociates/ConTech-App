"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckSquare, Eye, EyeOff, KeyRound } from "lucide-react";
import { useApp } from "@/lib/store/AppContext";

export default function LoginPage() {
  const router = useRouter();
  const {
    isCloudConnected,
    signIn,
    signUpWithInvite,
    resetPassword,
    people,
    signInAsPerson,
  } = useApp();
  const [mode, setMode] = useState<"signin" | "invite" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);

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
    router.push("/projects");
  };

  const handleInviteSignUp = async (e: React.FormEvent) => {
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
      setError(res.error ?? "Invite sign up failed");
      return;
    }
    if (res.needsVerification) {
      setInfo(
        "Account created! Please check your email to verify your address, then sign in."
      );
      setMode("signin");
      return;
    }
    router.push("/projects");
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    const res = await resetPassword(email);
    setLoading(false);
    if (!res.ok) {
      setError(res.error ?? "Unable to send reset email");
      return;
    }
    setInfo(
      `Reset request submitted for ${email}. Check Inbox & Spam. Note: Supabase built-in email is rate-limited to 2 emails/hour unless custom SMTP is configured in Supabase Auth settings.`
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F9FB] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-7 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/anuman-logo.png"
              alt="Anuman"
              className="w-10 h-10 object-contain"
            />
            <div>
              <h1 className="font-headline font-bold text-xl text-[#191C1E]">
                Anuman App
              </h1>
              <p className="text-xs text-[#434655]">
                Construction Quality &amp; RFI Management
              </p>
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold border ${
              isCloudConnected
                ? "bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]"
                : "bg-[#F2F4F6] text-[#434655] border-[#C4C5D7]"
            }`}
          >
            {isCloudConnected ? "Live Auth" : "Local Demo"}
          </span>
        </div>

        <div className="flex border-b border-[#ECEEF0]">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError("");
              setInfo("");
            }}
            className={`flex-1 pb-2.5 text-sm font-bold border-b-2 transition-colors ${
              mode === "signin" || mode === "forgot"
                ? "border-[#0037B0] text-[#0037B0]"
                : "border-transparent text-[#434655]"
            }`}
          >
            Sign in to your project
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("invite");
              setEmail("");
              setPassword("");
              setError("");
              setInfo("");
            }}
            className={`flex-1 pb-2.5 text-sm font-bold border-b-2 transition-colors ${
              mode === "invite"
                ? "border-[#0037B0] text-[#0037B0]"
                : "border-transparent text-[#434655]"
            }`}
          >
            Join via Invite Code
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
            {error}
          </div>
        )}
        {info && (
          <div className="p-3 rounded-[6px] bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-bold text-[#14532D]">
            {info}
          </div>
        )}

        {mode === "signin" ? (
          <form onSubmit={handleSignIn} className="space-y-4">
            <p className="text-xs text-[#434655]">
              Sign in with your verified project email and password.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#191C1E] mb-1">
                Work email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3 py-2.5 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm focus:outline-none focus:border-[#0037B0]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-[#191C1E]">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setError("");
                    setInfo("");
                  }}
                  className="text-xs font-bold text-[#0037B0] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPwd ? "text" : "password"}
                  required={isCloudConnected}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pr-10 pl-3 py-2.5 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm focus:outline-none focus:border-[#0037B0]"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-2.5 text-[#747686]"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-bold transition-colors"
            >
              {loading ? "Verifying..." : "Sign in"}
            </button>
            <p className="text-center text-xs text-[#434655]">
              New site engineer or inspector?{" "}
              <span className="font-bold text-[#191C1E]">
                Use your Project Admin&apos;s Invite Code
              </span>
            </p>
          </form>
        ) : mode === "forgot" ? (
          <form onSubmit={handleForgot} className="space-y-4">
            <p className="text-xs text-[#434655]">
              Enter your registered work email and we&apos;ll send you a link to set or reset your password.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#191C1E] mb-1">
                Work email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3 py-2.5 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm focus:outline-none focus:border-[#0037B0]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-bold"
            >
              {loading ? "Sending link..." : "Send Password Reset Email"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError("");
                setInfo("");
              }}
              className="w-full text-xs font-bold text-[#434655] hover:text-[#191C1E]"
            >
              Back to Sign in
            </button>
          </form>
        ) : (
          <form onSubmit={handleInviteSignUp} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#191C1E] mb-1">
                Project Invite Code
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#747686] absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="e.g. APEX-RES-2026"
                  className="w-full pl-9 pr-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-sm uppercase"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-[#191C1E] mb-1">
                  First name
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#191C1E] mb-1">
                  Last name
                </label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#191C1E] mb-1">
                Work email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#191C1E] mb-1">
                Phone
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#191C1E] mb-1">
                Create Password (min 6 chars)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Set your login password"
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-[6px] bg-[#006A63] hover:bg-[#005750] disabled:opacity-60 text-white text-sm font-bold"
            >
              {loading ? "Creating account..." : "Verify Invite Code & Join"}
            </button>
          </form>
        )}

        {/* Quick Demo Role Switcher — ONLY shown in Local Demo Mode */}
        {!isCloudConnected && (
          <div className="pt-4 border-t border-[#ECEEF0]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#747686] mb-2">
              Quick Role Sign-in (Local Demo Only)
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
                      router.push("/projects");
                    }}
                    className="px-2.5 py-1 rounded-[4px] border border-[#C4C5D7] bg-[#F2F4F6] hover:bg-[#E0E1F4] text-[11px] font-bold text-[#191C1E]"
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
