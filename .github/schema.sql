-- Reference schema for a fresh EV Charge Tracker database.
-- Run it only on a new database after reviewing the Supabase project settings.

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
  ha_calibrated boolean null default false,
  charging_profile jsonb null default '[]'::jsonb,
  user_id uuid null,
  constraint charging_networks_pkey primary key (id)
) TABLESPACE pg_default;

create table public.subscriptions (
  id uuid not null default gen_random_uuid (),
  created_at timestamp with time zone null default now(),
  network_name text not null,
  payment_card text not null,
  monthly_cost numeric not null,
  start_date date not null,
  end_date date null,
  notes text null,
  user_id uuid null,
  constraint subscriptions_pkey primary key (id)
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
  charging_points jsonb null,
  user_id uuid null,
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
  user_id uuid null,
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
  user_id uuid null,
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

alter table public.authorized_users enable row level security;
alter table public.charging_networks enable row level security;
alter table public.charging_sessions enable row level security;
alter table public.estimations enable row level security;
alter table public.subscriptions enable row level security;
alter table public.user_settings enable row level security;

create or replace function public.is_authorized_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.authorized_users
    where lower(email) = lower(auth.jwt() ->> 'email')
      and is_allowed = true
  );
$$;

revoke all on function public.is_authorized_user() from public;
grant execute on function public.is_authorized_user() to authenticated;

create policy "Manage shared networks"
  on public.charging_networks
  for all to authenticated
  using (public.is_authorized_user())
  with check (public.is_authorized_user());

create policy "Manage shared sessions"
  on public.charging_sessions
  for all to authenticated
  using (public.is_authorized_user())
  with check (public.is_authorized_user());

create policy "Manage shared estimations"
  on public.estimations
  for all to authenticated
  using (public.is_authorized_user())
  with check (public.is_authorized_user());

create policy "Manage shared subscriptions"
  on public.subscriptions
  for all to authenticated
  using (public.is_authorized_user())
  with check (public.is_authorized_user());

create policy "Manage shared settings"
  on public.user_settings
  for all to authenticated
  using (public.is_authorized_user())
  with check (public.is_authorized_user());

create policy "Users can register themselves"
  on public.authorized_users
  for insert to authenticated
  with check (
    lower(email) = lower(auth.jwt() ->> 'email')
    and is_allowed = false
  );

create policy "Users can read themselves"
  on public.authorized_users
  for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'));

create policy "Users can update their profile"
  on public.authorized_users
  for update to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'))
  with check (lower(email) = lower(auth.jwt() ->> 'email'));

create or replace function public.prevent_authorized_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and old.is_allowed is distinct from new.is_allowed then
    raise exception 'Users cannot change authorized_users.is_allowed';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_authorized_status_change() from public;

create trigger prevent_authorized_status_change
  before update on public.authorized_users
  for each row
  execute function public.prevent_authorized_status_change();

revoke all on table public.authorized_users from anon, public;
revoke all on table public.charging_networks from anon, public;
revoke all on table public.charging_sessions from anon, public;
revoke all on table public.estimations from anon, public;
revoke all on table public.subscriptions from anon, public;
revoke all on table public.user_settings from anon, public;

grant select, insert, update on table public.authorized_users to authenticated;
grant select, insert, update, delete on table public.charging_networks to authenticated;
grant select, insert, update, delete on table public.charging_sessions to authenticated;
grant select, insert, update, delete on table public.estimations to authenticated;
grant select, insert, update, delete on table public.subscriptions to authenticated;
grant select, insert, update, delete on table public.user_settings to authenticated;
