"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Camera,
  Home,
  Laptop,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  useAuth,
  useProjectStore,
  useRfiStore,
  useSuiteModules,
} from "@/lib/store/AppContext";
import { AlertPriority, buildCompositeNotificationsAndTasks } from "@/lib/notifications";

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
  const { isCloudConnected, currentUser, people, signInAsPerson, signOut } = useAuth();
  const { projects, projectMembers, ensureProjectLoaded } = useProjectStore();
  const { rfis } = useRfiStore();
  const {
    safetyRecords,
    hindrances,
    projectDocuments,
    ipcBills,
    dprEntries,
    scheduleActivities,
    momMeetings,
    submittals,
    permitsNoc,
    contractsBoq,
    projectMail,
    changeEvents,
    gatePasses,
    punchListItems,
    handoverRecords,
  } = useSuiteModules();

  const [showAlerts, setShowAlerts] = useState(false);
  const [alertFilter, setAlertFilter] = useState<"All" | AlertPriority>("All");
  const [showUsers, setShowUsers] = useState(false);

  useEffect(() => {
    if (isCloudConnected && !currentUser) {
      router.replace("/m/login");
    }
  }, [isCloudConnected, currentUser, router]);

  useEffect(() => {
    if (projectId) {
      void ensureProjectLoaded(projectId);
    }
  }, [projectId, ensureProjectLoaded]);

  const activeProject = useMemo(
    () => (projectId ? projects.find((p) => p.id === projectId) : undefined),
    [projectId, projects]
  );
  const isSingleModule = Boolean(
    activeProject && (activeProject.enabledModules ?? ["rfi"]).length === 1
  );

  const { alerts, countsByPriority } = useMemo(
    () =>
      buildCompositeNotificationsAndTasks({
        currentUser,
        projects,
        projectMembers,
        rfis,
        safetyRecords,
        hindrances,
        projectDocuments,
        ipcBills,
        dprEntries,
        scheduleActivities,
        momMeetings,
        submittals,
        permitsNoc,
        contractsBoq,
        projectMail,
        changeEvents,
        gatePasses,
        punchListItems,
        handoverRecords,
      }),
    [
      currentUser,
      projects,
      projectMembers,
      rfis,
      safetyRecords,
      hindrances,
      projectDocuments,
      ipcBills,
      dprEntries,
      scheduleActivities,
      momMeetings,
      submittals,
      permitsNoc,
      contractsBoq,
      projectMail,
      changeEvents,
      gatePasses,
      punchListItems,
      handoverRecords,
    ]
  );

  const notifications = useMemo(
    () =>
      (alertFilter === "All"
        ? alerts
        : alerts.filter((a) => a.priority === alertFilter)
      )
        .filter((a) => !projectId || a.projectId === projectId)
        .slice(0, 10),
    [alerts, alertFilter, projectId]
  );

  return (
    <div className="min-h-screen bg-[#ECEEF0] flex justify-center">
      <div className="w-full max-w-[430px] min-h-screen bg-[#F7F9FB] border-x border-[#C4C5D7] flex flex-col relative">
        {/* Sticky Top Header */}
        <header className="no-print sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#C4C5D7] px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {backHref && (
              <Link
                href={backHref}
                className="p-1.5 -ml-1.5 rounded-[6px] text-[#191C1E] hover:bg-[#F2F4F6]"
              >
                <ArrowLeft className="w-5 h-5" />
              </Link>
            )}
            <div className="min-w-0">
              <div className="font-headline font-bold text-base text-[#191C1E] truncate">
                {title}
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
                  Priority Alerts ({notifications.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowAlerts(false)}
                  className="text-xs font-bold text-[#0037B0]"
                >
                  Close
                </button>
              </div>
              <div className="flex items-center gap-1">
                {(["All", "High", "Medium", "Low"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setAlertFilter(lvl)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      alertFilter === lvl
                        ? "bg-[#0037B0] text-white"
                        : "bg-[#F2F4F6] text-[#434655]"
                    }`}
                  >
                    {lvl} ({lvl === "All" ? alerts.length : countsByPriority[lvl]})
                  </button>
                ))}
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
                      href={n.href}
                      onClick={() => setShowAlerts(false)}
                      className="block p-3 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] space-y-0.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            n.priority === "High"
                              ? "bg-[#FFDAD6] text-[#93000A]"
                              : n.priority === "Medium"
                              ? "bg-[#FEF3C7] text-[#78350F]"
                              : "bg-[#E0F2FE] text-[#0369A1]"
                          }`}
                        >
                          {n.priority}
                        </span>
                        <span className="text-[10px] font-bold text-[#747686]">
                          {n.categoryLabel}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#191C1E]">{n.title}</div>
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

        {/* Bottom Tab Bar */}
        {!hideBottomNav && (
          <nav
            className={`no-print fixed bottom-0 w-full max-w-[430px] bg-[#FFFFFF] border-t border-[#C4C5D7] ${
              isSingleModule ? "grid-cols-3" : "grid-cols-4"
            } grid h-14 z-30`}
          >
            <Link
              href="/m"
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                pathname === "/m" ? "text-[#0037B0]" : "text-[#434655]"
              }`}
            >
              <Home className="w-4 h-4" />
              Home
            </Link>
            <Link
              href={
                currentUser?.role === "qc_inspector"
                  ? "/m/assigned"
                  : currentUser?.role === "qc_lead"
                  ? "/m/assign"
                  : "/m/rfis"
              }
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                pathname.startsWith("/m/rfi") ||
                pathname.startsWith("/m/assign")
                  ? "text-[#0037B0]"
                  : "text-[#434655]"
              }`}
            >
              {currentUser?.role === "qc_inspector" ? (
                <UserCheck className="w-4 h-4" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              IR / RFI
            </Link>
            {!isSingleModule && (
              <Link
                href={projectId ? `/m/field?projectId=${projectId}` : "/m/field"}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                  pathname.startsWith("/m/field")
                    ? "text-[#0037B0]"
                    : "text-[#434655]"
                }`}
              >
                <Camera className="w-4 h-4" />
                Field
              </Link>
            )}
            <button
              type="button"
              onClick={() => setShowAlerts(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-[#434655] relative"
            >
              <Bell className="w-4 h-4" />
              Alerts ({alerts.length})
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
