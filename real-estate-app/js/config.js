// config.js
// NOTE: Set these before running.
export const SUPABASE_URL = "https://qbjdcnewmqrbignzqrll.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFiamRjbmV3bXFyYmlnbnpxcmxsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk3OTA4NjIsImV4cCI6MjA4NTM2Njg2Mn0.-JwH3YFVLFypgqyNXvcdk90CHdtQDyE_5Vu-rsEvhQs";

// Create client from global supabase (UMD) loaded via CDN in HTML
export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  realtime: { params: { eventsPerSecond: 5 } }
});

export const APP = {
  currency: "NGN",
  currencySymbol: "₦",
  logisticsPctDefault: 20,
  routes: {
    login: "./index.html",
    dashboard: "./dashboard.html",
    contributions: "./contributions.html",
    assets: "./assets.html",
    ownership: "./ownership.html",
    admin: "./admin.html"
  }
};
