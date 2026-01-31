# Real Estate Partnership Management Web App (Vanilla + Supabase)

Framework-free web app:
- HTML5 + CSS3 + Vanilla JS (ES modules)
- Chart.js
- Supabase (Postgres + Auth + RLS + Realtime)
- Runs locally by opening HTML files, or deploy to Netlify (no build step)

Currency: NGN (₦)

---

## 0) What’s new: Admin page
`admin.html` (admin-only) provides:
- Create/Update Partner profiles (by pasting Auth UID)
- Record Revenue entries
- Auto-generate Distributions for a selected month (creates partner rows for **each revenue record** in that month, based on current ownership)

**Important limitation (by design):**
A browser app using the **anon** key cannot list Supabase Auth users.  
So the admin must copy each user’s UID from Supabase → Authentication → Users and paste it in.

---

## 1) Supabase Setup

### A) Create project
1. Create a Supabase project
2. Project Settings → API
3. Copy:
   - Project URL
   - anon public key

Paste into:
- `js/config.js` → `SUPABASE_URL`, `SUPABASE_ANON_KEY`

### B) Enable extension
Run in SQL editor:
```sql
create extension if not exists "uuid-ossp";
```

---

## 2) Database SQL (Tables + View + RLS)

> IMPORTANT:
> - partners.id MUST equal auth.users.id (auth UID)
> - Do NOT auto-generate partners.id

Run this full SQL:

```sql
create extension if not exists "uuid-ossp";

create table if not exists public.partners (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  role text not null default 'partner' check (role in ('partner','admin')),
  is_active boolean default true,
  created_at timestamp default now()
);

create table if not exists public.contributions (
  id uuid primary key default uuid_generate_v4(),
  partner_id uuid references public.partners(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  contribution_date date not null,
  month_key text not null,
  month_label text not null,
  payment_method text,
  reference_number text,
  notes text,
  created_at timestamp default now()
);

create table if not exists public.assets (
  id uuid primary key default uuid_generate_v4(),
  asset_name text not null,
  asset_type text not null,
  location text,
  purchase_price numeric(12,2) not null,
  purchase_date date not null,
  current_value numeric(12,2),
  status text default 'Active',
  description text,
  image_url text,
  created_at timestamp default now()
);

create table if not exists public.revenue (
  id uuid primary key default uuid_generate_v4(),
  asset_id uuid references public.assets(id) on delete set null,
  revenue_amount numeric(12,2) not null check (revenue_amount > 0),
  revenue_date date not null,
  revenue_month_key text not null,
  logistics_percentage numeric(5,2) default 20.00,
  logistics_amount numeric(12,2)
    generated always as (round(revenue_amount * (logistics_percentage/100.0), 2)) stored,
  distributable_amount numeric(12,2)
    generated always as (round(revenue_amount - (revenue_amount*(logistics_percentage/100.0)), 2)) stored,
  tenant_name text,
  notes text,
  created_at timestamp default now()
);

create table if not exists public.distributions (
  id uuid primary key default uuid_generate_v4(),
  revenue_id uuid references public.revenue(id) on delete cascade,
  partner_id uuid references public.partners(id) on delete cascade,
  amount numeric(12,2) not null,
  ownership_percentage numeric(5,2) not null,
  distribution_date date not null,
  status text default 'Pending',
  created_at timestamp default now()
);

create table if not exists public.ownership_snapshots (
  id uuid primary key default uuid_generate_v4(),
  partner_id uuid references public.partners(id) on delete cascade,
  snapshot_date date not null,
  total_contributed numeric(12,2) not null,
  ownership_percentage numeric(5,2) not null,
  created_at timestamp default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.partners p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active = true
  );
$$;

drop view if exists public.ownership_current;

create view public.ownership_current
with (security_invoker = false)
as
with totals as (
  select
    c.partner_id,
    round(coalesce(sum(c.amount), 0)::numeric, 2) as total_contributed
  from public.contributions c
  group by c.partner_id
),
grand as (
  select round(coalesce(sum(total_contributed),0)::numeric, 2) as grand_total
  from totals
)
select
  t.partner_id,
  t.total_contributed,
  case
    when g.grand_total = 0 then 0
    else round((t.total_contributed / nullif(g.grand_total,0)) * 100.0, 2)
  end as ownership_percentage
from totals t
cross join grand g;

grant select on public.ownership_current to authenticated;

alter table public.partners enable row level security;
alter table public.contributions enable row level security;
alter table public.assets enable row level security;
alter table public.revenue enable row level security;
alter table public.distributions enable row level security;
alter table public.ownership_snapshots enable row level security;

-- PARTNERS
drop policy if exists "partners_select_all_authed" on public.partners;
create policy "partners_select_all_authed"
on public.partners
for select
to authenticated
using (true);

drop policy if exists "partners_admin_insert" on public.partners;
create policy "partners_admin_insert"
on public.partners
for insert
to authenticated
with check (public.is_admin());

drop policy if exists "partners_admin_update" on public.partners;
create policy "partners_admin_update"
on public.partners
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- CONTRIBUTIONS
drop policy if exists "contrib_select_own_or_admin" on public.contributions;
create policy "contrib_select_own_or_admin"
on public.contributions
for select
to authenticated
using (partner_id = auth.uid() or public.is_admin());

drop policy if exists "contrib_insert_own" on public.contributions;
create policy "contrib_insert_own"
on public.contributions
for insert
to authenticated
with check (partner_id = auth.uid());

drop policy if exists "contrib_admin_update" on public.contributions;
create policy "contrib_admin_update"
on public.contributions
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "contrib_admin_delete" on public.contributions;
create policy "contrib_admin_delete"
on public.contributions
for delete
to authenticated
using (public.is_admin());

-- ASSETS
drop policy if exists "assets_select_all_authed" on public.assets;
create policy "assets_select_all_authed"
on public.assets
for select
to authenticated
using (true);

drop policy if exists "assets_admin_insert" on public.assets;
create policy "assets_admin_insert"
on public.assets
for insert
to authenticated
with check (public.is_admin());

drop policy if exists "assets_admin_update" on public.assets;
create policy "assets_admin_update"
on public.assets
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "assets_admin_delete" on public.assets;
create policy "assets_admin_delete"
on public.assets
for delete
to authenticated
using (public.is_admin());

-- REVENUE
drop policy if exists "revenue_select_all_authed" on public.revenue;
create policy "revenue_select_all_authed"
on public.revenue
for select
to authenticated
using (true);

drop policy if exists "revenue_admin_insert" on public.revenue;
create policy "revenue_admin_insert"
on public.revenue
for insert
to authenticated
with check (public.is_admin());

drop policy if exists "revenue_admin_update" on public.revenue;
create policy "revenue_admin_update"
on public.revenue
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "revenue_admin_delete" on public.revenue;
create policy "revenue_admin_delete"
on public.revenue
for delete
to authenticated
using (public.is_admin());

-- DISTRIBUTIONS
drop policy if exists "dist_select_all_authed" on public.distributions;
create policy "dist_select_all_authed"
on public.distributions
for select
to authenticated
using (true);

drop policy if exists "dist_admin_insert" on public.distributions;
create policy "dist_admin_insert"
on public.distributions
for insert
to authenticated
with check (public.is_admin());

drop policy if exists "dist_admin_update" on public.distributions;
create policy "dist_admin_update"
on public.distributions
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "dist_admin_delete" on public.distributions;
create policy "dist_admin_delete"
on public.distributions
for delete
to authenticated
using (public.is_admin());

-- SNAPSHOTS (optional)
drop policy if exists "snap_select_all_authed" on public.ownership_snapshots;
create policy "snap_select_all_authed"
on public.ownership_snapshots
for select
to authenticated
using (true);

drop policy if exists "snap_admin_insert" on public.ownership_snapshots;
create policy "snap_admin_insert"
on public.ownership_snapshots
for insert
to authenticated
with check (public.is_admin());
```

---

## 3) Create 5 Users + Add them as partners

### A) Create auth users
Supabase dashboard:
- Authentication → Users → Add user
Create 5 users with email/password.

### B) Add them to partners (two options)
**Option 1 (recommended):** Use `admin.html`  
- Login as the admin user
- Open Admin page
- Paste each user’s Auth UID + email + full name → Save

**Option 2:** SQL insert (manual)
```sql
insert into public.partners (id, email, full_name, role)
values
  ('UID_1', 'partner1@example.com', 'Partner One', 'partner'),
  ('UID_2', 'partner2@example.com', 'Partner Two', 'partner'),
  ('UID_3', 'partner3@example.com', 'Partner Three', 'partner'),
  ('UID_4', 'partner4@example.com', 'Partner Four', 'partner'),
  ('UID_5', 'partner5@example.com', 'Partner Five', 'partner');
```

### C) Make one user admin
```sql
update public.partners
set role = 'admin'
where id = 'UID_1';
```

---

## 4) Running
- Open `index.html` and login
- If the browser blocks file:// module loading, use a static server (VS Code Live Server).

---

## 5) Deploy to Netlify (no build)
- Drag-and-drop the folder or connect GitHub
- Publish directory: project root (where `index.html` is)
- No build command

---

## 6) Distribution generation behavior (important)
When you generate distributions for a month:
- The app fetches ALL revenue records in that month
- For each revenue record, it inserts one distribution row per partner
- It blocks duplicates if any distribution already exists for that month’s revenue records


---

## 7) Newly added features
### Admin can edit assets
- Admins see an **Edit** button on each asset card (Assets page).
- Same modal supports create/edit.
- Admin can also delete an asset (with confirmation).

### Partners can change their own password
- Dashboard has a **Change Password** button.
- Uses Supabase Auth: `supabase.auth.updateUser({ password })`
