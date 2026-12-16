-- LetsGo launch schema (first release)
--
-- Based on the Database Design doc, adjusted for the Supabase-backed setup:
-- * Login and sessions are handled by Supabase Auth, so there is no sessions table and
--   no passwords or two-factor secrets are stored here. users.id and staff_users.id are
--   the Supabase Auth user ids.
-- * Files (driver documents, photos) live in Supabase Storage; *_key columns hold the
--   object path in the bucket.
-- * Tables for features after launch are left out: schedules, payment_methods, refunds,
--   driver_payouts, contract_accounts, contract_riders, invoices, trip_shares and
--   flagged_segments. Enum values for those features are kept so adding them later
--   needs no type changes.
--
-- Conventions: snake_case, uuid keys (bigint identity for busy logs), timestamptz in UTC,
-- money in whole cents, PostGIS geography for points and lines, geometry for zones.

create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Enum types
-- ---------------------------------------------------------------------------
create type public.user_status as enum ('active', 'suspended', 'deleted');
create type public.staff_role as enum ('admin', 'operations', 'finance');
create type public.staff_status as enum ('active', 'disabled');
create type public.app_kind as enum ('rider', 'driver');
create type public.platform as enum ('android', 'ios');
create type public.driver_approval as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.subscription_state as enum ('due', 'paid', 'overdue', 'waived');
create type public.vehicle_status as enum ('pending', 'approved', 'inactive');
create type public.document_type as enum (
  'driving_licence', 'transport_permit', 'vehicle_registration', 'roadworthy', 'insurance',
  'profile_photo'
);
create type public.review_status as enum ('pending', 'approved', 'rejected');
create type public.booking_type as enum ('instant', 'scheduled');
create type public.trip_status as enum (
  'scheduled', 'requested', 'offered', 'accepted', 'arriving', 'arrived', 'in_progress',
  'completed', 'cancelled', 'no_driver_found'
);
create type public.payment_kind as enum ('cash', 'card', 'contract');
create type public.actor_type as enum ('rider', 'driver', 'staff', 'system');
create type public.offer_outcome as enum ('pending', 'accepted', 'declined', 'timed_out', 'withdrawn');
create type public.rater_type as enum ('rider', 'driver');
create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'refunded', 'partly_refunded');
create type public.place_label as enum ('home', 'work', 'school', 'other');
create type public.alert_status as enum ('open', 'acknowledged', 'resolved');
create type public.party_type as enum ('rider', 'driver');
create type public.ticket_kind as enum ('complaint', 'lost_item', 'payment', 'other');
create type public.ticket_status as enum ('open', 'in_progress', 'closed');
create type public.author_type as enum ('rider', 'driver', 'staff');

-- Keeps updated_at current on every edit.
create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- People and accounts
-- ---------------------------------------------------------------------------

-- Riders and drivers. One person can be both. The phone is cleared when an account is
-- deleted (NFR-13), so it is only required while the account exists.
create table public.users (
  id uuid primary key references auth.users (id),
  phone text unique,
  first_name text not null,
  last_name text,
  email text,
  photo_key text,
  status public.user_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint users_phone_required check (phone is not null or deleted_at is not null),
  constraint users_phone_format check (phone ~ '^\+[1-9][0-9]{7,14}$')
);

-- Staff log in with email and two-factor authentication through Supabase Auth.
create table public.staff_users (
  id uuid primary key references auth.users (id),
  email text not null unique,
  name text not null,
  role public.staff_role not null,
  status public.staff_status not null default 'active',
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.riders (
  user_id uuid primary key references public.users (id),
  rating_avg numeric(3, 2),
  rating_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id),
  app public.app_kind not null,
  platform public.platform not null,
  push_token text not null unique,
  app_version text not null,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index devices_user_id_idx on public.devices (user_id);

-- ---------------------------------------------------------------------------
-- Ride types, drivers, vehicles and documents
-- ---------------------------------------------------------------------------

-- Fare rates per ride type (FR-A-08). Changing a rate never changes booked trips,
-- because each trip stores its own fare.
create table public.ride_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  seats smallint not null check (seats > 0),
  base_fare_cents integer not null check (base_fare_cents >= 0),
  per_km_cents integer not null check (per_km_cents >= 0),
  per_minute_cents integer not null check (per_minute_cents >= 0),
  minimum_fare_cents integer not null check (minimum_fare_cents >= 0),
  active boolean not null default true,
  updated_by uuid references public.staff_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ride_types_updated_by_idx on public.ride_types (updated_by);

-- Whether a driver is online right now is kept in Redis, not here.
create table public.drivers (
  user_id uuid primary key references public.users (id),
  approval_status public.driver_approval not null default 'pending',
  rejection_reason text,
  approved_by uuid references public.staff_users (id),
  approved_at timestamptz,
  current_vehicle_id uuid,
  rating_avg numeric(3, 2),
  rating_count integer not null default 0,
  subscription_status public.subscription_state not null default 'due',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index drivers_approved_by_idx on public.drivers (approved_by);
create index drivers_approval_status_idx on public.drivers (approval_status);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers (user_id),
  ride_type_id uuid not null references public.ride_types (id),
  make text not null,
  model text not null,
  colour text not null,
  year smallint not null check (year between 1980 and 2100),
  plate text not null unique,
  seats smallint not null check (seats > 0),
  status public.vehicle_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vehicles_driver_id_idx on public.vehicles (driver_id);
create index vehicles_ride_type_id_idx on public.vehicles (ride_type_id);

alter table public.drivers
  add constraint drivers_current_vehicle_id_fkey
  foreign key (current_vehicle_id) references public.vehicles (id);
create index drivers_current_vehicle_id_idx on public.drivers (current_vehicle_id);

-- A new upload of the same document adds a row; the latest approved row counts.
create table public.driver_documents (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers (user_id),
  vehicle_id uuid references public.vehicles (id),
  doc_type public.document_type not null,
  file_key text not null,
  doc_number text,
  expires_on date,
  review_status public.review_status not null default 'pending',
  rejection_reason text,
  reviewed_by uuid references public.staff_users (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index driver_documents_driver_idx
  on public.driver_documents (driver_id, doc_type, created_at desc);
create index driver_documents_vehicle_id_idx on public.driver_documents (vehicle_id);
create index driver_documents_reviewed_by_idx on public.driver_documents (reviewed_by);
-- Expiry reminders (FR-D-05, FR-A-03)
create index driver_documents_expiry_idx
  on public.driver_documents (expires_on)
  where review_status = 'approved';

-- ---------------------------------------------------------------------------
-- Trips
-- ---------------------------------------------------------------------------
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.riders (user_id),
  driver_id uuid references public.drivers (user_id),
  vehicle_id uuid references public.vehicles (id),
  ride_type_id uuid not null references public.ride_types (id),
  booking_type public.booking_type not null default 'instant',
  status public.trip_status not null default 'requested',
  scheduled_for timestamptz,
  pickup extensions.geography(Point, 4326) not null,
  pickup_label text not null,
  pickup_note varchar(100),
  dropoff extensions.geography(Point, 4326) not null,
  dropoff_label text not null,
  planned_route extensions.geography(LineString, 4326),
  quoted_distance_m integer not null check (quoted_distance_m >= 0),
  quoted_duration_s integer not null check (quoted_duration_s >= 0),
  fare_cents integer not null check (fare_cents >= 0),
  payment_method public.payment_kind not null default 'cash',
  actual_route extensions.geography(LineString, 4326),
  actual_distance_m integer check (actual_distance_m >= 0),
  cancelled_by public.actor_type,
  cancel_reason text,
  idempotency_key text not null,
  requested_at timestamptz,
  accepted_at timestamptz,
  arrived_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A retried booking request can never create a second trip.
  constraint trips_rider_idempotency_key unique (rider_id, idempotency_key),
  constraint trips_scheduled_time check (booking_type = 'instant' or scheduled_for is not null)
);
create index trips_pickup_idx on public.trips using gist (pickup);
create index trips_status_scheduled_idx on public.trips (status, scheduled_for);
create index trips_rider_history_idx on public.trips (rider_id, created_at desc);
create index trips_driver_history_idx on public.trips (driver_id, created_at desc);
create index trips_vehicle_id_idx on public.trips (vehicle_id);
create index trips_ride_type_id_idx on public.trips (ride_type_id);

-- Every stage change of every trip.
create table public.trip_events (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips (id),
  from_status public.trip_status,
  to_status public.trip_status not null,
  actor_type public.actor_type not null,
  actor_id uuid,
  location extensions.geography(Point, 4326),
  details jsonb,
  created_at timestamptz not null default now()
);
create index trip_events_trip_idx on public.trip_events (trip_id, created_at);

-- Every offer made to a driver.
create table public.trip_offers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id),
  driver_id uuid not null references public.drivers (user_id),
  pickup_eta_s integer not null check (pickup_eta_s >= 0),
  pickup_distance_m integer not null check (pickup_distance_m >= 0),
  offered_at timestamptz not null default now(),
  expires_at timestamptz not null,
  responded_at timestamptz,
  outcome public.offer_outcome not null default 'pending',
  created_at timestamptz not null default now()
);
create index trip_offers_trip_id_idx on public.trip_offers (trip_id);
create index trip_offers_driver_idx on public.trip_offers (driver_id, offered_at desc);
-- Only the first accept counts: a trip can have one accepted offer at most.
create unique index trip_offers_one_accept_per_trip
  on public.trip_offers (trip_id)
  where outcome = 'accepted';

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id),
  rater public.rater_type not null,
  stars smallint not null check (stars between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  constraint ratings_one_per_side unique (trip_id, rater)
);

-- ---------------------------------------------------------------------------
-- Payments and driver subscriptions (cash and EFT at launch)
-- ---------------------------------------------------------------------------

-- One payment row per completed trip, cash included.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references public.trips (id),
  method public.payment_kind not null,
  amount_cents integer not null check (amount_cents >= 0),
  status public.payment_status not null default 'pending',
  provider_ref text,
  idempotency_key text not null unique,
  failure_reason text,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index payments_trip_id_idx on public.payments (trip_id);

-- One row per driver per week. At launch the fee is paid by EFT; deduction from card
-- earnings comes after launch, so paid_from_card_cents stays 0 for now.
create table public.driver_subscriptions (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers (user_id),
  week_start date not null check (extract(isodow from week_start) = 1),
  fee_cents integer not null check (fee_cents >= 0),
  paid_from_card_cents integer not null default 0 check (paid_from_card_cents >= 0),
  paid_by_eft_cents integer not null default 0 check (paid_by_eft_cents >= 0),
  status public.subscription_state not null default 'due',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  constraint driver_subscriptions_one_per_week unique (driver_id, week_start)
);

-- ---------------------------------------------------------------------------
-- Map data and GPS trails
-- ---------------------------------------------------------------------------

-- GPS trail points, split by month. After 12 months trip_id and driver_id are cleared
-- (NFR-12), and old months can be dropped whole.
create table public.trail_points (
  id bigint generated by default as identity,
  trip_id uuid references public.trips (id),
  driver_id uuid references public.drivers (user_id),
  recorded_at timestamptz not null,
  location extensions.geography(Point, 4326) not null,
  speed_mps real,
  heading smallint check (heading between 0 and 359),
  accuracy_m real,
  primary key (id, recorded_at)
) partition by range (recorded_at);
create index trail_points_trip_idx on public.trail_points (trip_id, recorded_at);
create index trail_points_driver_idx on public.trail_points (driver_id, recorded_at);
create index trail_points_location_idx on public.trail_points using gist (location);

-- Creates one month's partition, locked like every other table. The API runs this
-- ahead of time each month; months up to the end of 2027 are created below.
create function public.create_trail_points_partition(month_start date) returns void
language plpgsql
set search_path = ''
as $$
declare
  part_name text := format('trail_points_%s', to_char(month_start, 'YYYY_MM'));
begin
  if month_start <> date_trunc('month', month_start)::date then
    raise exception 'month_start must be the first day of a month, got %', month_start;
  end if;
  execute format(
    'create table if not exists public.%I partition of public.trail_points for values from (%L) to (%L)',
    part_name, month_start, (month_start + interval '1 month')::date
  );
  execute format('alter table public.%I enable row level security', part_name);
  execute format('revoke all on table public.%I from anon, authenticated', part_name);
end;
$$;

select public.create_trail_points_partition(m::date)
from generate_series('2026-11-01'::date, '2027-12-01'::date, interval '1 month') as m;

-- Catches any point outside the prepared months so a late partition never loses data.
create table public.trail_points_default partition of public.trail_points default;

create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.riders (user_id),
  label public.place_label not null,
  name text not null,
  location extensions.geography(Point, 4326) not null,
  address text,
  note varchar(100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index saved_places_rider_id_idx on public.saved_places (rider_id);

-- LetsGo's own list of places, searched alongside the map search service (FR-P-09, FR-P-11).
create table public.landmarks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  aliases text[] not null default '{}',
  category text not null,
  location extensions.geography(Point, 4326) not null,
  times_chosen integer not null default 0,
  active boolean not null default true,
  updated_by uuid references public.staff_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Name and nicknames as one lower-case string, for typo-tolerant search.
create function public.landmark_search_text(name text, aliases text[]) returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(name || ' ' || coalesce(array_to_string(aliases, ' '), ''))
$$;

create index landmarks_location_idx on public.landmarks using gist (location);
create index landmarks_search_idx
  on public.landmarks
  using gin (public.landmark_search_text(name, aliases) extensions.gin_trgm_ops);
create index landmarks_updated_by_idx on public.landmarks (updated_by);

-- Service zones drawn by staff (FR-A-09). Bookings outside them are blocked (FR-R-10).
create table public.zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area extensions.geometry(MultiPolygon, 4326) not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index zones_area_idx on public.zones using gist (area);

-- ---------------------------------------------------------------------------
-- Safety, support and admin
-- ---------------------------------------------------------------------------
create table public.sos_alerts (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references public.trips (id),
  raised_by_type public.party_type not null,
  raised_by_id uuid not null references public.users (id),
  location extensions.geography(Point, 4326) not null,
  status public.alert_status not null default 'open',
  handled_by uuid references public.staff_users (id),
  notes text,
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  resolved_at timestamptz
);
create index sos_alerts_unresolved_idx on public.sos_alerts (created_at desc) where status <> 'resolved';
create index sos_alerts_trip_id_idx on public.sos_alerts (trip_id);
create index sos_alerts_raised_by_id_idx on public.sos_alerts (raised_by_id);
create index sos_alerts_handled_by_idx on public.sos_alerts (handled_by);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references public.trips (id),
  reporter_id uuid not null references public.users (id),
  reporter_type public.party_type not null,
  kind public.ticket_kind not null,
  description text not null,
  status public.ticket_status not null default 'open',
  assigned_to uuid references public.staff_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);
create index support_tickets_status_idx on public.support_tickets (status, created_at desc);
create index support_tickets_trip_id_idx on public.support_tickets (trip_id);
create index support_tickets_reporter_id_idx on public.support_tickets (reporter_id);
create index support_tickets_assigned_to_idx on public.support_tickets (assigned_to);

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id),
  author_type public.author_type not null,
  author_id uuid not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index support_messages_ticket_idx on public.support_messages (ticket_id, created_at);

-- Every staff action (FR-A-17). Rows can never be changed or deleted.
create table public.audit_log (
  id bigint generated always as identity primary key,
  staff_user_id uuid not null references public.staff_users (id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  ip_address inet,
  created_at timestamptz not null default now()
);
create index audit_log_staff_idx on public.audit_log (staff_user_id, created_at desc);
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id);

create function public.audit_log_is_append_only() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log rows cannot be changed or deleted';
end;
$$;
create trigger audit_log_no_update_or_delete
  before update or delete on public.audit_log
  for each row execute function public.audit_log_is_append_only();
create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function public.audit_log_is_append_only();

-- Values staff can tune without a new release.
create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.staff_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index settings_updated_by_idx on public.settings (updated_by);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'users', 'staff_users', 'ride_types', 'drivers', 'vehicles', 'trips', 'saved_places',
    'landmarks', 'zones', 'support_tickets', 'settings'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t
    );
  end loop;
end;
$$;
