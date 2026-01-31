// calculations.js
import { safeNumber } from "./utils.js";

export function deriveMonth(dateStr){
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date");
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const month_key = `${yyyy}-${mm}`;
  const month_label = d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  return { month_key, month_label };
}

export function sumAmounts(rows, field = "amount"){
  return rows.reduce((acc, r) => acc + safeNumber(r[field], 0), 0);
}

export function groupByMonth(rows, monthKeyField, amountField){
  const map = new Map();
  for (const r of rows){
    const k = String(r[monthKeyField] ?? "");
    const v = safeNumber(r[amountField], 0);
    map.set(k, (map.get(k) ?? 0) + v);
  }
  return Array.from(map.entries())
    .map(([month_key, total]) => ({ month_key, total }))
    .sort((a,b) => a.month_key.localeCompare(b.month_key));
}

export function pickLatestByMonth(rows, monthKeyField){
  if (!rows || rows.length === 0) return null;
  return [...rows].sort((a,b) => String(b[monthKeyField]).localeCompare(String(a[monthKeyField])))[0];
}

export function computeShare(distributableAmount, ownershipPct){
  const d = safeNumber(distributableAmount, 0);
  const p = safeNumber(ownershipPct, 0);
  return (d * p) / 100.0;
}
