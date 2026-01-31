// api.js
// Only place allowed to call supabase.from()

import { supabase } from "./config.js";

// Partners
export async function getMyPartnerProfile(){
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr) throw userErr;
  if (!user) return null;

  const { data, error } = await supabase
    .from("partners")
    .select("id,email,full_name,role,is_active,created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function listPartners(){
  const { data, error } = await supabase
    .from("partners")
    .select("id,email,full_name,role,is_active,created_at")
    .order("full_name", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function upsertPartnerProfile(payload){
  // payload must include id (auth UID)
  const { data, error } = await supabase
    .from("partners")
    .upsert(payload, { onConflict: "id" })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

// Contributions (RLS ensures only own rows unless admin)
export async function listMyContributions(){
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr) throw userErr;
  if (!user) return [];

  const { data, error } = await supabase
    .from("contributions")
    .select("id,partner_id,amount,contribution_date,month_key,month_label,payment_method,reference_number,notes,created_at")
    .eq("partner_id", user.id)
    .order("contribution_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function insertMyContribution(payload){
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr) throw userErr;
  if (!user) throw new Error("Not authenticated");

  const row = { ...payload, partner_id: user.id };

  const { data, error } = await supabase
    .from("contributions")
    .insert(row)
    .select("id")
    .single();

  if (error) throw error;
  return data;
}

// Ownership (view)
export async function getOwnershipCurrent(){
  const { data, error } = await supabase
    .from("ownership_current")
    .select("partner_id,total_contributed,ownership_percentage")
    .order("total_contributed", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

// Assets
export async function listAssets(){
  const { data, error } = await supabase
    .from("assets")
    .select("id,asset_name,asset_type,location,purchase_price,purchase_date,current_value,status,description,image_url,created_at")
    .order("purchase_date", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function insertAsset(payload){
  const { data, error } = await supabase
    .from("assets")
    .insert(payload)
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function updateAsset(id, payload){
  const { data, error } = await supabase
    .from("assets")
    .update(payload)
    .eq("id", id)
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteAsset(id){
  const { error } = await supabase
    .from("assets")
    .delete()
    .eq("id", id);
  if (error) throw error;
  return true;
}


// Revenue
export async function listRevenue(){
  const { data, error } = await supabase
    .from("revenue")
    .select("id,asset_id,revenue_amount,revenue_date,revenue_month_key,logistics_percentage,logistics_amount,distributable_amount,tenant_name,notes,created_at")
    .order("revenue_month_key", { ascending: true })
    .order("revenue_date", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function listRevenueByMonth(monthKey){
  const { data, error } = await supabase
    .from("revenue")
    .select("id,asset_id,revenue_amount,revenue_date,revenue_month_key,logistics_percentage,logistics_amount,distributable_amount,tenant_name,notes,created_at")
    .eq("revenue_month_key", monthKey)
    .order("revenue_date", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function insertRevenue(payload){
  const { data, error } = await supabase
    .from("revenue")
    .insert(payload)
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function getLatestRevenue(){
  const { data, error } = await supabase
    .from("revenue")
    .select("id,revenue_month_key,distributable_amount,logistics_amount,revenue_amount")
    .order("revenue_month_key", { ascending: false })
    .order("revenue_date", { ascending: false })
    .limit(1);

  if (error) throw error;
  return (data && data[0]) ? data[0] : null;
}

// Distributions
export async function listMyDistributions(){
  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr) throw userErr;
  if (!user) return [];

  const { data, error } = await supabase
    .from("distributions")
    .select("id,revenue_id,partner_id,amount,ownership_percentage,distribution_date,status,created_at")
    .eq("partner_id", user.id)
    .order("distribution_date", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function listDistributionsForRevenueIds(revenueIds){
  if (!revenueIds || revenueIds.length === 0) return [];
  const { data, error } = await supabase
    .from("distributions")
    .select("id,revenue_id,partner_id")
    .in("revenue_id", revenueIds);
  if (error) throw error;
  return data ?? [];
}

export async function insertDistributionsBulk(rows){
  const { data, error } = await supabase
    .from("distributions")
    .insert(rows)
    .select("id");
  if (error) throw error;
  return data ?? [];
}
