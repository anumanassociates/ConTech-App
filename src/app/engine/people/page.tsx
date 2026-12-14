"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronRight, KeyRound, Pencil, Plus, Trash2, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";
import { CompanyPerson, Department, UserRole } from "@/lib/types";

const DEPARTMENTS: Department[] = [
  "Architect",
  "Structural",
  "MEP",
  "QC",
  "Safety",
  "Contractor",
  "Management",
  "CXO",
  "PM",
  "Other",
];

export default function EngineCompanyPeoplePage() {
  const {
    people,
    orgs,
    projects,
    inviteCodes,
    currentUser,
    addPerson,
    updatePerson,
    togglePersonStatus,
    deletePerson,
    createInviteCode,
  } = useApp();
  const [showAdd, setShowAdd] = useState(false);
  const [editingPerson, setEditingPerson] = useState<CompanyPerson | null>(null);
  const [editNewPassword, setEditNewPassword] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [inviteBanner, setInviteBanner] = useState("");
  const [bannerIsError, setBannerIsError] = useState(false);

  const [employeeId, setEmployeeId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [initialPassword, setInitialPassword] = useState("");
  const [designation, setDesignation] = useState("Engineer");
  const [department, setDepartment] = useState<Department>("Contractor");
  const [orgId, setOrgId] = useState("");
  const [role, setRole] = useState<UserRole>("employee");

  const [invProjectId, setInvProjectId] = useState("");
  const [invOrgId, setInvOrgId] = useState("");
  const [invRole, setInvRole] = useState<UserRole>("contractor_engineer");

  const pickOrgForRole = (r: UserRole) => {
    const targetType =
      r === "contractor_engineer" || r === "pm_contractor"
        ? "contractor"
        : "qc_team";
    return orgs.find((o) => o.type === targetType)?.id ?? orgs[0]?.id ?? "";
  };

  const resolvedOrgId = orgs.some((o) => o.id === orgId)
    ? orgId
    : pickOrgForRole(role);
  const resolvedInvProjectId = projects.some((p) => p.id === invProjectId)
    ? invProjectId
    : projects[0]?.id ?? "";
  const resolvedInvOrgId = orgs.some((o) => o.id === invOrgId)
    ? invOrgId
    : pickOrgForRole(invRole);

  const handleAddPerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedOrgId) {
      setInviteBanner("No organization loaded yet.");
      return;
    }
    const res = await addPerson(
      {
        orgId: resolvedOrgId,
        employeeId: employeeId || `AA ${people.length + 1}`,
        firstName,
        lastName,
        phone,
        email,
        designation,
        department,
        role,
        status: "Active",
      },
      initialPassword
    );
    if (res.message) {
      setBannerIsError(!res.ok);
      setInviteBanner(res.message);
    }
    if (res.ok) {
      setShowAdd(false);
      setEmployeeId("");
      setFirstName("");
      setLastName("");
      setPhone("");
      setEmail("");
      setInitialPassword("");
    } else {
      setShowAdd(false);
    }
  };

  const formatCompanyRole = (r: UserRole) => {
    if (r === "admin") return "Admin";
    if (r === "contractor_engineer" || r === "pm_contractor") return "Contractor";
    return "Employee";
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPerson) return;
    const nextOrgId = pickOrgForRole(editingPerson.role) || editingPerson.orgId;
    const res = await updatePerson(
      editingPerson.id,
      {
        orgId: nextOrgId,
        employeeId: editingPerson.employeeId,
        firstName: editingPerson.firstName,
        lastName: editingPerson.lastName,
        phone: editingPerson.phone,
        email: editingPerson.email,
        designation: editingPerson.designation,
        department: editingPerson.department,
        role: editingPerson.role,
      },
      editNewPassword.trim() || undefined
    );
    if (!res.ok) {
      setBannerIsError(true);
      setInviteBanner(`Could not update person: ${res.error}`);
    } else {
      setBannerIsError(false);
      setInviteBanner(
        editNewPassword.trim()
          ? `Updated ${editingPerson.firstName} ${editingPerson.lastName} & reset password.`
          : `Updated ${editingPerson.firstName} ${editingPerson.lastName}.`
      );
      setEditingPerson(null);
      setEditNewPassword("");
    }
  };

  return (
    <WebShell>
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-xs font-bold text-[#434655]">
          <Link href="/engine" className="hover:text-[#0037B0]">
            Engine
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#191C1E]">Company People</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="font-headline font-bold text-[24px] text-[#191C1E]">
            Company People
          </h1>
          {currentUser?.role === "admin" && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowInvite(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] border border-[#006A63] text-[#006A63] hover:bg-[#99EFE5]/30 text-xs font-bold"
              >
                <KeyRound className="w-4 h-4" />
                Generate Invite Code
              </button>
              <button
                type="button"
                onClick={() => setShowAdd(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold"
              >
                <Plus className="w-4 h-4" />
                Add People
              </button>
            </div>
          )}
        </div>

        {inviteBanner && (
          <div
            className={`p-3 rounded-[6px] border text-xs font-bold flex items-center justify-between ${
              bannerIsError
                ? "bg-[#FFDAD6] border-[#FCA5A5] text-[#93000A]"
                : "bg-[#E0F2FE] border-[#BAE6FD] text-[#0C4A6E]"
            }`}
          >
            <span>{inviteBanner}</span>
            <button
              type="button"
              onClick={() => {
                setInviteBanner("");
                setBannerIsError(false);
              }}
              className="underline ml-4"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#C4C5D7] bg-[#F2F4F6] text-[11px] font-bold uppercase tracking-wider text-[#434655]">
                <th className="py-3 px-4">Employee ID</th>
                <th className="py-3 px-4">First Name</th>
                <th className="py-3 px-4">Last Name</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Mail ID</th>
                <th className="py-3 px-4">Designation</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                {currentUser?.role === "admin" && (
                  <th className="py-3 px-4 text-right">Admin Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF0] text-sm">
              {people.map((p) => (
                <tr key={p.id} className="hover:bg-[#F7F9FB]">
                  <td className="py-3 px-4 font-mono-tabular text-xs font-semibold">
                    {p.employeeId}
                  </td>
                  <td className="py-3 px-4 font-bold">{p.firstName}</td>
                  <td className="py-3 px-4">{p.lastName}</td>
                  <td className="py-3 px-4 font-mono-tabular text-xs">{p.phone}</td>
                  <td className="py-3 px-4 text-xs text-[#434655]">{p.email}</td>
                  <td className="py-3 px-4">{p.designation}</td>
                  <td className="py-3 px-4">
                    <span className="inline-flex px-2 py-0.5 rounded-[4px] text-[11px] font-bold bg-[#F2F4F6] text-[#191C1E] border border-[#C4C5D7]">
                      {p.department}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="inline-flex px-2 py-0.5 rounded-[4px] text-[11px] font-bold bg-[#EEF2FF] text-[#0037B0] border border-[#C7D2FE]">
                      {formatCompanyRole(p.role)}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-[4px] text-[11px] font-bold ${
                        p.status === "Active"
                          ? "bg-[#DCFCE7] text-[#14532D]"
                          : "bg-[#E6E8EA] text-[#434655]"
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  {currentUser?.role === "admin" && (
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPerson(p);
                          setEditNewPassword("");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-[11px] font-bold border border-[#C4C5D7] text-[#191C1E] hover:bg-[#F2F4F6]"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await togglePersonStatus(p.id);
                          if (!res.ok && res.error) {
                            setBannerIsError(true);
                            setInviteBanner(res.error);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-[4px] text-[11px] font-bold border ${
                          p.status === "Active"
                            ? "border-[#BA1A1A] text-[#BA1A1A] hover:bg-[#FFDAD6]"
                            : "border-[#15803D] text-[#15803D] hover:bg-[#DCFCE7]"
                        }`}
                      >
                        {p.status === "Active" ? "Make In-Active" : "Activate"}
                      </button>
                      {p.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (
                              !window.confirm(
                                `Delete ${p.firstName} ${p.lastName} (${p.email}) permanently?`
                              )
                            ) {
                              return;
                            }
                            const res = await deletePerson(p.id);
                            if (!res.ok) {
                              setBannerIsError(true);
                              setInviteBanner(res.error ?? "Failed to delete person.");
                            } else {
                              setBannerIsError(false);
                              setInviteBanner(`Deleted ${p.firstName} ${p.lastName}.`);
                            }
                          }}
                          title="Delete person (Admin only)"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] font-bold border border-[#BA1A1A] text-[#BA1A1A] hover:bg-[#FFDAD6]"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Active Invite Codes */}
        <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-5 space-y-3">
          <h2 className="font-headline font-bold text-base text-[#191C1E]">
            Field Onboarding Invite Codes
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {inviteCodes.map((c) => {
              const org = orgs.find((o) => o.id === c.orgId);
              return (
                <div
                  key={c.id}
                  className="p-3 rounded-[6px] border border-[#C4C5D7] bg-[#F7F9FB] flex items-center justify-between"
                >
                  <div>
                    <div className="font-mono-tabular text-sm font-bold text-[#0037B0]">
                      {c.code}
                    </div>
                    <div className="text-[11px] text-[#434655]">
                      {org?.name} · {c.role.replace("_", " ")}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-[4px] ${
                      c.usedByEmail
                        ? "bg-[#E6E8EA] text-[#434655]"
                        : "bg-[#DCFCE7] text-[#14532D]"
                    }`}
                  >
                    {c.usedByEmail ? "Used" : "Active"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add Person Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline font-bold text-lg">Add People</h3>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <form onSubmit={handleAddPerson} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Employee ID (e.g. AA 07)"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
                <input
                  required
                  placeholder="Designation (e.g. Engineer)"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="First Name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
                <input
                  required
                  placeholder="Last Name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <input
                required
                placeholder="Contact (+91 ...)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <input
                required
                type="email"
                placeholder="Mail ID"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <div>
                <input
                  type="text"
                  minLength={6}
                  placeholder="Initial Password (min 6 chars — skips email rate limit)"
                  value={initialPassword}
                  onChange={(e) => setInitialPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
                <p className="text-[11px] text-[#747686] mt-1">
                  Recommended: set an initial password so the user can sign in immediately without waiting for email.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value as Department)}
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                >
                  <option value="admin">Admin</option>
                  <option value="contractor_engineer">Contractor</option>
                  <option value="employee">Employee</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                >
                  Save Person
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Person Modal */}
      {editingPerson && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline font-bold text-lg">Edit Person</h3>
              <button type="button" onClick={() => setEditingPerson(null)}>
                <X className="w-5 h-5 text-[#747686]" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Employee ID"
                  value={editingPerson.employeeId}
                  onChange={(e) =>
                    setEditingPerson({ ...editingPerson, employeeId: e.target.value })
                  }
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
                <input
                  required
                  placeholder="Designation"
                  value={editingPerson.designation}
                  onChange={(e) =>
                    setEditingPerson({ ...editingPerson, designation: e.target.value })
                  }
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="First Name"
                  value={editingPerson.firstName}
                  onChange={(e) =>
                    setEditingPerson({ ...editingPerson, firstName: e.target.value })
                  }
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
                <input
                  required
                  placeholder="Last Name"
                  value={editingPerson.lastName}
                  onChange={(e) =>
                    setEditingPerson({ ...editingPerson, lastName: e.target.value })
                  }
                  className="px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
                />
              </div>
              <input
                required
                placeholder="Contact"
                value={editingPerson.phone}
                onChange={(e) =>
                  setEditingPerson({ ...editingPerson, phone: e.target.value })
                }
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <input
                required
                type="email"
                placeholder="Mail ID"
                value={editingPerson.email}
                onChange={(e) =>
                  setEditingPerson({ ...editingPerson, email: e.target.value })
                }
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <input
                type="text"
                minLength={6}
                placeholder="Reset Password (optional, min 6 chars)"
                value={editNewPassword}
                onChange={(e) => setEditNewPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={editingPerson.department}
                  onChange={(e) =>
                    setEditingPerson({
                      ...editingPerson,
                      department: e.target.value as Department,
                    })
                  }
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={
                    editingPerson.role === "admin"
                      ? "admin"
                      : editingPerson.role === "contractor_engineer" ||
                          editingPerson.role === "pm_contractor"
                        ? "contractor_engineer"
                        : "employee"
                  }
                  onChange={(e) =>
                    setEditingPerson({
                      ...editingPerson,
                      role: e.target.value as UserRole,
                    })
                  }
                  className="px-2.5 py-2 rounded-[6px] border border-[#C4C5D7] text-xs bg-white"
                >
                  <option value="admin">Admin</option>
                  <option value="contractor_engineer">Contractor</option>
                  <option value="employee">Employee</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPerson(null)}
                  className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#0037B0] text-white text-xs font-bold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Generate Invite Code Modal */}
      {showInvite && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] max-w-md w-full p-5 space-y-4">
            <h3 className="font-headline font-bold text-lg">
              Generate Mobile Invite Code
            </h3>
            <div className="space-y-3">
              <select
                value={resolvedInvProjectId}
                onChange={(e) => setInvProjectId(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={invRole}
                onChange={(e) => setInvRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 rounded-[6px] border border-[#C4C5D7] text-sm bg-white"
              >
                <option value="contractor_engineer">Contractor</option>
                <option value="employee">Employee</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowInvite(false)}
                className="px-4 py-2 rounded-[6px] border border-[#C4C5D7] text-xs font-bold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!resolvedInvProjectId || !resolvedInvOrgId) {
                    setInviteBanner("Select a project and organization first.");
                    return;
                  }
                  const res = await createInviteCode({
                    projectId: resolvedInvProjectId,
                    orgId: resolvedInvOrgId,
                    role: invRole,
                  });
                  if (res.ok && res.invite) {
                    setInviteBanner(`Invite code created: ${res.invite.code}`);
                  } else if (res.error) {
                    setInviteBanner(`Failed to save invite code: ${res.error}`);
                  }
                  setShowInvite(false);
                }}
                className="px-4 py-2 rounded-[6px] bg-[#006A63] text-white text-xs font-bold"
              >
                Generate Code
              </button>
            </div>
          </div>
        </div>
      )}
    </WebShell>
  );
}
