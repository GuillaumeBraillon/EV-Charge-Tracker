-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

create table public.authorized_users (
  email text not null,
  name text null,
  added_at timestamp with time zone null default now(),
  added_by text null,
  notes text null,
  avatar_url text null,
  last_login_at timestamp with time zone null,
  is_allowed boolean not null default false,
  constraint authorized_users_pkey primary key (email)
) TABLESPACE pg_default;

create index IF not exists idx_authorized_users_allowed on public.authorized_users using btree (is_allowed) TABLESPACE pg_default
where
  (is_allowed = true);
  
create table public.charging_networks (
  id uuid not null default gen_random_uuid (),
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  name text not null,
  power_kw numeric not null,
  color text null default '#3b82f6'::text,
  notes text null,
  fixed_overhead_min numeric null default 0,
  charger_type text null default 'DC'::text,
  loss_factor numeric null default 0.10,
  sample_count integer null default 0,
  efficiency_pre_ramp numeric null default 0.90,
  efficiency_post_ramp numeric null default 0.40,
  ramp_down_threshold_pct numeric null default 80,
  average_cost_per_kwh double precision null default 0,
  pricing_rules jsonb null default '[]'::jsonb,
  constraint charging_networks_pkey primary key (id)
) TABLESPACE pg_default;

create table public.charging_sessions (
  id uuid not null default gen_random_uuid (),
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  start_time timestamp with time zone not null,
  location text not null,
  payment_card text null,
  charger_type text null,
  power_kw numeric null,
  percent_start integer null,
  percent_end integer null,
  kwh_recharged numeric not null default 0,
  cost_euro numeric not null default 0,
  mileage_km integer null,
  duration_minutes integer null,
  remarks text null,
  network_id uuid not null,
  historical_fuel_price numeric null,
  consumption_kwh_100km numeric(6, 2) null,
  subscription_cost_share numeric null,
  subscription_id uuid null,
  constraint charging_sessions_pkey primary key (id),
  constraint charging_sessions_network_id_fkey foreign KEY (network_id) references charging_networks (id) on delete RESTRICT,
  constraint charging_sessions_subscription_id_fkey foreign KEY (subscription_id) references subscriptions (id) on delete SET null,
  constraint charging_sessions_charger_type_check check (
    (
      charger_type = any (array['AC'::text, 'DC'::text])
    )
  ),
  constraint charging_sessions_percent_end_check check (
    (
      (percent_end >= 0)
      and (percent_end <= 100)
    )
  ),
  constraint charging_sessions_percent_start_check check (
    (
      (percent_start >= 0)
      and (percent_start <= 100)
    )
  ),
  constraint chk_percent_order check ((percent_end > percent_start))
) TABLESPACE pg_default;

create index IF not exists idx_charging_sessions_network_id on public.charging_sessions using btree (network_id) TABLESPACE pg_default;

create index IF not exists idx_sessions_start_time on public.charging_sessions using btree (start_time desc) TABLESPACE pg_default;

create index IF not exists idx_sessions_mileage on public.charging_sessions using btree (mileage_km desc) TABLESPACE pg_default;

create index IF not exists idx_charging_sessions_network_id_start_time_desc on public.charging_sessions using btree (network_id, start_time desc) TABLESPACE pg_default;

create table public.subscriptions (
  id uuid not null default gen_random_uuid (),
  created_at timestamp with time zone null default now(),
  network_name text not null,
  payment_card text not null,
  monthly_cost numeric not null,
  start_date date not null,
  end_date date null,
  notes text null,
  constraint subscriptions_pkey primary key (id)
) TABLESPACE pg_default;

alter table public.subscriptions enable row level security;

create policy "Authenticated users can manage subscriptions" on public.subscriptions
  for all to authenticated using (true) with check (true);

create policy "Anon users can manage subscriptions" on public.subscriptions
  for all to anon using (true) with check (true);

create table public.estimations (
  id uuid not null default gen_random_uuid (),
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  network_id uuid not null,
  network_name_snapshot text null,
  kwh_requested numeric not null,
  duration_minutes numeric null,
  cost_total numeric null,
  cost_kwh numeric null,
  start_percent numeric null default 20,
  end_percent numeric null default 80,
  payment_card text null,
  start_time_snapshot text null,
  constraint estimations_pkey primary key (id),
  constraint estimations_network_id_fkey foreign KEY (network_id) references charging_networks (id) on delete cascade
) TABLESPACE pg_default;

create index IF not exists idx_estimations_created_at_desc on public.estimations using btree (created_at desc) TABLESPACE pg_default;

create index IF not exists idx_estimations_network_id_created_at_desc on public.estimations using btree (network_id, created_at desc) TABLESPACE pg_default;

create table public.user_settings (
  id uuid not null default gen_random_uuid (),
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  battery_capacity_kwh numeric not null default 64,
  ramp_down_threshold_pct numeric not null default 80,
  ac_loss_factor numeric not null default 0.10,
  dc_loss_factor numeric not null default 0.02,
  session_fixed_overhead_min numeric not null default 3,
  vehicle_max_ac_power_kw numeric null default 11,
  vehicle_max_dc_power_kw numeric null default 150,
  ref_consumption_l_100km double precision null default 6.0,
  fuel_type_id bigint null default 1,
  ref_fuel_price numeric null default 1.75,
  ref_ev_consumption_kwh_100km numeric null default 18,
  charging_curve_ac jsonb null default '[]'::jsonb,
  charging_curve_dc jsonb null default '[]'::jsonb,
  constraint user_settings_pkey primary key (id),
  constraint check_pct_range check (
    (
      (ramp_down_threshold_pct >= (0)::numeric)
      and (ramp_down_threshold_pct <= (100)::numeric)
    )
  ),
  constraint check_user_settings_ranges check (
    (
      (battery_capacity_kwh > (0)::numeric)
      and (ramp_down_threshold_pct >= (0)::numeric)
      and (ramp_down_threshold_pct <= (100)::numeric)
      and (ac_loss_factor >= (0)::numeric)
      and (ac_loss_factor <= (1)::numeric)
      and (dc_loss_factor >= (0)::numeric)
      and (dc_loss_factor <= (1)::numeric)
    )
  )
) TABLESPACE pg_default;
