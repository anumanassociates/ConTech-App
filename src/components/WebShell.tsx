"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  CheckSquare,
  ChevronLeft,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Settings,
  SlidersHorizontal,
  Smartphone,
  UserCheck,
  ArrowLeftRight,
  Box,
  KeyRound,
} from "lucide-react";
import { useApp } from "@/lib/store/AppContext";

export function WebShell({
  projectId,
  children,
}: {
  projectId?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    isCloudConnected,
    isHydrated,
    tenant,
    currentUser,
    currentOrg,
    orgs,
    people,
    projects,
    projectMembers,
    rfis,
    signInAsPerson,
    signOut,
    changePassword,
    addDelegation,
    hasProjectAccess,
    hasProjectNodeAccess,
    isProjectContractorMember,
  } = useApp();
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showDelegateModal, setShowDelegateModal] = useState(false);
  const [delegateToId, setDelegateToId] = useState("");
  const todayIso = new Date().toISOString().slice(0, 10);
  const [delegateStart, setDelegateStart] = useState(todayIso);
  const [delegateEnd, setDelegateEnd] = useState(todayIso);
  const [delegateError, setDelegateError] = useState("");
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  const project = projectId ? projects.find((p) => p.id === projectId) : undefined;
  const qcPeople = people.filter((p) => {
    if (p.status !== "Active" || p.id === currentUser?.id) return false;
    if (project) {
      const mem = projectMembers.find(
        (m) => m.projectId === project.id && m.personId === p.id && m.active
      );
      if (!mem) return false;
    }
    const org = orgs.find((o) => o.id === p.orgId);
    return org?.type !== "contractor" && p.role !== "contractor_engineer" && p.role !== "pm_contractor";
  });
  const resolvedDelegateToId = qcPeople.some((p) => p.id === delegateToId)
    ? delegateToId
    : qcPeople[0]?.id ?? "";

  useEffect(() => {
    if (isCloudConnected && isHydrated && !currentUser) {
      router.replace("/login");
    }
  }, [isCloudConnected, isHydrated, currentUser, router]);

  // Build role-aware notifications (especially Returned/Rejected reasons for contractors)
  const notifications = rfis
    .filter((r) => {
      if (!currentUser) return false;
      if (!hasProjectAccess(r.projectId, "rfi", "view")) return false;
      if (isProjectContractorMember(r.projectId)) {
        return r.contractorOrgId === currentUser.orgId || r.createdByPersonId === currentUser.id;
      }
      return true;
    })
    .flatMap((r) => {
      const latestDecision = [...r.auditLog]
        .reverse()
        .find((e) => e.eventType === "Decision" || e.eventType === "Assigned" || e.eventType === "Submitted");
      if (!latestDecision) return [];
      const prevRev = r.revisions.find((rev) => rev.revisionNo === latestDecision.revisionNo);
      const isReturnedOrRejected =
        latestDecision.reason === "Returned" || latestDecision.reason === "Rejected";
      if (
        (currentUser?.role === "contractor_engineer" || currentUser?.role === "pm_contractor") &&
        latestDecision.eventType !== "Decision"
      ) {
        return [];
      }
      return [
        {
          id: `${r.id}-${latestDecision.id}`,
          rfiId: r.id,
          projectId: r.projectId,
          rfiNumber: r.rfiNumber,
          revNo: latestDecision.revisionNo,
          title: isReturnedOrRejected
            ? `${r.rfiNumber} · R${latestDecision.revisionNo} ${latestDecision.reason}`
            : `${r.rfiNumber} · ${latestDecision.eventType}`,
          body:
            prevRev?.officialRemarks ||
            latestDecision.details ||
            `By ${latestDecision.actorName}`,
          isAlert: isReturnedOrRejected,
        },
      ];
    })
    .slice(0, 6);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#191C1E]">
      {/* Top Bar */}
      <header className="no-print h-14 bg-[#FFFFFF] border-b border-[#C4C5D7] px-5 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-6">
          <Link href="/projects" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/anuman-logo.png"
              alt="Anuman"
              className="w-8 h-8 object-contain"
            />
            <span className="font-headline font-bold text-[17px] tracking-tight text-[#191C1E]">
              Anuman App
            </span>
          </Link>

          {(tenant?.logoUrl || orgs[0]?.logoUrl) && (
            <div className="hidden sm:flex items-center gap-2 pl-4 border-l border-[#C4C5D7]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={tenant?.logoUrl ?? orgs[0]?.logoUrl}
                alt={tenant?.name ?? orgs[0]?.name ?? "Company"}
                className="h-7 max-w-[110px] object-contain"
              />
              <span className="text-xs font-bold text-[#434655]">
                {tenant?.name ?? orgs[0]?.name}
              </span>
            </div>
          )}

          <nav className="hidden md:flex items-center gap-1">
            <Link
              href="/projects"
              className={`px-3 py-1.5 rounded-[6px] text-sm font-bold transition-colors ${
                pathname.startsWith("/projects")
                  ? "bg-[#E0E1F4] text-[#0037B0]"
                  : "text-[#434655] hover:bg-[#F2F4F6]"
              }`}
            >
              Project
            </Link>
            <Link
              href="/engine"
              className={`px-3 py-1.5 rounded-[6px] text-sm font-bold transition-colors ${
                pathname.startsWith("/engine")
                  ? "bg-[#E0E1F4] text-[#0037B0]"
                  : "text-[#434655] hover:bg-[#F2F4F6]"
              }`}
            >
              Engine
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-bold border ${
              isCloudConnected
                ? "bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]"
                : "bg-[#F2F4F6] text-[#434655] border-[#C4C5D7]"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isCloudConnected ? "bg-[#15803D]" : "bg-[#747686]"
              }`}
            />
            {isCloudConnected ? "Supabase Live" : "Local Mode"}
          </span>
          <Link
            href="/m"
            title="Switch to Mobile Field UI"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#C4C5D7] bg-[#F2F4F6] hover:bg-[#E0E1F4] text-xs font-bold text-[#191C1E]"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#0037B0]" />
            <span className="hidden sm:inline">Mobile UI</span>
          </Link>
          <Link
            href="/engine"
            title="Engine Settings"
            className="p-2 rounded-[6px] text-[#434655] hover:bg-[#F2F4F6]"
          >
            <Settings className="w-4 h-4" />
          </Link>
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifications((v) => !v);
                setShowSwitcher(false);
              }}
              title="Notifications"
              className="p-2 rounded-[6px] text-[#434655] hover:bg-[#F2F4F6] relative"
            >
              <Bell className="w-4 h-4" />
              {notifications.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#BA1A1A]" />
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-2 z-50">
                <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#747686]">
                  Notifications ({notifications.length})
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#ECEEF0]">
                  {notifications.length === 0 ? (
                    <div className="px-2.5 py-4 text-xs text-[#747686] text-center">
                      No recent notifications
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <Link
                        key={n.id}
                        href={`/projects/${n.projectId}/quality/rfi/${n.rfiId}`}
                        onClick={() => setShowNotifications(false)}
                        className="block px-2.5 py-2 rounded-[6px] hover:bg-[#F2F4F6] space-y-0.5"
                      >
                        <div
                          className={`text-xs font-bold ${
                            n.isAlert ? "text-[#BA1A1A]" : "text-[#0037B0]"
                          }`}
                        >
                          {n.title}
                        </div>
                        <div className="text-[11px] text-[#434655] line-clamp-2">
                          {n.body}
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Role / User Switcher for Demo & Testing */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSwitcher((v) => !v)}
              className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-[6px] border border-[#C4C5D7] bg-[#F2F4F6] hover:bg-[#E6E8EA] text-left"
            >
              <div className="w-7 h-7 rounded-full bg-[#0037B0] text-white flex items-center justify-center text-xs font-bold">
                {currentUser ? `${currentUser.firstName[0]}${currentUser.lastName[0]}` : "?"}
              </div>
              <div className="hidden sm:block leading-tight">
                <div className="text-xs font-bold text-[#191C1E]">
                  {currentUser
                    ? `${currentUser.firstName} ${currentUser.lastName}`
                    : "Signed out"}
                </div>
                <div className="text-[11px] text-[#434655]">
                  {currentUser?.role.replace("_", " ")} · {currentOrg?.name ?? ""}
                </div>
              </div>
            </button>

            {showSwitcher && (
              <div className="absolute right-0 mt-2 w-72 bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-2 z-50">
                {!isCloudConnected && (
                  <>
                    <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#747686]">
                      Switch Active User (Local Demo)
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-[#ECEEF0]">
                      {people
                        .filter((p) => p.status === "Active")
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              signInAsPerson(p.id);
                              setShowSwitcher(false);
                            }}
                            className={`w-full text-left px-2.5 py-2 rounded-[6px] text-xs hover:bg-[#F2F4F6] flex items-center justify-between ${
                              currentUser?.id === p.id ? "bg-[#E0E1F4] font-bold" : ""
                            }`}
                          >
                            <div>
                              <div className="text-[#191C1E]">
                                {p.firstName} {p.lastName}
                              </div>
                              <div className="text-[11px] text-[#434655]">
                                {p.designation} · {p.role}
                              </div>
                            </div>
                            {currentUser?.id === p.id && (
                              <span className="text-[10px] text-[#0037B0]">Active</span>
                            )}
                          </button>
                        ))}
                    </div>
                  </>
                )}
                <div className={!isCloudConnected ? "border-t border-[#ECEEF0] mt-1 pt-1" : "space-y-1"}>
                  {isCloudConnected && currentUser && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSwitcher(false);
                        setNewPwd("");
                        setConfirmPwd("");
                        setPwdMsg(null);
                        setShowPwdModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-bold text-[#191C1E] hover:bg-[#F2F4F6] rounded-[6px]"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#0037B0]" />
                      Change password
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await signOut();
                      setShowSwitcher(false);
                      router.push("/login");
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-bold text-[#BA1A1A] hover:bg-[#FFDAD6] rounded-[6px]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out to Login Screen
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        {/* 240px Left Rail inside a Project */}
        {project && (
          <aside className="no-print w-[240px] shrink-0 bg-[#FFFFFF] border-r border-[#C4C5D7] flex flex-col justify-between p-4">
            <div className="space-y-4">
              <Link
                href="/projects"
                className="flex items-center gap-1.5 text-xs font-bold text-[#434655] hover:text-[#0037B0]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                All Projects
              </Link>

              <div className="p-3 rounded-[6px] bg-[#F2F4F6] border border-[#C4C5D7]">
                <div className="font-mono-tabular text-[11px] text-[#747686]">
                  {project.code}
                </div>
                <div className="font-headline font-bold text-sm text-[#191C1E] truncate">
                  {project.name}
                </div>
                <div className="text-xs text-[#434655] mt-0.5">{project.location}</div>
              </div>

              <nav className="space-y-1">
                {hasProjectAccess(project.id, "projectSetup", "view") && (
                  <Link
                    href={`/projects/${project.id}/setup`}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold ${
                      pathname.includes("/setup")
                        ? "bg-[#E0E1F4] text-[#0037B0]"
                        : "text-[#434655] hover:bg-[#F2F4F6]"
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    Project Setup
                  </Link>
                )}
                {(hasProjectAccess(project.id, "rfi", "view") ||
                  hasProjectAccess(project.id, "cube", "view") ||
                  hasProjectAccess(project.id, "qcQueue", "view")) && (
                  <>
                    <Link
                      href={`/projects/${project.id}/site-data`}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold ${
                        pathname.includes("/site-data") || pathname.includes("/quality")
                          ? "bg-[#E0E1F4] text-[#0037B0]"
                          : "text-[#434655] hover:bg-[#F2F4F6]"
                      }`}
                    >
                      <FolderKanban className="w-4 h-4" />
                      Site Data
                    </Link>
                    <div className="pl-4 space-y-1">
                      <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#747686]">
                        Quality
                      </div>
                      <div className="pl-3 space-y-1 border-l border-[#C4C5D7] ml-3">
                        {hasProjectAccess(project.id, "rfi", "view") && (
                          <Link
                            href={`/projects/${project.id}/quality/rfi`}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-xs font-bold ${
                              pathname.includes("/quality/rfi")
                                ? "bg-[#F2F4F6] text-[#0037B0]"
                                : "text-[#434655] hover:bg-[#F2F4F6]"
                            }`}
                          >
                            <Building2 className="w-3.5 h-3.5" />
                            RFI
                          </Link>
                        )}
                        {hasProjectAccess(project.id, "cube", "view") && (
                          <Link
                            href={`/projects/${project.id}/quality/cubes`}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-xs font-bold ${
                              pathname.includes("/quality/cubes")
                                ? "bg-[#F2F4F6] text-[#0037B0]"
                                : "text-[#434655] hover:bg-[#F2F4F6]"
                            }`}
                          >
                            <Box className="w-3.5 h-3.5" />
                            Cube
                          </Link>
                        )}
                        {hasProjectAccess(project.id, "qcQueue", "view") && (
                          <Link
                            href={`/projects/${project.id}/quality/queue`}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-xs font-bold ${
                              pathname.includes("/quality/queue")
                                ? "bg-[#F2F4F6] text-[#0037B0]"
                                : "text-[#434655] hover:bg-[#F2F4F6]"
                            }`}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            QC Lead Queue
                          </Link>
                        )}
                      </div>
                    </div>
                  </>
                )}
                <Link
                  href={`/projects/${project.id}/dashboard`}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold ${
                    pathname.includes("/dashboard")
                      ? "bg-[#E0E1F4] text-[#0037B0]"
                      : "text-[#434655] hover:bg-[#F2F4F6]"
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard
                </Link>

                {(hasProjectNodeAccess(project.id, "quality.qcQueue", "admin") ||
                  currentUser?.role === "qc_lead") && (
                  <button
                    type="button"
                    onClick={() => {
                      setDelegateError("");
                      setShowDelegateModal(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold text-[#006A63] hover:bg-[#99EFE5]/40"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                    Delegate role
                  </button>
                )}
              </nav>
            </div>

            {hasProjectNodeAccess(project.id, "projectSetup.qualitySla", "view") && (
              <div className="pt-4 border-t border-[#ECEEF0]">
                <Link
                  href={`/projects/${project.id}/setup?tab=quality`}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-bold text-[#434655] hover:bg-[#F2F4F6]"
                >
                  <Settings className="w-4 h-4" />
                  Setting
                </Link>
              </div>
            )}
          </aside>
        )}

        {/* Main Workspace */}
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Delegate Role Modal */}
      {showDelegateModal && project && currentUser && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
            <h3 className="font-headline font-bold text-lg text-[#191C1E]">
              Delegate QC Lead Role
            </h3>
            <p className="text-xs text-[#434655]">
              Actions taken by the delegate during this window are logged &ldquo;on behalf of{" "}
              {currentUser.firstName} {currentUser.lastName}&rdquo;.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#434655] mb-1">
                  Delegate to
                </label>
                <select
                  value={resolvedDelegateToId}
                  onChange={(e) => setDelegateToId(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] bg-[#FFFFFF] text-sm"
                >
                  {qcPeople
                    .filter((p) => p.id !== currentUser.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.firstName} {p.lastName} ({p.designation})
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={delegateStart}
                    onChange={(e) => setDelegateStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#434655] mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={delegateEnd}
                    onChange={(e) => setDelegateEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] font-mono-tabular text-xs"
                  />
                </div>
              </div>
            </div>
            {delegateError && (
              <div className="p-2.5 rounded-[6px] bg-[#FFDAD6] border border-[#FCA5A5] text-xs font-bold text-[#93000A]">
                {delegateError}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDelegateModal(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#434655]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!resolvedDelegateToId) return;
                  const res = await addDelegation({
                    projectId: project.id,
                    fromPersonId: currentUser.id,
                    toPersonId: resolvedDelegateToId,
                    startDate: delegateStart,
                    endDate: delegateEnd,
                  });
                  if (!res.ok) {
                    setDelegateError(res.error ?? "Failed to save delegation.");
                    return;
                  }
                  setShowDelegateModal(false);
                }}
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
              >
                Save delegation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Own Password Modal */}
      {showPwdModal && currentUser && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-sm w-full p-5 space-y-4">
            <h3 className="font-headline font-bold text-lg text-[#191C1E]">
              Change Password
            </h3>
            <p className="text-xs text-[#434655]">
              Update the sign-in password for <strong>{currentUser.email}</strong>.
            </p>
            {pwdMsg && (
              <div
                className={`p-2.5 rounded-[6px] border text-xs font-bold ${
                  pwdMsg.ok
                    ? "bg-[#DCFCE7] border-[#BBF7D0] text-[#14532D]"
                    : "bg-[#FFDAD6] border-[#FCA5A5] text-[#93000A]"
                }`}
              >
                {pwdMsg.text}
              </div>
            )}
            <div className="space-y-3">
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
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowPwdModal(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold text-[#434655]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={pwdSaving}
                onClick={async () => {
                  if (newPwd.trim().length < 6) {
                    setPwdMsg({ ok: false, text: "Password must be at least 6 characters." });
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
                    setPwdMsg({ ok: false, text: res.error ?? "Failed to update password." });
                    return;
                  }
                  setPwdMsg({ ok: true, text: "Password updated! Use it next time you sign in." });
                  setNewPwd("");
                  setConfirmPwd("");
                }}
                className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold disabled:opacity-60"
              >
                {pwdSaving ? "Saving..." : "Update Password"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
