// utils.js
export function $(sel, root = document){ return root.querySelector(sel); }
export function $all(sel, root = document){ return Array.from(root.querySelectorAll(sel)); }

export function setText(el, text){ if (el) el.textContent = text ?? ""; }

export function escapeHtml(str){
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function show(el){ if (el) el.classList.remove("hidden"); }
export function hide(el){ if (el) el.classList.add("hidden"); }

export function setLoading(isLoading){
  const spinner = document.getElementById("spinner");
  if (!spinner) return;
  if (isLoading) spinner.classList.remove("hidden");
  else spinner.classList.add("hidden");
}

export function formatMoney(amount, currencySymbol = "₦"){
  const n = Number(amount ?? 0);
  return currencySymbol + n.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatDate(isoOrDate){
  if (!isoOrDate) return "—";
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  return d.toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "2-digit" });
}

export function toast(title, body = "", tone = "info", timeoutMs = 4200){
  const host = document.getElementById("toastHost");
  if (!host) return;

  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("data-tone", tone);

  el.innerHTML = `
    <div class="t-title">${escapeHtml(title)}</div>
    <div class="t-body">${escapeHtml(body)}</div>
  `;
  host.appendChild(el);

  window.setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(6px)";
    el.style.transition = "220ms ease";
    window.setTimeout(() => el.remove(), 240);
  }, timeoutMs);
}

export function parseMoneyInput(value){
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

export function downloadCsv(filename, rows){
  if (!rows || rows.length === 0) return;

  let csv = "";
  if (Array.isArray(rows[0])) {
    csv = rows.map(r => r.map(csvCell).join(",")).join("\n");
  } else {
    const headers = Object.keys(rows[0]);
    csv += headers.map(csvCell).join(",") + "\n";
    csv += rows.map(obj => headers.map(h => csvCell(obj[h])).join(",")).join("\n");
  }

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvCell(v){
  const s = String(v ?? "");
  const escaped = s.replaceAll('"', '""');
  if (/[",\n]/.test(escaped)) return `"${escaped}"`;
  return escaped;
}

export function asMonthKeyFromInputMonth(value){
  if (!value) return "";
  return value; // YYYY-MM
}

export function safeNumber(n, fallback = 0){
  const x = Number(n);
  return Number.isFinite(x) ? x : fallback;
}

export function debounce(fn, wait = 250){
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

export function isUuid(v){
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v ?? "").trim());
}
