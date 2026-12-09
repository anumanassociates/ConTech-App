import { CurrencyCode, TaxConfig } from "../types";

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  locale: string;
  label: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  INR: { code: "INR", symbol: "₹", locale: "en-IN", label: "Indian Rupee (₹)" },
  AED: { code: "AED", symbol: "AED ", locale: "en-AE", label: "UAE Dirham (AED)" },
  SAR: { code: "SAR", symbol: "SAR ", locale: "en-SA", label: "Saudi Riyal (SAR)" },
  QAR: { code: "QAR", symbol: "QAR ", locale: "en-QA", label: "Qatari Riyal (QAR)" },
  USD: { code: "USD", symbol: "$", locale: "en-US", label: "US Dollar ($)" },
  EUR: { code: "EUR", symbol: "€", locale: "en-IE", label: "Euro (€)" },
  GBP: { code: "GBP", symbol: "£", locale: "en-GB", label: "British Pound (£)" },
  BDT: { code: "BDT", symbol: "৳", locale: "en-BD", label: "Bangladeshi Taka (৳)" },
};

export function getCurrencyMeta(currency?: CurrencyCode): CurrencyMeta {
  return CURRENCIES[currency ?? "INR"] ?? CURRENCIES.INR;
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode = "INR",
  compact = false
): string {
  const meta = getCurrencyMeta(currency);
  const safe = Number.isFinite(amount) ? amount : 0;

  if (compact) {
    if (currency === "INR") {
      if (Math.abs(safe) >= 10_000_000) return `${meta.symbol}${(safe / 10_000_000).toFixed(2)} Cr`;
      if (Math.abs(safe) >= 100_000) return `${meta.symbol}${(safe / 100_000).toFixed(2)} L`;
    } else {
      if (Math.abs(safe) >= 1_000_000) return `${meta.symbol}${(safe / 1_000_000).toFixed(2)}M`;
      if (Math.abs(safe) >= 1_000) return `${meta.symbol}${(safe / 1_000).toFixed(1)}K`;
    }
  }

  return `${meta.symbol}${Math.round(safe).toLocaleString(meta.locale)}`;
}

export interface TaxCalculationResult {
  taxableBase: number;
  taxAmount: number;
  tdsAmount: number;
  components: Array<{ label: string; amount: number }>;
  netPayableWithTax: number;
}

export function computeTaxAndPayableBreakdown(params: {
  grossAmount: number;
  materialOnSiteAmount?: number;
  deductionsAmount?: number;
  taxConfig?: TaxConfig;
}): TaxCalculationResult {
  const {
    grossAmount,
    materialOnSiteAmount = 0,
    deductionsAmount = 0,
    taxConfig = { taxType: "GST", ratePct: 18, splitMode: "cgst_sgst", tdsPct: 2 },
  } = params;

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const taxableBase = Math.max(0, round2(grossAmount + materialOnSiteAmount - deductionsAmount));
  const components: Array<{ label: string; amount: number }> = [];
  let taxAmount = 0;
  let tdsAmount = 0;

  if (taxConfig.taxType === "GST") {
    const rate = Math.max(0, taxConfig.ratePct || 0);
    if (taxConfig.splitMode === "igst") {
      taxAmount = round2((taxableBase * rate) / 100);
      components.push({ label: `IGST (${rate}%)`, amount: taxAmount });
    } else {
      const halfRate = rate / 2;
      const cgst = round2((taxableBase * halfRate) / 100);
      const sgst = round2((taxableBase * halfRate) / 100);
      taxAmount = round2(cgst + sgst);
      components.push({ label: `CGST (${halfRate}%)`, amount: cgst });
      components.push({ label: `SGST (${halfRate}%)`, amount: sgst });
    }
    if ((taxConfig.tdsPct ?? 0) > 0) {
      tdsAmount = round2((taxableBase * (taxConfig.tdsPct ?? 0)) / 100);
      components.push({ label: `TDS Deduction (${taxConfig.tdsPct}%)`, amount: -tdsAmount });
    }
  } else if (taxConfig.taxType === "VAT") {
    const rate = Math.max(0, taxConfig.ratePct || 0);
    if (taxConfig.splitMode === "reverse_charge") {
      taxAmount = 0;
      components.push({ label: `VAT ${rate}% (Reverse Charge — 0 added)`, amount: 0 });
    } else {
      taxAmount = round2((taxableBase * rate) / 100);
      components.push({ label: `VAT (${rate}%)`, amount: taxAmount });
    }
    if ((taxConfig.tdsPct ?? 0) > 0) {
      tdsAmount = round2((taxableBase * (taxConfig.tdsPct ?? 0)) / 100);
      components.push({ label: `Withholding Tax (${taxConfig.tdsPct}%)`, amount: -tdsAmount });
    }
  } else if (taxConfig.taxType === "US_SALES_TAX") {
    const rate = Math.max(0, taxConfig.ratePct || 0);
    const exemptPct = Math.min(100, Math.max(0, taxConfig.laborTaxExemptPct ?? 45));
    const taxableMaterials = round2((taxableBase * (100 - exemptPct)) / 100);
    taxAmount = round2((taxableMaterials * rate) / 100);
    components.push({
      label: `Sales/Use Tax (${rate}% on ${100 - exemptPct}% materials)`,
      amount: taxAmount,
    });
  }

  const netPayableWithTax = round2(Math.max(0, taxableBase + taxAmount - tdsAmount));

  return {
    taxableBase,
    taxAmount,
    tdsAmount,
    components,
    netPayableWithTax,
  };
}
