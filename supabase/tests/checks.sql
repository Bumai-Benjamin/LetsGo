-- Checks run after the migrations are applied. Each block raises an error if a rule
-- the API depends on is broken.

-- Every table is locked: row level security on, and no access for the app roles.
do $$
declare
  open_tables text;
begin
  select string_agg(c.relname, ', ')
  into open_tables
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if open_tables is not null then
    raise exception 'Tables without row level security: %', open_tables;
  end if;

  if exists (
    select from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated')
  ) then
    raise exception 'The anon or authenticated role can still reach a table';
  end if;
end;
$$;

-- The launch tables all exist.
do $$
declare
  missing text;
begin
  select string_agg(t, ', ')
  into missing
  from unnest(array[
    'users', 'staff_users', 'riders', 'devices', 'ride_types', 'drivers', 'vehicles',
    'driver_documents', 'trips', 'trip_events', 'trip_offers', 'ratings', 'payments',
    'driver_subscriptions', 'trail_points', 'saved_places', 'landmarks', 'zones',
    'sos_alerts', 'support_tickets', 'support_messages', 'audit_log', 'settings'
  ]) as t
  where to_regclass('public.' || t) is null;
  if missing is not null then
    raise exception 'Missing tables: %', missing;
  end if;
end;
$$;

-- The action log refuses edits.
do $$
begin
  begin
    update public.audit_log set action = action;
    -- An update touching no rows does not fire a row trigger, so try a truncate too.
    truncate public.audit_log;
    raise exception 'audit_log accepted a truncate';
  exception
    when raise_exception then
      if sqlerrm not like '%cannot be changed or deleted%' then
        raise;
      end if;
  end;
end;
$$;

-- A trip can have only one accepted offer, and the zone check works.
do $$
declare
  rider uuid := gen_random_uuid();
  driver uuid := gen_random_uuid();
  ride_type uuid;
  trip uuid;
begin
  insert into auth.users (id) values (rider), (driver);
  insert into public.users (id, phone, first_name)
  values (rider, '+264811000001', 'Test rider'), (driver, '+264811000002', 'Test driver');
  insert into public.riders (user_id) values (rider);
  insert into public.drivers (user_id) values (driver);
  insert into public.ride_types
    (code, name, seats, base_fare_cents, per_km_cents, per_minute_cents, minimum_fare_cents)
  values ('test', 'Test', 4, 1000, 800, 100, 2500)
  returning id into ride_type;

  insert into public.trips (
    rider_id, ride_type_id, pickup, pickup_label, dropoff, dropoff_label,
    quoted_distance_m, quoted_duration_s, fare_cents, idempotency_key
  ) values (
    rider, ride_type,
    extensions.st_geogfromtext('SRID=4326;POINT(17.0832 -22.5609)'), 'Test pickup',
    extensions.st_geogfromtext('SRID=4326;POINT(17.0950 -22.5750)'), 'Test drop-off',
    2500, 420, 4500, 'test-1'
  ) returning id into trip;

  insert into public.trip_offers (trip_id, driver_id, pickup_eta_s, pickup_distance_m, expires_at, outcome)
  values (trip, driver, 120, 800, now() + interval '15 seconds', 'accepted');
  begin
    insert into public.trip_offers (trip_id, driver_id, pickup_eta_s, pickup_distance_m, expires_at, outcome)
    values (trip, driver, 120, 800, now() + interval '15 seconds', 'accepted');
    raise exception 'A second accepted offer was allowed';
  exception
    when unique_violation then null;
  end;

  insert into public.zones (name, area) values (
    'Test zone',
    extensions.st_geomfromtext(
      'MULTIPOLYGON(((17.0 -22.5, 17.2 -22.5, 17.2 -22.7, 17.0 -22.7, 17.0 -22.5)))', 4326
    )
  );
  if not exists (
    select from public.zones z, public.trips t
    where t.id = trip and extensions.st_contains(z.area, t.pickup::extensions.geometry)
  ) then
    raise exception 'Pickup inside the test zone was not found by the zone check';
  end if;

  -- Leave the database as it was.
  delete from public.trip_offers where trip_id = trip;
  delete from public.trips where id = trip;
  delete from public.zones where name = 'Test zone';
  delete from public.ride_types where id = ride_type;
  delete from public.drivers where user_id = driver;
  delete from public.riders where user_id = rider;
  delete from public.users where id in (rider, driver);
  delete from auth.users where id in (rider, driver);
end;
$$;
