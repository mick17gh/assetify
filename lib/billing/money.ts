export function toMoney(value: unknown): number {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100) / 100;
}

export function moneyString(value: unknown): string {
  return toMoney(value).toFixed(2);
}

export function applyAnnualAmount(monthly: number, discountPercent: number): number {
  return toMoney(monthly * 12 * (1 - discountPercent / 100));
}

export function formatMoney(amount: number | null | undefined, currency = "GHS"): string {
  if (amount == null || !Number.isFinite(amount)) return "Custom";
  const formatted = toMoney(amount).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (currency === "GHS") return `GH₵${formatted}`;
  return `${currency} ${formatted}`;
}
