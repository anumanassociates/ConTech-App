"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Home,
  Laptop,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useApp } from "@/lib/store/AppContext";

export function MobileShell({
  title,
  subtitle,
  backHref,
  rightBadge,
  projectId,
  hideBottomNav = false,
  children,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  rightBadge?: React.ReactNode;
  projectId?: string;
  hideBottomNav?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    isCloudConnected,
    isHydrated,
    tenant,
    currentUser,
    orgs,
    people,
    rfis,
    signInAsPerson,
    signOut,
    changePassword,
    hasProjectAccess,
    isProjectContractorMember,
  } = useApp();
  const [showAlerts, setShowAlerts] = useState(false);
  const [showUsers, setShowUsers] = useState(false);
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  useEffect(() => {
    if (isCloudConnected && isHydrated && !currentUser) {
      router.replace("/m/login");
    }
  }, [isCloudConnected, isHydrated, currentUser, router]);

  const notifications = rfis
    .filter((r) => {
      if (!currentUser) return false;
      if (projectId && r.projectId !== projectId) return false;
      if (!hasProjectAccess(r.projectId, "rfi", "view")) return false;
      if (isProjectContractorMember(r.projectId)) {
        return r.contractorOrgId === currentUser.orgId || r.createdByPersonId === currentUser.id;
      }
      return true;
    })
    .flatMap((r) => {
      const latest = [...r.auditLog]
        .reverse()
        .find(
          (e) =>
            e.eventType === "Decision" ||
            e.eventType === "Assigned" ||
            e.eventType === "Submitted"
        );
      if (!latest) return [];
      const rev = r.revisions.find((x) => x.revisionNo === latest.revisionNo);
      const isAlert =
        latest.reason === "Returned" || latest.reason === "Rejected";
      return [
        {
          id: `${r.id}-${latest.id}`,
          rfiId: r.id,
          title: isAlert
            ? `${r.rfiNumber} · R${latest.revisionNo} ${latest.reason}`
            : `${r.rfiNumber} · ${latest.eventType}`,
          body: rev?.officialRemarks || latest.details || `By ${latest.actorName}`,
          isAlert,
        },
      ];
    })
    .slice(0, 6);

  return (
    <div className="min-h-screen bg-[#ECEEF0] flex justify-center">
      <div className="w-full max-w-[430px] min-h-screen bg-[#F7F9FB] border-x border-[#C4C5D7] flex flex-col relative">
        {/* Sticky Top Header */}
        <header className="no-print sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#C4C5D7] px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {backHref ? (
              <Link
                href={backHref}
                className="p-1.5 -ml-1.5 rounded-[6px] text-[#191C1E] hover:bg-[#F2F4F6]"
              >
                <ArrowLeft className="w-5 h-5" />
              </Link>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/anuman-logo.png"
                alt="Anuman"
                className="w-7 h-7 object-contain shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="font-headline font-bold text-base text-[#191C1E] truncate flex items-center gap-2">
                <span>{title}</span>
                {(tenant?.logoUrl || orgs[0]?.logoUrl) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={tenant?.logoUrl ?? orgs[0]?.logoUrl}
                    alt={tenant?.name ?? orgs[0]?.name ?? "Company"}
                    className="h-5 max-w-[72px] object-contain"
                  />
                )}
              </div>
              {subtitle && (
                <div className="text-[11px] text-[#434655] truncate">{subtitle}</div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {rightBadge}
            <Link
              href="/projects"
              title="Switch to Desktop Web"
              className="p-1.5 rounded-[6px] text-[#434655] hover:bg-[#F2F4F6]"
            >
              <Laptop className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => setShowUsers((v) => !v)}
              className="w-7 h-7 rounded-full bg-[#0037B0] text-white text-[11px] font-bold flex items-center justify-center"
              title="Switch user"
            >
              {currentUser
                ? `${currentUser.firstName[0]}${currentUser.lastName[0]}`
                : "?"}
            </button>
          </div>
        </header>

        {/* User Switcher Sheet */}
        {showUsers && (
          <div className="absolute top-14 right-3 w-64 bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-2 z-50">
            {!isCloudConnected && (
              <>
                <div className="px-2 py-1 text-[10px] font-bold uppercase text-[#747686]">
                  Switch Mobile User (Demo)
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-[#ECEEF0]">
                  {people
                    .filter((p) => p.status === "Active")
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          signInAsPerson(p.id);
                          setShowUsers(false);
                        }}
                        className={`w-full text-left px-2 py-1.5 text-xs rounded ${
                          currentUser?.id === p.id ? "bg-[#E0E1F4] font-bold" : ""
                        }`}
                      >
                        <div>
                          {p.firstName} {p.lastName}
                        </div>
                        <div className="text-[10px] text-[#434655]">
                          {p.role.replace("_", " ")} · {p.department}
                        </div>
                      </button>
                    ))}
                </div>
              </>
            )}
            {isCloudConnected && currentUser && (
              <button
                type="button"
                onClick={() => {
                  setShowUsers(false);
                  setNewPwd("");
                  setConfirmPwd("");
                  setPwdMsg(null);
                  setShowPwdModal(true);
                }}
                className="w-full text-center text-xs font-bold text-[#191C1E] py-1.5 border-b border-[#ECEEF0] mb-1"
              >
                Change password
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await signOut();
                setShowUsers(false);
                router.push("/m/login");
              }}
              className={`w-full text-center text-xs font-bold text-[#BA1A1A] py-1.5 ${
                !isCloudConnected ? "mt-1 pt-1.5 border-t border-[#ECEEF0]" : ""
              }`}
            >
              Sign out to Login
            </button>
          </div>
        )}

        {/* Alerts Drawer */}
        {showAlerts && (
          <div className="fixed inset-0 bg-black/40 z-40 flex justify-center items-end">
            <div className="w-full max-w-[430px] bg-[#FFFFFF] rounded-t-[12px] border-t border-[#C4C5D7] p-4 max-h-[70vh] overflow-y-auto space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-headline font-bold text-base text-[#191C1E]">
                  Site Alerts ({notifications.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowAlerts(false)}
                  className="text-xs font-bold text-[#0037B0]"
                >
                  Close
                </button>
              </div>
              {notifications.length === 0 ? (
                <div className="text-xs text-[#747686] py-6 text-center">
                  No alerts right now.
                </div>
              ) : (
                <div className="space-y-2">
                  {notifications.map((n) => (
                    <Link
                      key={n.id}
                      href={`/m/rfi/${n.rfiId}`}
                      onClick={() => setShowAlerts(false)}
                      className="block p-3 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] space-y-0.5"
                    >
                      <div
                        className={`text-xs font-bold ${
                          n.isAlert ? "text-[#BA1A1A]" : "text-[#0037B0]"
                        }`}
                      >
                        {n.title}
                      </div>
                      <div className="text-xs text-[#434655]">{n.body}</div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Main Content */}
        <main className={`flex-1 p-4 ${hideBottomNav ? "pb-24" : "pb-20"}`}>
          {children}
        </main>

        {/* Change Own Password Sheet */}
        {showPwdModal && currentUser && (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-sm w-full p-4 space-y-3">
              <div className="font-headline font-bold text-base text-[#191C1E]">
                Change Password
              </div>
              {pwdMsg && (
                <div
                  className={`p-2 rounded border text-xs font-bold ${
                    pwdMsg.ok
                      ? "bg-[#DCFCE7] border-[#BBF7D0] text-[#14532D]"
                      : "bg-[#FFDAD6] border-[#FCA5A5] text-[#93000A]"
                  }`}
                >
                  {pwdMsg.text}
                </div>
              )}
              <input
                type="password"
                minLength={6}
                placeholder="New password (min 6 chars)"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <input
                type="password"
                minLength={6}
                placeholder="Confirm new password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPwdModal(false)}
                  className="px-3 py-1.5 rounded border border-[#C4C5D7] text-xs font-bold"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={pwdSaving}
                  onClick={async () => {
                    if (newPwd.trim().length < 6) {
                      setPwdMsg({ ok: false, text: "Min 6 characters." });
                      return;
                    }
                    if (newPwd !== confirmPwd) {
                      setPwdMsg({ ok: false, text: "Passwords do not match." });
                      return;
                    }
                    setPwdSaving(true);
                    const res = await changePassword(newPwd);
                    setPwdSaving(false);
                    if (!res.ok) {
                      setPwdMsg({ ok: false, text: res.error ?? "Failed." });
                      return;
                    }
                    setPwdMsg({ ok: true, text: "Password updated!" });
                    setNewPwd("");
                    setConfirmPwd("");
                  }}
                  className="px-3 py-1.5 rounded bg-[#0037B0] text-white text-xs font-bold disabled:opacity-60"
                >
                  {pwdSaving ? "Saving..." : "Update"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Tab Bar */}
        {!hideBottomNav && (
          <nav className="no-print fixed bottom-0 w-full max-w-[430px] bg-[#FFFFFF] border-t border-[#C4C5D7] grid grid-cols-3 h-14 z-30">
            <Link
              href="/m"
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                pathname === "/m" ? "text-[#0037B0]" : "text-[#434655]"
              }`}
            >
              <Home className="w-4 h-4" />
              Project
            </Link>
            <Link
              href={
                projectId && hasProjectAccess(projectId, "qcQueue", "view")
                  ? "/m/assign"
                  : currentUser?.role === "qc_inspector" ||
                    (projectId && hasProjectAccess(projectId, "rfi", "edit") && !isProjectContractorMember(projectId))
                  ? "/m/assigned"
                  : "/m/rfis"
              }
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                pathname.startsWith("/m/rfi") ||
                pathname.startsWith("/m/assign")
                  ? "text-[#0037B0]"
                  : "text-[#434655]"
              }`}
            >
              {currentUser?.role === "qc_inspector" ||
              (projectId && hasProjectAccess(projectId, "rfi", "edit") && !isProjectContractorMember(projectId)) ? (
                <UserCheck className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              QC
            </Link>
            <button
              type="button"
              onClick={() => setShowAlerts(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-[#434655] relative"
            >
              <Bell className="w-4 h-4" />
              Alerts ({notifications.length})
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
