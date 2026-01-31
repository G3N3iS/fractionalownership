import { SUPABASE_URL, SUPABASE_ANON_KEY, APP } from "./config.js";
import { signIn } from "./auth.js";
import { toast, setLoading, $, setText, show, hide } from "./utils.js";

const form = $("#loginForm");
const emailEl = $("#email");
const passEl = $("#password");
const btn = $("#loginBtn");
const errEl = $("#formError");
const demoBtn = $("#demoBtn");
const forgotLink = $("#forgotLink");
const envNotice = $("#envNotice");

function envLooksUnconfigured(){
  return SUPABASE_URL.includes("YOUR_PROJECT") || SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY");
}

function setFormError(msg){
  if (!msg) { hide(errEl); setText(errEl, ""); return; }
  setText(errEl, msg);
  show(errEl);
}

demoBtn?.addEventListener("click", () => {
  emailEl.value = "partner1@example.com";
  passEl.focus();
});

forgotLink?.addEventListener("click", (e) => {
  e.preventDefault();
  toast("Password reset", "Use Supabase Auth → Users to reset password (admin).", "info", 5500);
});

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setFormError("");

  const email = (emailEl.value || "").trim();
  const password = passEl.value || "";

  if (!email || !password) {
    setFormError("Please enter email and password.");
    return;
  }

  btn.disabled = true;
  setLoading(true);

  try {
    await signIn(email, password);
    toast("Welcome back", "Redirecting to dashboard…", "ok", 2200);
    window.location.href = APP.routes.dashboard;
  } catch (err) {
    const msg = err?.message ?? "Login failed. Please try again.";
    setFormError(msg);
    toast("Login failed", msg, "error");
  } finally {
    setLoading(false);
    btn.disabled = false;
  }
});

if (envLooksUnconfigured()) {
  envNotice.hidden = false;
}
