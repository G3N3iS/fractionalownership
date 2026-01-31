import { guardPageAndLoadProfile, attachLogout, showAdminNavIfNeeded } from "./auth.js";
import { insertMyContribution, listMyContributions } from "./api.js";
import { APP } from "./config.js";
import { deriveMonth, sumAmounts } from "./calculations.js";
import {
  $, setLoading, toast, setText, escapeHtml,
  parseMoneyInput, downloadCsv, asMonthKeyFromInputMonth, debounce
} from "./utils.js";

let allRows = [];
let filteredRows = [];

function formatMoneyNumber(amount){
  const n = Number(amount ?? 0);
  return APP.currencySymbol + n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderTable(rows){
  const tbody = document.getElementById("contribTbody");
  if (!tbody) return;

  if (!rows || rows.length === 0){
    tbody.innerHTML = `<tr><td colspan="6" class="muted">No contributions yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${escapeHtml(r.contribution_date)}</td>
      <td>${escapeHtml(r.month_key)}</td>
      <td class="right">${escapeHtml(formatMoneyNumber(r.amount))}</td>
      <td>${escapeHtml(r.payment_method || "—")}</td>
      <td>${escapeHtml(r.reference_number || "—")}</td>
      <td>${escapeHtml(r.notes || "")}</td>
    </tr>
  `).join("");
}

function applyFilters(){
  const ref = ($("#refSearch").value || "").trim().toLowerCase();
  const monthKey = asMonthKeyFromInputMonth($("#monthFilter").value || "");

  filteredRows = allRows.filter(r => {
    const refOk = !ref || String(r.reference_number || "").toLowerCase().includes(ref);
    const monthOk = !monthKey || String(r.month_key) === monthKey;
    return refOk && monthOk;
  });

  renderTable(filteredRows);

  setText(document.getElementById("rowCount"), String(filteredRows.length));
  const total = sumAmounts(filteredRows, "amount");
  setText(document.getElementById("filteredTotal"), formatMoneyNumber(total));
}

async function load(){
  setLoading(true);
  try {
    allRows = await listMyContributions();
    applyFilters();
  } catch (err) {
    toast("Load failed", err?.message ?? "Could not load contributions.", "error", 6000);
  } finally {
    setLoading(false);
  }
}

function setFormError(msg){
  const el = document.getElementById("formError");
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ""; return; }
  el.hidden = false;
  el.textContent = msg;
}

(async function init(){
  const ctx = await guardPageAndLoadProfile();
  if (!ctx) return;

  const { me } = ctx;
  setText(document.getElementById("userLabel"), `${me.full_name} • ${me.role}`);
  showAdminNavIfNeeded(me);
  attachLogout("logoutBtn");

  const dateEl = $("#date");
  if (dateEl && !dateEl.value){
    const now = new Date();
    dateEl.value = now.toISOString().slice(0,10);
  }

  $("#refSearch")?.addEventListener("input", debounce(applyFilters, 180));
  $("#monthFilter")?.addEventListener("change", applyFilters);
  $("#clearFiltersBtn")?.addEventListener("click", () => {
    $("#refSearch").value = "";
    $("#monthFilter").value = "";
    applyFilters();
  });

  $("#exportBtn")?.addEventListener("click", () => {
    const rows = filteredRows.map(r => ({
      contribution_date: r.contribution_date,
      month_key: r.month_key,
      month_label: r.month_label,
      amount: r.amount,
      payment_method: r.payment_method,
      reference_number: r.reference_number,
      notes: r.notes,
    }));
    downloadCsv(`my_contributions_${new Date().toISOString().slice(0,10)}.csv`, rows);
    toast("Export ready", "CSV download started.", "ok");
  });

  $("#resetBtn")?.addEventListener("click", () => {
    $("#amount").value = "";
    $("#paymentMethod").value = "";
    $("#referenceNumber").value = "";
    $("#notes").value = "";
    setFormError("");
    $("#amount").focus();
  });

  $("#contribForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setFormError("");

    const amount = parseMoneyInput($("#amount").value);
    const date = $("#date").value;

    if (!amount) return setFormError("Enter a valid amount greater than 0.");
    if (!date) return setFormError("Select a valid date.");

    let month;
    try { month = deriveMonth(date); }
    catch { return setFormError("Invalid date."); }

    const payload = {
      amount,
      contribution_date: date,
      month_key: month.month_key,
      month_label: month.month_label,
      payment_method: ($("#paymentMethod").value || "").trim() || null,
      reference_number: ($("#referenceNumber").value || "").trim() || null,
      notes: ($("#notes").value || "").trim() || null
    };

    setLoading(true);
    try {
      await insertMyContribution(payload);
      toast("Saved", "Contribution recorded successfully.", "ok");
      $("#amount").value = "";
      $("#referenceNumber").value = "";
      $("#notes").value = "";
      await load();
    } catch (err) {
      const msg = err?.message ?? "Could not save contribution.";
      setFormError(msg);
      toast("Save failed", msg, "error", 6500);
    } finally {
      setLoading(false);
    }
  });

  await load();
})();
