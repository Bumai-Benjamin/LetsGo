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

-- The launch tables all exist, and the in-town tables are gone.
do $$
declare
  missing text;
  leftover text;
begin
  select string_agg(t, ', ')
  into missing
  from unnest(array[
    'users', 'staff_users', 'riders', 'devices', 'saved_places', 'owners', 'drivers',
    'seat_layouts', 'vehicles', 'documents', 'towns', 'routes', 'route_points',
    'departure_series', 'departures', 'departure_stops', 'departure_events', 'seats',
    'bookings', 'booking_passengers', 'booking_events', 'ratings', 'seat_alerts',
    'payments', 'refunds', 'payouts', 'trail_points', 'landmarks', 'sos_alerts',
    'support_tickets', 'support_messages', 'audit_log', 'settings'
  ]) as t
  where to_regclass('public.' || t) is null;
  if missing is not null then
    raise exception 'Missing tables: %', missing;
  end if;

  select string_agg(t, ', ')
  into leftover
  from unnest(array['trips', 'trip_events', 'trip_offers', 'ride_types', 'zones',
                    'driver_subscriptions', 'driver_documents']) as t
  where to_regclass('public.' || t) is not null;
  if leftover is not null then
    raise exception 'In-town tables still present: %', leftover;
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

-- Seats: a seat can be held only once, seats_left follows the free seats, and the
-- booking money rules hold.
do $$
declare
  rider uuid := gen_random_uuid();
  owner uuid := gen_random_uuid();
  layout uuid;
  vehicle uuid;
  from_town uuid;
  to_town uuid;
  route uuid;
  pickup uuid;
  dropoff uuid;
  dep uuid;
  booking uuid;
  other uuid;
  left_now smallint;
begin
  insert into auth.users (id) values (rider), (owner);
  insert into public.users (id, phone, first_name)
  values (rider, '+264811000001', 'Test rider'), (owner, '+264811000002', 'Test owner');
  insert into public.riders (user_id) values (rider);
  insert into public.owners (user_id, approval_status) values (owner, 'approved');
  insert into public.drivers (user_id, owner_id, approval_status) values (owner, owner, 'approved');
  select id into layout from public.seat_layouts where code = 'quantum_14';
  insert into public.vehicles (owner_id, seat_layout_id, make, model, colour, year, plate, status)
  values (owner, layout, 'Toyota', 'Quantum', 'White', 2021, 'TEST 1 W', 'approved')
  returning id into vehicle;
  select id into from_town from public.towns where name = 'Windhoek';
  select id into to_town from public.towns where name = 'Swakopmund';
  insert into public.routes (from_town_id, to_town_id, distance_m, duration_s)
  values (from_town, to_town, 355000, 14400) returning id into route;
  insert into public.route_points (route_id, kind, name, location)
  values (route, 'pickup', 'Test pickup', extensions.st_geogfromtext('SRID=4326;POINT(17.0790 -22.5680)'))
  returning id into pickup;
  insert into public.route_points (route_id, kind, name, location)
  values (route, 'dropoff', 'Test drop-off', extensions.st_geogfromtext('SRID=4326;POINT(14.5266 -22.6784)'))
  returning id into dropoff;
  insert into public.departures (
    owner_id, route_id, vehicle_id, driver_id, pickup_point_id, dropoff_point_id,
    departs_at, arrives_at, seat_price_cents, seat_count, seats_left
  ) values (
    owner, route, vehicle, owner, pickup, dropoff,
    now() + interval '1 day', now() + interval '1 day 4 hours', 28000, 14, 14
  ) returning id into dep;
  insert into public.seats (departure_id, seat_number)
  select dep, n from generate_series(1, 14) as n;

  select seats_left into left_now from public.departures where id = dep;
  if left_now <> 14 then
    raise exception 'seats_left is % after adding 14 free seats', left_now;
  end if;

  insert into public.bookings (
    reference, rider_id, departure_id, held_until, bags, parcels, seat_count, fare_cents,
    deposit_rate, commission_rate, deposit_cents, commission_cents, balance_cents,
    idempotency_key
  ) values (
    'LG-TEST1', rider, dep, now() + interval '10 minutes', 2, 1, 2, 56000,
    0.25, 0.10, 14000, 5600, 42000, 'test-1'
  ) returning id into booking;
  update public.seats set state = 'held', booking_id = booking, held_until = now() + interval '10 minutes'
  where departure_id = dep and seat_number in (6, 7);

  select seats_left into left_now from public.departures where id = dep;
  if left_now <> 12 then
    raise exception 'seats_left is % after holding 2 seats', left_now;
  end if;

  insert into public.booking_passengers (booking_id, departure_id, seat_number, name, is_rider)
  values (booking, dep, 6, 'Test rider', true);
  begin
    insert into public.bookings (
      reference, rider_id, departure_id, held_until, bags, parcels, seat_count, fare_cents,
      deposit_rate, commission_rate, deposit_cents, commission_cents, balance_cents,
      idempotency_key
    ) values (
      'LG-TEST2', rider, dep, now() + interval '10 minutes', 0, 0, 1, 28000,
      0.25, 0.10, 7000, 2800, 21000, 'test-2'
    ) returning id into other;
    insert into public.booking_passengers (booking_id, departure_id, seat_number, name, phone)
    values (other, dep, 6, 'Someone else', '+264811000003');
    raise exception 'A second passenger was allowed on seat 6';
  exception
    when unique_violation then null;
  end;

  begin
    update public.seats set state = 'held' where departure_id = dep and seat_number = 8;
    raise exception 'A held seat without a booking was allowed';
  exception
    when check_violation then null;
  end;

  begin
    update public.bookings set commission_cents = 20000 where id = booking;
    raise exception 'Commission above the deposit was allowed';
  exception
    when check_violation then null;
  end;

  -- Leave the database as it was.
  delete from public.booking_passengers where booking_id = booking;
  update public.seats set state = 'free', booking_id = null, held_until = null where departure_id = dep;
  delete from public.bookings where departure_id = dep;
  delete from public.departures where id = dep;
  delete from public.route_points where route_id = route;
  delete from public.routes where id = route;
  delete from public.vehicles where id = vehicle;
  delete from public.drivers where user_id = owner;
  delete from public.owners where user_id = owner;
  delete from public.riders where user_id = rider;
  delete from public.users where id in (rider, owner);
  delete from auth.users where id in (rider, owner);
end;
$$;
