"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckSquare, Eye, EyeOff, KeyRound } from "lucide-react";
import { useApp } from "@/lib/store/AppContext";

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signUpWithInvite, people, signInAsPerson } = useApp();
  const [mode, setMode] = useState<"signin" | "invite">("signin");
  const [email, setEmail] = useState("siddharth@anuman-app.com");
  const [password, setPassword] = useState("••••••••••••");
  const [showPwd, setShowPwd] = useState(false);

  const [inviteCode, setInviteCode] = useState("APEX-RES-2026");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = signIn(email);
    if (!res.ok) {
      setError(res.error ?? "Sign in failed");
      return;
    }
    router.push("/projects");
  };

  const handleInviteSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = signUpWithInvite({
      inviteCode,
      firstName,
      lastName,
      email,
      phone,
    });
    if (!res.ok) {
      setError(res.error ?? "Invite sign up failed");
      return;
    }
    router.push("/projects");
  };

  return (
    <div className="min-h-screen bg-[#F7F9FB] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-7 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[6px] bg-[#0037B0] text-white flex items-center justify-center">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-headline font-bold text-xl text-[#191C1E]">
              Anuman App
            </h1>
            <p className="text-xs text-[#434655]">
              Construction Quality &amp; RFI Management
            </p>
          </div>
        </div>

        <div className="flex border-b border-[#ECEEF0]">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError("");
            }}
            className={`flex-1 pb-2.5 text-sm font-bold border-b-2 transition-colors ${
              mode === "signin"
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
              setError("");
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

        {mode === "signin" ? (
          <form onSubmit={handleSignIn} className="space-y-4">
            <p className="text-xs text-[#434655]">
              Use your contractor, QC team, PM, or admin account.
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
                <span className="text-xs font-bold text-[#0037B0] cursor-pointer">
                  Forgot password?
                </span>
              </div>
              <div className="relative">
                <input
                  type={showPwd ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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
              className="w-full py-2.5 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-sm font-bold transition-colors"
            >
              Sign in
            </button>
            <p className="text-center text-xs text-[#434655]">
              New site engineer or inspector?{" "}
              <span className="font-bold text-[#191C1E]">
                Contact your project admin for an invite code
              </span>
            </p>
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
            <button
              type="submit"
              className="w-full py-2.5 rounded-[6px] bg-[#006A63] hover:bg-[#005750] text-white text-sm font-bold"
            >
              Verify Invite Code &amp; Join
            </button>
          </form>
        )}

        {/* Quick Demo Role Switcher */}
        <div className="pt-4 border-t border-[#ECEEF0]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#747686] mb-2">
            Quick Role Sign-in (Demo)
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
      </div>
    </div>
  );
}
