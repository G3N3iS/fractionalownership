// auth.js
import { supabase, APP } from "./config.js";
import { toast } from "./utils.js";
import { getMyPartnerProfile } from "./api.js";

export async function signIn(email, password){
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut(){
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function requireSession(){
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const session = data?.session;
  if (!session) {
    window.location.href = APP.routes.login;
    return null;
  }
  return session;
}

export async function guardPageAndLoadProfile(){
  const session = await requireSession();
  if (!session) return null;

  const me = await getMyPartnerProfile();
  if (!me) {
    toast("Access blocked", "Your partner profile is missing. Ask admin to add you in partners table.", "error", 6000);
    await signOut().catch(()=>{});
    window.location.href = APP.routes.login;
    return null;
  }
  if (me.is_active === false) {
    toast("Account disabled", "Your partner account is inactive. Contact admin.", "error", 6000);
    await signOut().catch(()=>{});
    window.location.href = APP.routes.login;
    return null;
  }

  return { session, me };
}

export function attachLogout(buttonId = "logoutBtn"){
  const btn = document.getElementById(buttonId);
  if (!btn) return;
  btn.addEventListener("click", async () => {
    try {
      await signOut();
      window.location.href = APP.routes.login;
    } catch (e) {
      toast("Logout failed", e?.message ?? "Please try again.", "error");
    }
  });
}


export async function updatePassword(newPassword){
  const pwd = String(newPassword || "");
  if (pwd.length < 8) throw new Error("Password must be at least 8 characters.");
  const { data, error } = await supabase.auth.updateUser({ password: pwd });
  if (error) throw error;
  return data;
}

export function showAdminNavIfNeeded(me){
  const link = document.getElementById("adminNavLink");
  if (link && me?.role === "admin") link.classList.remove("hidden");
}
