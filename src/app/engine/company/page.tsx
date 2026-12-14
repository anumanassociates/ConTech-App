"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, ChevronRight, Upload, X } from "lucide-react";
import { WebShell } from "@/components/WebShell";
import { useApp } from "@/lib/store/AppContext";

export default function EngineCompanyDetailsPage() {
  const { tenant, orgs, currentUser, updateCompanyDetails } = useApp();
  const companySource = tenant ?? orgs[0];

  const [name, setName] = useState(companySource?.name ?? "");
  const [address, setAddress] = useState(companySource?.address ?? "");
  const [contact, setContact] = useState(companySource?.contact ?? "");
  const [logoUrl, setLogoUrl] = useState<string | undefined>(companySource?.logoUrl);
  const [statusMsg, setStatusMsg] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (companySource) {
      setName(companySource.name ?? "");
      setAddress(companySource.address ?? "");
      setContact(companySource.contact ?? "");
      setLogoUrl(companySource.logoUrl);
    }
  }, [
    companySource?.id,
    companySource?.name,
    companySource?.address,
    companySource?.contact,
    companySource?.logoUrl,
  ]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setStatusMsg("Logo must be a PNG, JPEG, or WebP image.");
      e.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatusMsg("Logo image must be 5 MB or smaller.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg("");
    const res = await updateCompanyDetails({
      name,
      address,
      contact,
      logoUrl,
    });
    setSaving(false);
    if (!res.ok) {
      setStatusMsg(`Failed to save: ${res.error}`);
    } else {
      setStatusMsg("Company details saved and updated in the top bar.");
    }
  };

  return (
    <WebShell>
      <div className="space-y-6 max-w-2xl">
        <div className="flex items-center gap-2 text-xs font-bold text-[#434655]">
          <Link href="/engine" className="hover:text-[#0037B0]">
            Engine
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#191C1E]">Company Details</span>
        </div>

        <div>
          <h1 className="font-headline font-bold text-[24px] text-[#191C1E]">
            Company Details
          </h1>
          <p className="text-sm text-[#434655]">
            Set your organization&apos;s logo, name, address, and contact. The company logo appears alongside the Anuman App logo in the header.
          </p>
        </div>

        {statusMsg && (
          <div className="p-3 rounded-[6px] bg-[#E0F2FE] border border-[#BAE6FD] text-xs font-bold text-[#0C4A6E] flex items-center justify-between">
            <span>{statusMsg}</span>
            <button type="button" onClick={() => setStatusMsg("")} className="underline ml-4">
              Dismiss
            </button>
          </div>
        )}

        <form
          onSubmit={handleSave}
          className="bg-[#FFFFFF] border border-[#C4C5D7] rounded-[8px] p-6 space-y-5"
        >
          {/* Logo Upload & Preview */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#191C1E]">
              Company Logo
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-20 h-20 rounded-[8px] border border-[#C4C5D7] bg-[#F7F9FB] flex items-center justify-center overflow-hidden p-1.5">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt="Company Logo"
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <Building2 className="w-7 h-7 text-[#747686]" />
                )}
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] border border-[#C4C5D7] bg-white hover:bg-[#F7F9FB] text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Logo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl(undefined)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-[6px] border border-[#BA1A1A] text-[#BA1A1A] hover:bg-[#FFDAD6] text-xs font-bold"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#191C1E] mb-1">
              Company Name
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Shakti Infra Pvt. Ltd."
              className="w-full px-3 py-2.5 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#191C1E] mb-1">
              Company Address
            </label>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Registered office / site address"
              className="w-full px-3 py-2.5 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#191C1E] mb-1">
              Company Contact
            </label>
            <input
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Phone number or official email"
              className="w-full px-3 py-2.5 rounded-[6px] border border-[#C4C5D7] text-sm"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving || (currentUser?.role !== "admin" && Boolean(currentUser))}
              className="px-5 py-2.5 rounded-[6px] bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Company Details"}
            </button>
          </div>
        </form>
      </div>
    </WebShell>
  );
}
