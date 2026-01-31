import { guardPageAndLoadProfile, attachLogout, showAdminNavIfNeeded } from "./auth.js";
import { APP } from "./config.js";
import { listPartners, getOwnershipCurrent, listRevenue, getLatestRevenue } from "./api.js";
import { setLoading, toast, setText, escapeHtml } from "./utils.js";
import { computeShare } from "./calculations.js";
import { buildStackedBar, updateStackedBar } from "./charts.js";

let stacked = null;

function money(n){
  const x = Number(n ?? 0);
  return APP.currencySymbol + x.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderOwnershipTable(partners, ownershipRows, latestRevenue){
  const tbody = document.getElementById("ownershipTbody");
  if (!tbody) return;

  const partnerMap = new Map(partners.map(p => [p.id, p]));
  const distributable = Number(latestRevenue?.distributable_amount ?? 0);

  const rows = ownershipRows.map(o => {
    const p = partnerMap.get(o.partner_id);
    const name = p ? p.full_name : `Partner ${String(o.partner_id).slice(0,6)}…`;
    const total = Number(o.total_contributed ?? 0);
    const pct = Number(o.ownership_percentage ?? 0);
    const expected = computeShare(distributable, pct);
    return { name, total, pct, expected };
  });

  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${escapeHtml(r.name)}</td>
      <td class="right">${escapeHtml(money(r.total))}</td>
      <td class="right">${escapeHtml(r.pct.toFixed(2) + "%")}</td>
      <td class="right">${escapeHtml(money(r.expected))}</td>
    </tr>
  `).join("") || `<tr><td colspan="4" class="muted">No data.</td></tr>`;
}

function buildRevenueChart(revenueRows){
  const byMonth = new Map();
  for (const r of revenueRows){
    const k = String(r.revenue_month_key);
    const logi = Number(r.logistics_amount ?? 0);
    const dist = Number(r.distributable_amount ?? 0);
    const prev = byMonth.get(k) || { logistics: 0, distributable: 0 };
    byMonth.set(k, { logistics: prev.logistics + logi, distributable: prev.distributable + dist });
  }
  const labels = Array.from(byMonth.keys()).sort((a,b)=>a.localeCompare(b));
  const logistics = labels.map(k => byMonth.get(k).logistics);
  const distributable = labels.map(k => byMonth.get(k).distributable);

  const ctx = document.getElementById("revenueStacked");
  if (ctx && !stacked) stacked = buildStackedBar(ctx, labels, logistics, distributable);
  else if (stacked) updateStackedBar(stacked, labels, logistics, distributable);
}

function populateRevenueSelect(revenueRows){
  const sel = document.getElementById("revenueSelect");
  if (!sel) return;

  const sorted = [...revenueRows].sort((a,b) => {
    const mk = String(b.revenue_month_key).localeCompare(String(a.revenue_month_key));
    if (mk !== 0) return mk;
    return String(b.revenue_date).localeCompare(String(a.revenue_date));
  });

  sel.innerHTML = sorted.map(r => {
    const label = `${r.revenue_month_key} • ${money(r.revenue_amount)} • ${r.tenant_name ? r.tenant_name : "Revenue"}`;
    return `<option value="${escapeHtml(r.id)}">${escapeHtml(label)}</option>`;
  }).join("") || `<option value="">No revenue records</option>`;
}

function updateCalculator(meOwnershipPct, revenueRows){
  const sel = document.getElementById("revenueSelect");
  const chosenId = sel?.value;
  const chosen = revenueRows.find(r => r.id === chosenId) || revenueRows[0] || null;

  const distributable = Number(chosen?.distributable_amount ?? 0);
  const share = computeShare(distributable, meOwnershipPct);

  setText(document.getElementById("calcDistributable"), money(distributable));
  setText(document.getElementById("calcOwnership"), `${meOwnershipPct.toFixed(2)}%`);
  setText(document.getElementById("calcShare"), money(share));
}

(async function init(){
  const ctx = await guardPageAndLoadProfile();
  if (!ctx) return;
  const { me } = ctx;

  setText(document.getElementById("userLabel"), `${me.full_name} • ${me.role}`);
  showAdminNavIfNeeded(me);
  attachLogout("logoutBtn");

  setLoading(true);
  try {
    const [partners, ownershipRows, revenueRows, latestRevenue] = await Promise.all([
      listPartners(),
      getOwnershipCurrent(),
      listRevenue(),
      getLatestRevenue()
    ]);

    const myOwnership = ownershipRows.find(o => o.partner_id === me.id);
    const myPct = Number(myOwnership?.ownership_percentage ?? 0);

    renderOwnershipTable(partners, ownershipRows, latestRevenue);
    buildRevenueChart(revenueRows);

    populateRevenueSelect(revenueRows);
    updateCalculator(myPct, revenueRows);

    document.getElementById("revenueSelect")?.addEventListener("change", () => updateCalculator(myPct, revenueRows));
  } catch (err) {
    toast("Ownership page error", err?.message ?? "Failed to load ownership data.", "error", 6500);
  } finally {
    setLoading(false);
  }
})();
