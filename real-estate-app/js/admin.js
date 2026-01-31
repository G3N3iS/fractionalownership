import { guardPageAndLoadProfile, attachLogout, showAdminNavIfNeeded } from "./auth.js";
import { APP } from "./config.js";
import {
  listPartners, upsertPartnerProfile,
  listAssets, listRevenue, listRevenueByMonth, insertRevenue,
  getOwnershipCurrent, listDistributionsForRevenueIds, insertDistributionsBulk
} from "./api.js";
import { deriveMonth, sumAmounts, computeShare } from "./calculations.js";
import { setLoading, toast, setText, escapeHtml, $, isUuid } from "./utils.js";

function money(n){
  const x = Number(n ?? 0);
  return APP.currencySymbol + x.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function setErr(id, msg){
  const el = document.getElementById(id);
  if (!el) return;
  if (!msg){ el.hidden = true; el.textContent = ""; return; }
  el.hidden = false;
  el.textContent = msg;
}

function renderPartners(rows){
  const tbody = document.getElementById("partnersTbody");
  if (!tbody) return;
  if (!rows || rows.length === 0){
    tbody.innerHTML = `<tr><td colspan="5" class="muted">No partners found.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(p => `
    <tr>
      <td>${escapeHtml(p.full_name)}</td>
      <td>${escapeHtml(p.email)}</td>
      <td>${escapeHtml(p.role)}</td>
      <td>${escapeHtml(String(p.is_active))}</td>
      <td>${escapeHtml(p.id)}</td>
    </tr>
  `).join("");
}

function renderRevenue(rows){
  const tbody = document.getElementById("revenueTbody");
  if (!tbody) return;
  if (!rows || rows.length === 0){
    tbody.innerHTML = `<tr><td colspan="5" class="muted">No revenue yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.slice().sort((a,b)=>{
    const mk = String(b.revenue_month_key).localeCompare(String(a.revenue_month_key));
    if (mk !== 0) return mk;
    return String(b.revenue_date).localeCompare(String(a.revenue_date));
  }).map(r => `
    <tr>
      <td>${escapeHtml(r.revenue_month_key)}</td>
      <td>${escapeHtml(r.revenue_date)}</td>
      <td class="right">${escapeHtml(money(r.revenue_amount))}</td>
      <td class="right">${escapeHtml(money(r.logistics_amount))}</td>
      <td class="right">${escapeHtml(money(r.distributable_amount))}</td>
    </tr>
  `).join("");
}

function populateAssetsSelect(assets){
  const sel = document.getElementById("rAsset");
  if (!sel) return;
  const opts = [`<option value="">(No asset / General)</option>`]
    .concat((assets ?? []).map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.asset_name)} • ${escapeHtml(a.asset_type)}</option>`));
  sel.innerHTML = opts.join("");
}

async function refreshPartners(){
  const rows = await listPartners();
  renderPartners(rows);
  return rows;
}

async function refreshRevenue(){
  const rows = await listRevenue();
  renderRevenue(rows);
  return rows;
}

async function handlePartnerUpsert(){
  setErr("partnerFormError", "");
  const id = ($("#pUid").value || "").trim();
  const email = ($("#pEmail").value || "").trim();
  const full_name = ($("#pName").value || "").trim();
  const role = ($("#pRole").value || "partner").trim();
  const is_active = ($("#pActive").value || "true") === "true";

  if (!isUuid(id)) return setErr("partnerFormError", "Auth UID must be a valid uuid.");
  if (!email) return setErr("partnerFormError", "Email is required.");
  if (!full_name) return setErr("partnerFormError", "Full name is required.");
  if (!["partner","admin"].includes(role)) return setErr("partnerFormError", "Role must be partner or admin.");

  setLoading(true);
  try {
    await upsertPartnerProfile({ id, email, full_name, role, is_active });
    toast("Partner saved", "Profile created/updated successfully.", "ok");
    await refreshPartners();
  } catch (err) {
    setErr("partnerFormError", err?.message ?? "Failed to save partner.");
    toast("Save failed", err?.message ?? "Failed to save partner.", "error", 6500);
  } finally {
    setLoading(false);
  }
}

async function handleRevenueInsert(){
  setErr("revenueFormError", "");
  const asset_id = ($("#rAsset").value || "").trim() || null;
  const revenue_amount = Number($("#rAmount").value || 0);
  const revenue_date = ($("#rDate").value || "").trim();
  const logistics_percentage = Number($("#rLogPct").value || 20);
  const tenant_name = ($("#rTenant").value || "").trim() || null;
  const notes = ($("#rNotes").value || "").trim() || null;

  if (!Number.isFinite(revenue_amount) || revenue_amount <= 0) return setErr("revenueFormError", "Revenue amount must be > 0.");
  if (!revenue_date) return setErr("revenueFormError", "Revenue date is required.");
  if (!Number.isFinite(logistics_percentage) || logistics_percentage < 0 || logistics_percentage > 100) {
    return setErr("revenueFormError", "Logistics % must be between 0 and 100.");
  }

  let mk;
  try { mk = deriveMonth(revenue_date).month_key; }
  catch { return setErr("revenueFormError", "Invalid revenue date."); }

  setLoading(true);
  try {
    await insertRevenue({
      asset_id,
      revenue_amount,
      revenue_date,
      revenue_month_key: mk,
      logistics_percentage,
      tenant_name,
      notes
    });
    toast("Revenue saved", "Revenue record created.", "ok");
    $("#rAmount").value = "";
    $("#rTenant").value = "";
    $("#rNotes").value = "";
    await refreshRevenue();
  } catch (err) {
    setErr("revenueFormError", err?.message ?? "Failed to save revenue.");
    toast("Save failed", err?.message ?? "Failed to save revenue.", "error", 6500);
  } finally {
    setLoading(false);
  }
}

function renderDistPreview(partners, ownershipRows, monthTotals){
  const tbody = document.getElementById("distPreviewTbody");
  if (!tbody) return;

  const partnerMap = new Map(partners.map(p => [p.id, p.full_name]));
  const distTotal = monthTotals.distributable;

  const lines = ownershipRows.map(o => {
    const name = partnerMap.get(o.partner_id) || `Partner ${String(o.partner_id).slice(0,6)}…`;
    const pct = Number(o.ownership_percentage ?? 0);
    const share = computeShare(distTotal, pct);
    return { name, pct, share };
  });

  tbody.innerHTML = lines.map(l => `
    <tr>
      <td>${escapeHtml(l.name)}</td>
      <td class="right">${escapeHtml(l.pct.toFixed(2) + "%")}</td>
      <td class="right">${escapeHtml(money(l.share))}</td>
    </tr>
  `).join("") || `<tr><td colspan="3" class="muted">No ownership data.</td></tr>`;
}

async function previewDistributions(){
  setErr("distError", "");
  const monthKey = ($("#distMonth").value || "").trim();
  if (!monthKey) return setErr("distError", "Choose a month (YYYY-MM).");

  setLoading(true);
  try {
    const [partners, ownershipRows, revRows] = await Promise.all([
      listPartners(),
      getOwnershipCurrent(),
      listRevenueByMonth(monthKey)
    ]);

    const totals = {
      logistics: sumAmounts(revRows, "logistics_amount"),
      distributable: sumAmounts(revRows, "distributable_amount")
    };

    setText(document.getElementById("distRevCount"), String(revRows.length));
    setText(document.getElementById("distDistributable"), money(totals.distributable));
    setText(document.getElementById("distLogistics"), money(totals.logistics));

    renderDistPreview(partners, ownershipRows, totals);

    return { partners, ownershipRows, revRows, totals };
  } catch (err) {
    setErr("distError", err?.message ?? "Failed to preview.");
    toast("Preview failed", err?.message ?? "Failed to preview.", "error", 6500);
    return null;
  } finally {
    setLoading(false);
  }
}

async function generateDistributions(){
  setErr("distError", "");
  const monthKey = ($("#distMonth").value || "").trim();
  const distDate = ($("#distDate").value || "").trim();
  const status = ($("#distStatus").value || "Pending").trim();

  if (!monthKey) return setErr("distError", "Choose a month (YYYY-MM).");
  if (!distDate) return setErr("distError", "Choose a distribution date.");
  if (!["Pending","Paid"].includes(status)) return setErr("distError", "Invalid status.");

  setLoading(true);
  try {
    const [partners, ownershipRows, revRows] = await Promise.all([
      listPartners(),
      getOwnershipCurrent(),
      listRevenueByMonth(monthKey)
    ]);

    if (revRows.length === 0) {
      setErr("distError", "No revenue records found for that month.");
      return;
    }

    // Prevent duplicates: if any distributions already exist for those revenue ids, we refuse.
    const revenueIds = revRows.map(r => r.id);
    const existing = await listDistributionsForRevenueIds(revenueIds);
    if (existing.length > 0){
      setErr("distError", "Distributions already exist for at least one revenue record in this month. Delete them first (if you really mean it).");
      return;
    }

    // Build distribution rows: for each revenue record, create one row per partner.
    const rowsToInsert = [];
    for (const rev of revRows){
      const distributable = Number(rev.distributable_amount ?? 0);
      for (const o of ownershipRows){
        const pct = Number(o.ownership_percentage ?? 0);
        const amt = computeShare(distributable, pct);
        // only insert if there's something to distribute
        rowsToInsert.push({
          revenue_id: rev.id,
          partner_id: o.partner_id,
          amount: Math.round(amt * 100) / 100,
          ownership_percentage: Math.round(pct * 100) / 100,
          distribution_date: distDate,
          status
        });
      }
    }

    await insertDistributionsBulk(rowsToInsert);
    toast("Distributions generated", `Created ${rowsToInsert.length} distribution rows.`, "ok", 6000);

    // refresh preview
    await previewDistributions();
  } catch (err) {
    setErr("distError", err?.message ?? "Failed to generate distributions.");
    toast("Generate failed", err?.message ?? "Failed to generate distributions.", "error", 6500);
  } finally {
    setLoading(false);
  }
}

(async function init(){
  const ctx = await guardPageAndLoadProfile();
  if (!ctx) return;
  const { me } = ctx;

  // Admin guard
  if (me.role !== "admin"){
    toast("Not allowed", "Admin access only.", "error", 5500);
    window.location.href = "./dashboard.html";
    return;
  }

  setText(document.getElementById("userLabel"), `${me.full_name} • ${me.role}`);
  showAdminNavIfNeeded(me);
  attachLogout("logoutBtn");

  // default dates
  const today = new Date().toISOString().slice(0,10);
  $("#rDate").value = today;
  $("#distDate").value = today;

  setLoading(true);
  try {
    const [assets, partners, revenue] = await Promise.all([listAssets(), listPartners(), listRevenue()]);
    populateAssetsSelect(assets);
    renderPartners(partners);
    renderRevenue(revenue);
  } catch (err) {
    toast("Admin load failed", err?.message ?? "Failed to load admin data.", "error", 6500);
  } finally {
    setLoading(false);
  }

  document.getElementById("partnerForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    handlePartnerUpsert();
  });
  document.getElementById("refreshPartnersBtn")?.addEventListener("click", refreshPartners);

  document.getElementById("revenueForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    handleRevenueInsert();
  });
  document.getElementById("refreshRevenueBtn")?.addEventListener("click", refreshRevenue);

  document.getElementById("previewDistBtn")?.addEventListener("click", previewDistributions);
  document.getElementById("generateDistBtn")?.addEventListener("click", generateDistributions);
})();
