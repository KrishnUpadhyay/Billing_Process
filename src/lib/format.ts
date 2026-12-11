import type { StockUnit } from '@/types/database';

const IST_TIMEZONE = 'Asia/Kolkata';

/** Round monetary values to 2 decimal places using integer-scaled math to avoid float drift. */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Round stock quantities to 3 decimal places (supports 0.250 kg, 1.750 kg, etc.). */
export function roundQty(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function calcLineTotal(quantity: number, unitPrice: number, discountAmount = 0): number {
  const gross = roundMoney(quantity * unitPrice);
  return Math.max(0, roundMoney(gross - discountAmount));
}

/**
 * Convert entered billing/purchase quantity into the product's base stock unit.
 * Prevents double-deduction when both Box and Kg are displayed on the invoice.
 */
export function convertToBaseUnit(
  quantity: number,
  selectedUnit: StockUnit,
  productBaseUnit: StockUnit,
  kgPerBox: number
): number {
  if (selectedUnit === productBaseUnit) return roundQty(quantity);

  if (productBaseUnit === 'kg') {
    if (selectedUnit === 'gram') return roundQty(quantity / 1000);
    if (selectedUnit === 'box') return roundQty(quantity * kgPerBox);
  }

  if (productBaseUnit === 'box') {
    if (selectedUnit === 'kg' && kgPerBox > 0) return roundQty(quantity / kgPerBox);
    if (selectedUnit === 'gram' && kgPerBox > 0) return roundQty(quantity / (kgPerBox * 1000));
  }

  if (productBaseUnit === 'gram') {
    if (selectedUnit === 'kg') return roundQty(quantity * 1000);
    if (selectedUnit === 'box') return roundQty(quantity * kgPerBox * 1000);
  }

  return roundQty(quantity);
}

/**
 * Compute Box & Kg display columns for the traditional Gujarati bill table:
 * | ક્રમ | આઈટમ | બોક્સ | કિલો | ભાવ | રકમ |
 * Note: This is purely for display; stock deduction uses `base_qty_deducted` once.
 */
export function calcBoxAndKg(
  quantity: number,
  unit: StockUnit,
  kgPerBox: number
): { boxCount: number; kgWeight: number } {
  if (unit === 'box') {
    return {
      boxCount: roundQty(quantity),
      kgWeight: roundQty(quantity * kgPerBox)
    };
  }
  if (unit === 'kg') {
    return {
      boxCount: kgPerBox > 0 ? roundQty(quantity / kgPerBox) : 0,
      kgWeight: roundQty(quantity)
    };
  }
  if (unit === 'gram') {
    const kg = roundQty(quantity / 1000);
    return {
      boxCount: kgPerBox > 0 ? roundQty(kg / kgPerBox) : 0,
      kgWeight: kg
    };
  }
  return { boxCount: 0, kgWeight: 0 };
}

/** Format Indian Rupee with Indian numbering system (e.g., ₹1,25,450.00). */
export function formatINR(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0
  }).format(safe);
}

/** Format numbers in Indian grouping (1,00,000). */
export function formatIndianNumber(value: number, maxDecimals = 3): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: maxDecimals
  }).format(safe);
}

/** Format UTC timestamp to IST DD/MM/YYYY. */
export function formatDateIST(isoString: string | Date): string {
  const date = typeof isoString === 'string' ? new Date(isoString) : isoString;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).formatToParts(date);
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${d}/${m}/${y}`;
}

/** Format UTC timestamp to IST HH:MM AM/PM. */
export function formatTimeIST(isoString: string | Date): string {
  const date = typeof isoString === 'string' ? new Date(isoString) : isoString;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(date);
}

/** Format UTC timestamp to IST DD/MM/YYYY HH:MM AM/PM. */
export function formatDateTimeIST(isoString: string | Date): string {
  return `${formatDateIST(isoString)} ${formatTimeIST(isoString)}`;
}

/** Get YYYY-MM-DD in IST for grouping daily sales and filtering. */
export function getISTDateKey(isoString: string | Date = new Date()): string {
  const date = typeof isoString === 'string' ? new Date(isoString) : isoString;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

/** Compute Indian Financial Year (April to March) e.g. '2026-27'. */
export function getIndianFinancialYear(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: 'numeric'
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getMonth() + 1);
  const startYear = month >= 4 ? year : year - 1;
  const endYearShort = String(startYear + 1).slice(-2);
  return `${startYear}-${endYearShort}`;
}
