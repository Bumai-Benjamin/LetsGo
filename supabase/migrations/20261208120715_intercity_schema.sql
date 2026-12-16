-- LetsGo intercity schema (replaces the in-town ride tables)
--
-- LetsGo's first release is seat booking on fixed departures between towns. In-town rides
-- moved to the backlog (LG-105), so their tables go: ride types, trips, trip events, ride
-- offers, driver subscriptions, zones and the old driver, vehicle, document, payment,
-- rating, trail, SOS and support tables. Staging held test data only.
--
-- Kept as they were: users, staff_users, riders, devices, saved_places, landmarks,
-- audit_log and settings. Their rows survive.
--
-- Matches the Database Design doc (8 Dec 2026). trip_shares comes with trip sharing in
-- the first update after launch.

-- ---------------------------------------------------------------------------
-- Remove the in-town tables, functions and types
-- ---------------------------------------------------------------------------
drop table if exists
  public.support_messages, public.support_tickets, public.sos_alerts, public.trail_points,
  public.zones, public.driver_subscriptions, public.payments, public.ratings,
  public.trip_offers, public.trip_events, public.trips, public.driver_documents,
  public.vehicles, public.drivers, public.ride_types
  cascade;

drop function if exists public.create_trail_points_partition(date);

drop type if exists
  public.booking_type, public.trip_status, public.payment_kind, public.offer_outcome,
  public.driver_approval, public.subscription_state, public.payment_status,
  public.party_type, public.author_type, public.actor_type;

-- The devices table now tells the rider app from the owner and driver app.
alter type public.app_kind rename value 'driver' to 'owner';

-- ---------------------------------------------------------------------------
-- Enum types
-- ---------------------------------------------------------------------------
create type public.approval_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.owner_kind as enum ('person', 'business');
create type public.vehicle_kind as enum ('sedan', 'minibus', 'bus');
create type public.point_kind as enum ('pickup', 'dropoff', 'stop');
create type public.departure_status as enum (
  'scheduled', 'sales_closed', 'boarding', 'on_the_road', 'arrived', 'cancelled'
);
create type public.seat_state as enum ('free', 'held', 'booked', 'off_sale');
create type public.booking_status as enum (
  'held', 'booked', 'boarded', 'completed', 'cancelled', 'no_show', 'refunded', 'released'
);
create type public.stop_type as enum ('point', 'door');
create type public.actor_type as enum ('rider', 'owner', 'driver', 'staff', 'system');
create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'refunded');
create type public.refund_reason as enum ('departure_cancelled', 'paid_after_hold', 'staff_decision');
create type public.refund_status as enum ('pending', 'succeeded', 'failed');
create type public.payout_status as enum ('pending', 'paid', 'failed');
create type public.party_type as enum ('rider', 'owner', 'driver');
create type public.author_type as enum ('rider', 'owner', 'driver', 'staff');

-- ---------------------------------------------------------------------------
-- Owners, drivers and vehicles
-- ---------------------------------------------------------------------------

-- Vehicle owners post departures and receive weekly payouts. An owner who drives also
-- has a drivers row pointing at themselves.
create table public.owners (
  user_id uuid primary key references public.users (id),
  kind public.owner_kind not null default 'person',
  business_name text,
  approval_status public.approval_status not null default 'pending',
  rejection_reason text,
  approved_by uuid references public.staff_users (id),
  approved_at timestamptz,
  bank_name text,
  bank_account_ref text,
  rating_avg numeric(3, 2),
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint owners_business_name check (kind = 'person' or business_name is not null)
);
create index owners_approval_status_idx on public.owners (approval_status);
create index owners_approved_by_idx on public.owners (approved_by);

create table public.drivers (
  user_id uuid primary key references public.users (id),
  owner_id uuid not null references public.owners (user_id),
  approval_status public.approval_status not null default 'pending',
  rejection_reason text,
  approved_by uuid references public.staff_users (id),
  approved_at timestamptz,
  rating_avg numeric(3, 2),
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index drivers_owner_id_idx on public.drivers (owner_id);
create index drivers_approval_status_idx on public.drivers (approval_status);
create index drivers_approved_by_idx on public.drivers (approved_by);

-- What riders see as the seat map. grid.rows lists each row from the front: a number is
-- a seat, "D" the driver, "A" the aisle and null an empty space.
create table public.seat_layouts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  kind public.vehicle_kind not null,
  seat_count smallint not null check (seat_count > 0),
  grid jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners (user_id),
  seat_layout_id uuid not null references public.seat_layouts (id),
  make text not null,
  model text not null,
  colour text not null,
  year smallint not null check (year between 1980 and 2100),
  plate text not null unique,
  off_sale_seats smallint[] not null default '{}',
  luggage_note text,
  status public.vehicle_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vehicles_owner_id_idx on public.vehicles (owner_id);
create index vehicles_seat_layout_id_idx on public.vehicles (seat_layout_id);

-- A new upload of the same document is a new row; the latest approved row counts.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners (user_id),
  driver_id uuid references public.drivers (user_id),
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
create index documents_owner_id_idx on public.documents (owner_id, doc_type, created_at desc);
create index documents_driver_id_idx on public.documents (driver_id);
create index documents_vehicle_id_idx on public.documents (vehicle_id);
create index documents_reviewed_by_idx on public.documents (reviewed_by);
create index documents_expiry_idx on public.documents (expires_on) where review_status = 'approved';

-- ---------------------------------------------------------------------------
-- Routes and departures
-- ---------------------------------------------------------------------------
create table public.towns (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  region text,
  location extensions.geography(Point, 4326) not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One route per direction, because pickup points and stops differ by direction.
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  from_town_id uuid not null references public.towns (id),
  to_town_id uuid not null references public.towns (id),
  distance_m integer not null check (distance_m > 0),
  duration_s integer not null check (duration_s > 0),
  path extensions.geography(LineString, 4326),
  active boolean not null default true,
  updated_by uuid references public.staff_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint routes_one_per_direction unique (from_town_id, to_town_id),
  constraint routes_two_towns check (from_town_id <> to_town_id)
);
create index routes_to_town_id_idx on public.routes (to_town_id);
create index routes_updated_by_idx on public.routes (updated_by);

create table public.route_points (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.routes (id),
  kind public.point_kind not null,
  name text not null,
  location extensions.geography(Point, 4326) not null,
  minutes_from_start smallint check (minutes_from_start >= 0),
  sort_order smallint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index route_points_route_idx on public.route_points (route_id, sort_order);

-- A repeating departure (FR-D-23). A nightly job creates departures from it.
create table public.departure_series (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners (user_id),
  route_id uuid not null references public.routes (id),
  vehicle_id uuid not null references public.vehicles (id),
  driver_id uuid references public.drivers (user_id),
  days_of_week smallint[] not null,
  departs_at_time time not null,
  starts_on date not null,
  ends_on date not null,
  seat_price_cents integer not null check (seat_price_cents > 0),
  door_to_door boolean not null default false,
  pickup_point_id uuid not null references public.route_points (id),
  dropoff_point_id uuid not null references public.route_points (id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint departure_series_days check (
    cardinality(days_of_week) > 0 and days_of_week <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  ),
  constraint departure_series_dates check (ends_on >= starts_on)
);
create index departure_series_owner_id_idx on public.departure_series (owner_id);
create index departure_series_route_id_idx on public.departure_series (route_id);
create index departure_series_vehicle_id_idx on public.departure_series (vehicle_id);
create index departure_series_driver_id_idx on public.departure_series (driver_id);
create index departure_series_pickup_point_id_idx on public.departure_series (pickup_point_id);
create index departure_series_dropoff_point_id_idx on public.departure_series (dropoff_point_id);
create index departure_series_active_idx on public.departure_series (ends_on) where active;

create table public.departures (
  id uuid primary key default gen_random_uuid(),
  series_id uuid references public.departure_series (id),
  owner_id uuid not null references public.owners (user_id),
  route_id uuid not null references public.routes (id),
  vehicle_id uuid not null references public.vehicles (id),
  driver_id uuid references public.drivers (user_id),
  pickup_point_id uuid not null references public.route_points (id),
  dropoff_point_id uuid not null references public.route_points (id),
  departs_at timestamptz not null,
  arrives_at timestamptz not null,
  seat_price_cents integer not null check (seat_price_cents > 0),
  door_to_door boolean not null default false,
  seat_count smallint not null check (seat_count > 0),
  seats_left smallint not null,
  status public.departure_status not null default 'scheduled',
  sales_stopped_at timestamptz,
  delay_minutes smallint not null default 0 check (delay_minutes >= 0),
  delay_reason text,
  left_at timestamptz,
  arrived_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by public.actor_type,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint departures_times check (arrives_at > departs_at),
  constraint departures_seats_left check (seats_left between 0 and seat_count),
  constraint departures_cancelled check ((status = 'cancelled') = (cancelled_at is not null))
);
-- Departure search by route and date (FR-R-24).
create index departures_search_idx on public.departures (route_id, departs_at)
  where status = 'scheduled';
create index departures_owner_idx on public.departures (owner_id, departs_at);
create index departures_driver_idx on public.departures (driver_id, departs_at);
create index departures_departs_at_idx on public.departures (departs_at);
create index departures_series_id_idx on public.departures (series_id);
create index departures_vehicle_id_idx on public.departures (vehicle_id);
create index departures_pickup_point_id_idx on public.departures (pickup_point_id);
create index departures_dropoff_point_id_idx on public.departures (dropoff_point_id);

create table public.departure_stops (
  departure_id uuid not null references public.departures (id) on delete cascade,
  route_point_id uuid not null references public.route_points (id),
  planned_at timestamptz not null,
  reached_at timestamptz,
  primary key (departure_id, route_point_id)
);
create index departure_stops_route_point_id_idx on public.departure_stops (route_point_id);

create table public.departure_events (
  id bigint generated always as identity primary key,
  departure_id uuid not null references public.departures (id),
  from_status public.departure_status,
  to_status public.departure_status not null,
  actor_type public.actor_type not null,
  actor_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
create index departure_events_departure_idx on public.departure_events (departure_id, created_at);

-- ---------------------------------------------------------------------------
-- Payouts, bookings and seats
-- ---------------------------------------------------------------------------

-- One payout per owner per week: deposits kept less LetsGo's commission (FR-A-22).
create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners (user_id),
  period_start date not null,
  period_end date not null,
  booking_count integer not null default 0 check (booking_count >= 0),
  deposits_cents integer not null check (deposits_cents >= 0),
  commission_cents integer not null check (commission_cents >= 0),
  payout_cents integer not null check (payout_cents >= 0),
  status public.payout_status not null default 'pending',
  bank_ref text,
  paid_by uuid references public.staff_users (id),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  constraint payouts_one_per_week unique (owner_id, period_start),
  constraint payouts_period check (period_end >= period_start),
  constraint payouts_sum check (payout_cents = deposits_cents - commission_cents),
  constraint payouts_paid check ((status = 'paid') = (paid_at is not null))
);
create index payouts_status_idx on public.payouts (status, period_start);
create index payouts_paid_by_idx on public.payouts (paid_by);

-- Each booking stores its own prices and rates, so later rate changes never change it.
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique check (reference ~ '^LG-[0-9A-Z]{4,8}$'),
  rider_id uuid not null references public.riders (user_id),
  departure_id uuid not null references public.departures (id),
  status public.booking_status not null default 'held',
  held_until timestamptz,
  pickup_type public.stop_type not null default 'point',
  pickup_location extensions.geography(Point, 4326),
  pickup_address text,
  dropoff_type public.stop_type not null default 'point',
  dropoff_location extensions.geography(Point, 4326),
  dropoff_address text,
  bags smallint not null check (bags >= 0),
  parcels smallint not null check (parcels >= 0),
  seat_count smallint not null check (seat_count > 0),
  fare_cents integer not null check (fare_cents >= 0),
  door_fee_cents integer not null default 0 check (door_fee_cents >= 0),
  extra_fee_cents integer not null default 0 check (extra_fee_cents >= 0),
  deposit_rate numeric(5, 4) not null check (deposit_rate between 0 and 1),
  commission_rate numeric(5, 4) not null check (commission_rate between 0 and 1),
  deposit_cents integer not null check (deposit_cents >= 0),
  commission_cents integer not null check (commission_cents >= 0),
  balance_cents integer not null check (balance_cents >= 0),
  cash_collected_cents integer check (cash_collected_cents >= 0),
  cash_confirmed_at timestamptz,
  ticket_signature text,
  payout_id uuid references public.payouts (id),
  idempotency_key text not null,
  booked_at timestamptz,
  boarded_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by public.actor_type,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_one_per_request unique (rider_id, idempotency_key),
  constraint bookings_commission check (commission_cents <= deposit_cents),
  constraint bookings_held check (status <> 'held' or held_until is not null),
  constraint bookings_door_pickup check (
    pickup_type = 'point' or (pickup_location is not null and pickup_address is not null)
  ),
  constraint bookings_door_dropoff check (
    dropoff_type = 'point' or (dropoff_location is not null and dropoff_address is not null)
  )
);
create index bookings_rider_idx on public.bookings (rider_id, created_at desc);
create index bookings_departure_idx on public.bookings (departure_id, status);
create index bookings_payout_id_idx on public.bookings (payout_id);
create index bookings_awaiting_payout_idx on public.bookings (departure_id) where payout_id is null;

-- One row per seat of each departure. Holding seats locks these rows (select ... for
-- update), checks each is free and marks them held in one transaction (FR-P-17).
create table public.seats (
  departure_id uuid not null references public.departures (id) on delete cascade,
  seat_number smallint not null check (seat_number > 0),
  state public.seat_state not null default 'free',
  booking_id uuid references public.bookings (id),
  held_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (departure_id, seat_number),
  constraint seats_booking check ((state in ('held', 'booked')) = (booking_id is not null)),
  constraint seats_hold check ((state = 'held') = (held_until is not null))
);
create index seats_booking_id_idx on public.seats (booking_id);
create index seats_held_idx on public.seats (held_until) where state = 'held';

-- departures.seats_left always equals the free seats, for fast search.
create function public.sync_seats_left() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  dep uuid := coalesce(new.departure_id, old.departure_id);
begin
  update public.departures d
  set seats_left = (
    select count(*) from public.seats s where s.departure_id = dep and s.state = 'free'
  )
  where d.id = dep;
  return null;
end;
$$;
create trigger seats_sync_seats_left
  after insert or update of state or delete on public.seats
  for each row execute function public.sync_seats_left();

-- Everyone travelling on a booking, one row per seat. released_at is set when the
-- booking is cancelled or released, which frees the seat for another rider.
create table public.booking_passengers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  departure_id uuid not null,
  seat_number smallint not null,
  name text not null,
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  is_rider boolean not null default false,
  ticket_sent_at timestamptz,
  boarded_at timestamptz,
  no_show_at timestamptz,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (departure_id, seat_number) references public.seats (departure_id, seat_number),
  constraint booking_passengers_phone check (is_rider or phone is not null),
  constraint booking_passengers_one_outcome check (boarded_at is null or no_show_at is null)
);
create unique index booking_passengers_one_per_seat
  on public.booking_passengers (departure_id, seat_number) where released_at is null;
create index booking_passengers_booking_idx on public.booking_passengers (booking_id);

create table public.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id),
  from_status public.booking_status,
  to_status public.booking_status not null,
  actor_type public.actor_type not null,
  actor_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
create index booking_events_booking_idx on public.booking_events (booking_id, created_at);

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  rater public.rater_type not null,
  stars smallint not null check (stars between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  constraint ratings_one_each unique (booking_id, rater)
);

-- "Tell me when a seat opens" on a full departure (FR-R-27).
create table public.seat_alerts (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.riders (user_id),
  departure_id uuid not null references public.departures (id),
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint seat_alerts_one_each unique (rider_id, departure_id)
);
create index seat_alerts_departure_idx on public.seat_alerts (departure_id) where notified_at is null;

-- ---------------------------------------------------------------------------
-- Payments and refunds (deposits only; balances are cash and live on bookings)
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  amount_cents integer not null check (amount_cents > 0),
  status public.payment_status not null default 'pending',
  provider text not null,
  provider_ref text unique,
  idempotency_key text not null unique,
  failure_reason text,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index payments_booking_idx on public.payments (booking_id);
create index payments_created_idx on public.payments (created_at desc);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id),
  amount_cents integer not null check (amount_cents > 0),
  reason public.refund_reason not null,
  status public.refund_status not null default 'pending',
  provider_ref text,
  requested_by uuid references public.staff_users (id),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index refunds_payment_id_idx on public.refunds (payment_id);
create index refunds_requested_by_idx on public.refunds (requested_by);

-- ---------------------------------------------------------------------------
-- GPS trails and places
-- ---------------------------------------------------------------------------

-- GPS points, split by month. After 12 months departure_id and driver_id are cleared
-- (NFR-12), and old months can be dropped whole.
create table public.trail_points (
  id bigint generated by default as identity,
  departure_id uuid references public.departures (id),
  driver_id uuid references public.drivers (user_id),
  recorded_at timestamptz not null,
  location extensions.geography(Point, 4326) not null,
  speed_mps real,
  heading smallint check (heading between 0 and 359),
  accuracy_m real,
  primary key (id, recorded_at)
) partition by range (recorded_at);
create index trail_points_departure_idx on public.trail_points (departure_id, recorded_at);
create index trail_points_driver_idx on public.trail_points (driver_id, recorded_at);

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
from generate_series('2026-12-01'::date, '2027-12-01'::date, interval '1 month') as m;

-- Catches any point outside the prepared months so a late partition never loses data.
create table public.trail_points_default partition of public.trail_points default;

alter table public.landmarks add column town_id uuid references public.towns (id);
create index landmarks_town_id_idx on public.landmarks (town_id);

-- ---------------------------------------------------------------------------
-- Safety and support
-- ---------------------------------------------------------------------------
create table public.sos_alerts (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid references public.departures (id),
  booking_id uuid references public.bookings (id),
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
create index sos_alerts_departure_id_idx on public.sos_alerts (departure_id);
create index sos_alerts_booking_id_idx on public.sos_alerts (booking_id);
create index sos_alerts_raised_by_id_idx on public.sos_alerts (raised_by_id);
create index sos_alerts_handled_by_idx on public.sos_alerts (handled_by);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id),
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
create index support_tickets_booking_id_idx on public.support_tickets (booking_id);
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

-- ---------------------------------------------------------------------------
-- updated_at triggers for the new tables
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'owners', 'drivers', 'seat_layouts', 'vehicles', 'towns', 'routes', 'route_points',
    'departure_series', 'departures', 'seats', 'bookings', 'support_tickets'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lock down: only the LetsGo API reaches these tables
-- ---------------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end;
$$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, authenticated, public;

-- Owner, driver and vehicle papers. The old driver-documents bucket is no longer used.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;
