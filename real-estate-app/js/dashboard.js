import { guardPageAndLoadProfile, attachLogout, showAdminNavIfNeeded, updatePassword } from "./auth.js";
import { APP, supabase } from "./config.js";
import { listMyContributions, getOwnershipCurrent, listMyDistributions, listPartners } from "./api.js";
import { formatMoney, formatDate, setLoading, toast, setText, escapeHtml } from "./utils.js";
import { groupByMonth, sumAmounts } from "./calculations.js";
import { buildPie, updatePie, buildLine, updateLine } from "./charts.js";

let pieChart = null;
let lineChart = null;
let rtChannel = null;

function setRtStatus(text){
  const el = document.getElementById("rtStatus");
  if (el) el.textContent = text;
}

async function loadDashboard(me){
  setLoading(true);
  try {
    const [myContribs, ownershipRows, myDists, partners] = await Promise.all([
      listMyContributions(),
      getOwnershipCurrent(),
      listMyDistributions(),
      listPartners()
    ]);

    const partnerMap = new Map(partners.map(p => [p.id, p.full_name]));

    // Stats
    const myTotal = sumAmounts(myContribs, "amount");
    const myLast = myContribs[0]?.contribution_date || null;

    const myOwnershipRow = ownershipRows.find(r => r.partner_id === me.id);
    const myOwnershipPct = Number(myOwnershipRow?.ownership_percentage ?? 0);

    const myReturnsPaid = sumAmounts(myDists.filter(d => String(d.status).toLowerCase() === "paid"), "amount");

    setText(document.getElementById("myTotalContributed"), formatMoney(myTotal, APP.currencySymbol));
    setText(document.getElementById("myOwnership"), `${myOwnershipPct.toFixed(2)}%`);
    setText(document.getElementById("myReturns"), formatMoney(myReturnsPaid, APP.currencySymbol));
    setText(document.getElementById("lastContributionDate"), myLast ? formatDate(myLast) : "—");

    // Pie chart (ownership distribution)
    const pieLabels = ownershipRows.map(r => partnerMap.get(r.partner_id) || `Partner ${String(r.partner_id).slice(0, 6)}…`);
    const pieData = ownershipRows.map(r => Number(r.ownership_percentage ?? 0));

    const pieCtx = document.getElementById("ownershipPie");
    if (pieCtx && !pieChart) pieChart = buildPie(pieCtx, pieLabels, pieData);
    else if (pieChart) updatePie(pieChart, pieLabels, pieData);

    // Line chart (my monthly contributions)
    const grouped = groupByMonth(myContribs, "month_key", "amount");
    const lineLabels = grouped.map(x => x.month_key);
    const lineData = grouped.map(x => Number(x.total ?? 0));

    const lineCtx = document.getElementById("myMonthlyLine");
    if (lineCtx && !lineChart) lineChart = buildLine(lineCtx, lineLabels, lineData, "My Contributions");
    else if (lineChart) updateLine(lineChart, lineLabels, lineData);

  } catch (err) {
    toast("Dashboard error", err?.message ?? "Failed to load dashboard.", "error", 6500);
  } finally {
    setLoading(false);
  }
}

function setupRealtime(me){
  setRtStatus("Realtime: connecting…");

  rtChannel = supabase
    .channel("rt-contributions")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "contributions" },
      () => {
        setRtStatus("Realtime: update received ✓");
        loadDashboard(me).catch(()=>{});
        window.setTimeout(() => setRtStatus("Realtime: live"), 2500);
      }
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") setRtStatus("Realtime: live");
      else setRtStatus(`Realtime: ${String(status).toLowerCase()}`);
    });

  window.addEventListener("beforeunload", () => {
    try { if (rtChannel) supabase.removeChannel(rtChannel); } catch {}
  });
}


function setupPasswordModal(){
  const bd = document.getElementById("pwModalBackdrop");
  const openBtn = document.getElementById("changePwBtn");
  const closeBtn = document.getElementById("pwCloseBtn");
  const cancelBtn = document.getElementById("pwCancelBtn");
  const form = document.getElementById("pwForm");
  const errEl = document.getElementById("pwError");

  function setErr(msg){
    if (!errEl) return;
    if (!msg){ errEl.hidden = true; errEl.textContent = ""; return; }
    errEl.hidden = false;
    errEl.textContent = msg;
  }

  function open(){
    if (!bd) return;
    setErr("");
    document.getElementById("pwNew").value = "";
    document.getElementById("pwConfirm").value = "";
    bd.classList.remove("hidden");
    bd.setAttribute("aria-hidden", "false");
    document.getElementById("pwNew")?.focus();
  }

  function close(){
    if (!bd) return;
    bd.classList.add("hidden");
    bd.setAttribute("aria-hidden", "true");
    setErr("");
  }

  openBtn?.addEventListener("click", open);
  closeBtn?.addEventListener("click", close);
  cancelBtn?.addEventListener("click", close);
  bd?.addEventListener("click", (e) => {
    if (e.target?.id === "pwModalBackdrop") close();
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setErr("");

    const a = document.getElementById("pwNew").value || "";
    const b = document.getElementById("pwConfirm").value || "";

    if (a.length < 8) return setErr("Password must be at least 8 characters.");
    if (a !== b) return setErr("Passwords do not match.");

    setLoading(true);
    try{
      await updatePassword(a);
      toast("Password updated", "Next login will use your new password.", "ok", 5000);
      close();
    }catch(err){
      const msg = err?.message ?? "Failed to update password.";
      setErr(msg);
      toast("Update failed", msg, "error", 6500);
    }finally{
      setLoading(false);
    }
  });
}


(async function init(){
  const ctx = await guardPageAndLoadProfile();
  if (!ctx) return;

  const { me } = ctx;
  setText(document.getElementById("userLabel"), `${me.full_name} • ${me.role}`);
  showAdminNavIfNeeded(me);

  attachLogout("logoutBtn");

  setupPasswordModal();

  document.getElementById("refreshBtn")?.addEventListener("click", () => loadDashboard(me));

  await loadDashboard(me);
  setupRealtime(me);
})();
