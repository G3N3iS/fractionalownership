import { guardPageAndLoadProfile, attachLogout, showAdminNavIfNeeded } from "./auth.js";
import { listAssets, insertAsset, updateAsset, deleteAsset } from "./api.js";
import { APP } from "./config.js";
import { setLoading, toast, setText, escapeHtml, parseMoneyInput } from "./utils.js";

let isAdmin = false;
let currentAssetId = null;

function placeholderSvg(){
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="900" height="500">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="rgba(110,231,255,0.20)"/>
        <stop offset="1" stop-color="rgba(167,139,250,0.20)"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="rgba(255,255,255,0.05)"/>
    <rect x="0" y="0" width="100%" height="100%" fill="url(#g)"/>
    <text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle"
      fill="rgba(255,255,255,0.75)" font-family="Arial" font-size="42">No Image</text>
  </svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function money(n){
  const x = Number(n ?? 0);
  return APP.currencySymbol + x.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function setAssetFormError(msg){
  const el = document.getElementById("assetFormError");
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ""; return; }
  el.hidden = false;
  el.textContent = msg;
}

function openModal(mode){
  const bd = document.getElementById("modalBackdrop");
  if (!bd) return;

  const title = document.getElementById("modalTitle");
  const modeEl = document.getElementById("assetMode");
  if (modeEl) modeEl.value = mode;

  const delBtn = document.getElementById("deleteAssetBtn");
  if (delBtn){
    if (mode === "edit") delBtn.classList.remove("hidden");
    else delBtn.classList.add("hidden");
  }

  if (title) title.textContent = mode === "edit" ? "Edit Asset" : "Add Asset";

  bd.classList.remove("hidden");
  bd.setAttribute("aria-hidden", "false");
}

function closeModal(){
  const bd = document.getElementById("modalBackdrop");
  if (!bd) return;

  bd.classList.add("hidden");
  bd.setAttribute("aria-hidden", "true");

  document.getElementById("assetForm")?.reset();
  setAssetFormError("");

  currentAssetId = null;
  const idEl = document.getElementById("assetId");
  if (idEl) idEl.value = "";
  const modeEl = document.getElementById("assetMode");
  if (modeEl) modeEl.value = "create";
}

function fillForm(asset){
  document.getElementById("assetName").value = asset.asset_name ?? "";
  document.getElementById("assetType").value = asset.asset_type ?? "";
  document.getElementById("location").value = asset.location ?? "";
  document.getElementById("purchasePrice").value = Number(asset.purchase_price ?? 0);
  document.getElementById("purchaseDate").value = asset.purchase_date ?? "";
  document.getElementById("currentValue").value = asset.current_value ?? "";
  document.getElementById("status").value = asset.status ?? "Active";
  document.getElementById("imageUrl").value = asset.image_url ?? "";
  document.getElementById("description").value = asset.description ?? "";

  document.getElementById("assetId").value = asset.id;
  currentAssetId = asset.id;
}

function collectPayload(){
  const asset_name = (document.getElementById("assetName").value || "").trim();
  const asset_type = (document.getElementById("assetType").value || "").trim();
  const location = (document.getElementById("location").value || "").trim() || null;
  const purchase_price = parseMoneyInput(document.getElementById("purchasePrice").value);
  const purchase_date = document.getElementById("purchaseDate").value;
  const current_value_raw = (document.getElementById("currentValue").value || "").trim();
  const current_value = current_value_raw === "" ? null : Number(current_value_raw);
  const status = (document.getElementById("status").value || "").trim() || "Active";
  const image_url = (document.getElementById("imageUrl").value || "").trim() || null;
  const description = (document.getElementById("description").value || "").trim() || null;

  if (!asset_name) return { error: "Asset name is required." };
  if (!asset_type) return { error: "Asset type is required." };
  if (!purchase_price) return { error: "Purchase price must be > 0." };
  if (!purchase_date) return { error: "Purchase date is required." };
  if (current_value_raw && (!Number.isFinite(current_value) || current_value < 0)) {
    return { error: "Current value must be a valid number (>= 0)." };
  }

  return {
    payload: {
      asset_name, asset_type, location,
      purchase_price, purchase_date,
      current_value, status, description, image_url
    }
  };
}

function renderAssets(rows){
  const grid = document.getElementById("assetGrid");
  if (!grid) return;

  if (!rows || rows.length === 0){
    grid.innerHTML = `<div class="muted">No assets yet.</div>`;
    return;
  }

  grid.innerHTML = rows.map(a => {
    const img = a.image_url ? escapeHtml(a.image_url) : placeholderSvg();
    const adminControls = isAdmin ? `
      <div class="row" style="margin-top:12px;">
        <button class="btn btn-secondary" type="button" data-action="edit" data-id="${escapeHtml(a.id)}">Edit</button>
      </div>
    ` : "";

    return `
      <article class="card asset-card">
        <div class="asset-media">
          <img src="${img}" alt="${escapeHtml(a.asset_name)}" loading="lazy" onerror="this.src='${placeholderSvg()}'" />
        </div>
        <div class="asset-body">
          <h3 class="asset-title">${escapeHtml(a.asset_name)}</h3>
          <div class="row" style="margin-top:8px;">
            <span class="tag">${escapeHtml(a.asset_type)}</span>
            <span class="tag">${escapeHtml(a.status || "Active")}</span>
          </div>
          <div class="asset-meta">
            <div class="kv"><span>Location</span><span>${escapeHtml(a.location || "—")}</span></div>
            <div class="kv"><span>Purchase</span><span>${money(a.purchase_price)}</span></div>
            <div class="kv"><span>Current</span><span>${a.current_value == null ? "—" : money(a.current_value)}</span></div>
            <div class="kv"><span>Date</span><span>${escapeHtml(a.purchase_date)}</span></div>
          </div>
          ${adminControls}
        </div>
      </article>
    `;
  }).join("");

  if (isAdmin){
    grid.querySelectorAll('button[data-action="edit"]').forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const asset = rows.find(x => x.id === id);
        if (!asset) return;
        fillForm(asset);
        openModal("edit");
      });
    });
  }
}

async function loadAssets(){
  setLoading(true);
  try {
    const rows = await listAssets();
    renderAssets(rows);
    return rows;
  } catch (err) {
    toast("Assets error", err?.message ?? "Failed to load assets.", "error", 6500);
    return [];
  } finally {
    setLoading(false);
  }
}

(async function init(){
  const ctx = await guardPageAndLoadProfile();
  if (!ctx) return;
  const { me } = ctx;

  setText(document.getElementById("userLabel"), `${me.full_name} • ${me.role}`);
  showAdminNavIfNeeded(me);
  attachLogout("logoutBtn");

  isAdmin = me.role === "admin";

  const addBtn = document.getElementById("addAssetBtn");
  if (isAdmin) addBtn.classList.remove("hidden");

  addBtn?.addEventListener("click", () => {
    currentAssetId = null;
    document.getElementById("assetId").value = "";
    openModal("create");
  });

  document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
  document.getElementById("cancelAssetBtn")?.addEventListener("click", closeModal);
  document.getElementById("modalBackdrop")?.addEventListener("click", (e) => {
    if (e.target?.id === "modalBackdrop") closeModal();
  });

  document.getElementById("deleteAssetBtn")?.addEventListener("click", async () => {
    if (!isAdmin) return;
    if (!currentAssetId) return;

    const ok = window.confirm("Delete this asset? This cannot be undone.");
    if (!ok) return;

    setLoading(true);
    try{
      await deleteAsset(currentAssetId);
      toast("Deleted", "Asset deleted successfully.", "ok");
      closeModal();
      await loadAssets();
    }catch(err){
      const msg = err?.message ?? "Failed to delete asset.";
      setAssetFormError(msg);
      toast("Delete failed", msg, "error", 6500);
    }finally{
      setLoading(false);
    }
  });

  document.getElementById("assetForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setAssetFormError("");

    if (!isAdmin){
      setAssetFormError("Only admin can add/edit assets.");
      return;
    }

    const mode = (document.getElementById("assetMode").value || "create").trim();
    const { payload, error } = collectPayload();
    if (error) return setAssetFormError(error);

    setLoading(true);
    try{
      if (mode === "edit"){
        if (!currentAssetId) throw new Error("Missing asset id.");
        await updateAsset(currentAssetId, payload);
        toast("Updated", "Asset updated successfully.", "ok");
      } else {
        await insertAsset(payload);
        toast("Asset added", "New asset saved successfully.", "ok");
      }
      closeModal();
      await loadAssets();
    }catch(err){
      const msg = err?.message ?? "Failed to save asset.";
      setAssetFormError(msg);
      toast("Save failed", msg, "error", 6500);
    }finally{
      setLoading(false);
    }
  });

  await loadAssets();
})();
