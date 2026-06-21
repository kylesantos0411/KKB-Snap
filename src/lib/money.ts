export function cents(value: number | undefined | null): number {
  if (!Number.isFinite(value ?? NaN)) {
    return 0;
  }

  return Math.round((value ?? 0) * 100);
}

export function normalizeCents(value: number | undefined | null): number {
  if (!Number.isFinite(value ?? NaN)) {
    return 0;
  }

  return Math.max(0, Math.round(value ?? 0));
}

export function parseCurrencyToCents(value: string): number {
  const normalized = value.replace(/[^\d.-]/g, "");
  const parsed = Number.parseFloat(normalized);

  return cents(Number.isFinite(parsed) ? parsed : 0);
}

export function formatPeso(valueCents: number): string {
  return new Intl.NumberFormat("en-PH", {
    currency: "PHP",
    minimumFractionDigits: 2,
    style: "currency",
  }).format(valueCents / 100);
}

export function centsToInput(valueCents: number): string {
  return (normalizeCents(valueCents) / 100).toFixed(2);
}
