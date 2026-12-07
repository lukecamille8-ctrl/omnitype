/**
 * Septante v1 — Finance, Date/Time & Travel Utilities (Section 13)
 */

export function calculateLoan({ principal, annualRatePercent, months }) {
  const r = annualRatePercent / 100 / 12;
  if (months <= 0) throw new Error('Months must be > 0');
  const monthlyPayment = r === 0
    ? principal / months
    : (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  const totalPaid = monthlyPayment * months;
  return {
    monthlyPayment: Number(monthlyPayment.toFixed(2)),
    totalPaid: Number(totalPaid.toFixed(2)),
    totalInterest: Number((totalPaid - principal).toFixed(2)),
    assumptions: `Fixed ${annualRatePercent}% APR over ${months} months (estimate only, not financial advice).`,
  };
}

export function splitBill({ total, tipPercent = 15, people = 2 }) {
  if (people <= 0) throw new Error('People must be > 0');
  const tip = total * (tipPercent / 100);
  const grandTotal = total + tip;
  return {
    tip: Number(tip.toFixed(2)),
    grandTotal: Number(grandTotal.toFixed(2)),
    perPerson: Number((grandTotal / people).toFixed(2)),
  };
}

export function calculateMargin({ cost, price }) {
  if (price <= 0) throw new Error('Price must be > 0');
  const profit = price - cost;
  return {
    profit: Number(profit.toFixed(2)),
    marginPercent: Number(((profit / price) * 100).toFixed(2)),
    markupPercent: cost > 0 ? Number(((profit / cost) * 100).toFixed(2)) : null,
  };
}

export function dateDifferenceDays(dateA, dateB) {
  const a = Date.parse(dateA);
  const b = Date.parse(dateB);
  if (Number.isNaN(a) || Number.isNaN(b)) throw new Error('Invalid date format (use YYYY-MM-DD)');
  const days = Math.round((b - a) / (24 * 3600 * 1000));
  return { from: dateA, to: dateB, days, absDays: Math.abs(days) };
}

export function convertTimezoneOffset(isoTime, fromOffsetHours, toOffsetHours) {
  const ms = Date.parse(isoTime);
  if (Number.isNaN(ms)) throw new Error('Invalid timestamp');
  const shifted = new Date(ms + (toOffsetHours - fromOffsetHours) * 3600 * 1000);
  return { convertedIso: shifted.toISOString(), fromOffsetHours, toOffsetHours };
}
