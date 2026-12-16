-- Sample trips for trying the apps on staging before owners post real ones.
--
-- Adds 8 sample owners with their vehicles, 10 routes from Windhoek and back, and the
-- next 14 days of departures, matching the rider app's preview mode. Seats shown as taken
-- in the designs are kept off sale. Running it again only adds the days that are missing,
-- so it can be re-run to top up the next two weeks.
--
-- Remove everything it made with remove-sample-trips.sql. Every row it creates has an id
-- starting 5a3e0000, which is how the removal script finds them and nothing else.
-- Never run on production.

begin;

create temporary table sample_owners (n int, first_name text, last_name text, rating numeric) on commit drop;
insert into sample_owners values
  (1, 'Selma', 'Haufiku', 4.7), (2, 'Petrus', 'Nghipandulwa', 4.8), (3, 'Johannes', 'Kandjii', 4.9),
  (4, 'Anna', 'Muller', 4.6), (5, 'Ruusa', 'Shikongo', 4.5), (6, 'Ester', 'Iipinge', 4.7),
  (7, 'Josef', 'Kambonde', 4.6), (8, 'Maria', 'Garises', 4.9);

create temporary table sample_vehicles (
  n int, owner_n int, layout text, make text, model text, colour text, plate text
) on commit drop;
insert into sample_vehicles values
  (1, 1, 'quantum_14', 'Toyota', 'Quantum', 'White', 'N 2290 W'),
  (2, 2, 'quantum_14', 'Toyota', 'Quantum', 'White', 'N 4567 W'),
  (3, 3, 'sedan_4', 'Toyota', 'Corolla', 'Silver', 'N 12345 W'),
  (4, 4, 'sedan_4', 'VW', 'Polo', 'Red', 'N 7781 W'),
  (5, 5, 'quantum_14', 'Toyota', 'Quantum', 'White', 'N 3318 W'),
  (6, 5, 'quantum_14', 'Toyota', 'Quantum', 'White', 'N 3320 W'),
  (7, 6, 'quantum_14', 'Toyota', 'Quantum', 'White', 'N 2295 W'),
  (8, 7, 'quantum_14', 'Toyota', 'Quantum', 'White', 'N 7740 W'),
  (9, 7, 'quantum_14', 'Toyota', 'Quantum', 'White', 'N 7731 W'),
  (10, 8, 'sedan_4', 'Toyota', 'Corolla', 'Grey', 'N 1550 W'),
  (11, 8, 'quantum_14', 'Toyota', 'Quantum', 'White', 'N 1561 W');

-- Routes from Windhoek; each also runs back. closed_out and closed_back are weekdays
-- (0 Sunday) with no trips.
create temporary table sample_routes (
  n int, to_town text, minutes int, km int, closed_out int, closed_back int
) on commit drop;
insert into sample_routes values
  (1, 'Swakopmund', 270, 356, 0, 1),
  (2, 'Walvis Bay', 300, 390, null, null),
  (3, 'Oshakati', 450, 710, null, null),
  (4, 'Rundu', 450, 700, null, null),
  (5, 'Keetmanshoop', 330, 500, null, null);

-- Stops on the way out, as minutes after leaving Windhoek and minutes waiting.
create temporary table sample_stops (route_n int, name text, lat float8, lng float8, at int, wait int) on commit drop;
insert into sample_stops values
  (1, 'Okahandja', -21.9833, 16.9167, 60, 5), (1, 'Karibib', -21.9333, 15.8500, 150, 15),
  (2, 'Okahandja', -21.9833, 16.9167, 60, 5), (2, 'Karibib', -21.9333, 15.8500, 150, 15),
  (2, 'Swakopmund', -22.6784, 14.5266, 265, 5),
  (3, 'Okahandja', -21.9833, 16.9167, 60, 5), (3, 'Otjiwarongo', -20.4637, 16.6477, 180, 15),
  (3, 'Tsumeb', -19.2500, 17.7167, 300, 10), (3, 'Ondangwa', -17.9167, 15.9500, 420, 5),
  (4, 'Okahandja', -21.9833, 16.9167, 60, 5), (4, 'Otjiwarongo', -20.4637, 16.6477, 180, 15),
  (4, 'Grootfontein', -19.5667, 18.1167, 300, 10),
  (5, 'Rehoboth', -23.3167, 17.0833, 60, 5), (5, 'Mariental', -24.6333, 17.9667, 180, 15);

-- Departures out of Windhoek; the trip back leaves 7 hours later from the town centre.
-- taken: seats kept off sale, as in the designs (on the way back, fewer).
create temporary table sample_templates (
  route_n int, leaves time, minutes int, price_cents int, vehicle_n int,
  pickup text, door_to_door boolean, taken int[]
) on commit drop;
insert into sample_templates values
  (1, '06:00', null, 28000, 1, 'Wernhil Park', true, array[1,2,3,4,5,6,7,8,9,10,11,12,13,14]),
  (1, '07:00', null, 28000, 2, 'Wernhil Park', true, array[1,2,3,4,8,9,10,12]),
  (1, '08:30', 240, 35000, 3, 'Maerua Mall', true, array[2,3,4]),
  (1, '10:00', 255, 32000, 4, 'Katutura', false, array[]::int[]),
  (2, '08:00', null, 30000, 5, 'Wernhil Park', true, array[1,2,5,6,9,10]),
  (2, '14:00', null, 30000, 6, 'Wernhil Park', true, array[3,4]),
  (3, '05:30', null, 30000, 7, 'Wernhil Park', true, array[1,2,3,4,5,6,7,8,9,10]),
  (3, '14:00', null, 32000, 8, 'Wernhil Park', true, array[1,3,6,9]),
  (4, '06:00', null, 38000, 9, 'Wernhil Park', true, array[1,2,3,4,6,7,8]),
  (5, '07:30', null, 33000, 10, 'Wernhil Park', true, array[1,2]),
  (5, '13:30', null, 33000, 11, 'Wernhil Park', true, array[2,3,7]);

create temporary table windhoek_points (name text, lat float8, lng float8) on commit drop;
insert into windhoek_points values
  ('Wernhil Park', -22.5679, 17.0794), ('Maerua Mall', -22.5866, 17.0905), ('Katutura', -22.5195, 17.0570);

-- The ids: 5a3e0000-0000-4000-80xx-..., so the removal script finds exactly these rows.
create or replace function pg_temp.sample_id(kind int, n bigint) returns uuid language sql immutable as $$
  select ('5a3e0000-0000-4000-80' || lpad(kind::text, 2, '0') || '-' || lpad(n::text, 12, '0'))::uuid
$$;
create or replace function pg_temp.sample_point_id(route_id uuid, name text, kind text) returns uuid language sql immutable as $$
  select ('5a3e0000-0000-4000-8003-' || substr(md5(route_id::text || kind || name), 1, 12))::uuid
$$;

-- Owners: made-up people, with placeholder numbers (+264 81 000 00xx).
insert into auth.users (id)
select pg_temp.sample_id(0, n) from sample_owners
on conflict (id) do nothing;

insert into public.users (id, phone, first_name, last_name)
select pg_temp.sample_id(0, n), '+2648100000' || lpad(n::text, 2, '0'), first_name, last_name
from sample_owners
on conflict (id) do nothing;

insert into public.owners (user_id, approval_status, approved_at, rating_avg, rating_count)
select pg_temp.sample_id(0, n), 'approved', now(), rating, 40 from sample_owners
on conflict (user_id) do nothing;

insert into public.vehicles (id, owner_id, seat_layout_id, make, model, colour, year, plate, status)
select pg_temp.sample_id(1, v.n), pg_temp.sample_id(0, v.owner_n), sl.id, v.make, v.model, v.colour, 2021, v.plate, 'approved'
from sample_vehicles v join public.seat_layouts sl on sl.code = v.layout
on conflict (id) do nothing;

-- Each route both ways: direction 1 out of Windhoek, 2 back.
create temporary table sample_legs on commit drop as
select r.n as route_n, dir, pg_temp.sample_id(2, r.n * 10 + dir) as id,
  case dir when 1 then w.id else t.id end as from_town_id,
  case dir when 1 then t.id else w.id end as to_town_id,
  case dir when 1 then t.name else 'Windhoek' end as to_name,
  case dir when 1 then 'Windhoek' else t.name end as from_name,
  r.minutes, r.km, case dir when 1 then r.closed_out else r.closed_back end as closed
from sample_routes r
cross join (values (1), (2)) as d(dir)
join public.towns t on t.name = r.to_town
join public.towns w on w.name = 'Windhoek';

insert into public.routes (id, from_town_id, to_town_id, distance_m, duration_s)
select id, from_town_id, to_town_id, km * 1000, minutes * 60 from sample_legs
on conflict do nothing;

-- If staff already made one of these routes, the sample points and trips go on theirs.
update sample_legs l set id = r.id
from public.routes r
where r.from_town_id = l.from_town_id and r.to_town_id = l.to_town_id;

-- Pickup and drop-off points: in Windhoek at the named places, elsewhere the town centre.
create temporary table sample_points on commit drop as
select l.route_n, l.dir, l.id as route_id, 'pickup'::text as kind, p.name,
  case when l.dir = 1 then wp.lat else extensions.st_y(ft.location::extensions.geometry) end as lat,
  case when l.dir = 1 then wp.lng else extensions.st_x(ft.location::extensions.geometry) end as lng,
  0 as at, 0 as wait
from sample_legs l
join public.towns ft on ft.id = l.from_town_id
join (select distinct route_n, pickup as name from sample_templates) p
  on p.route_n = l.route_n and l.dir = 1
join windhoek_points wp on wp.name = p.name
union all
select l.route_n, l.dir, l.id, 'pickup', 'Town centre',
  extensions.st_y(ft.location::extensions.geometry), extensions.st_x(ft.location::extensions.geometry), 0, 0
from sample_legs l join public.towns ft on ft.id = l.from_town_id
where l.dir = 2
union all
select l.route_n, l.dir, l.id, 'dropoff',
  case l.dir when 1 then 'Town centre' else 'Wernhil Park' end,
  case l.dir when 1 then extensions.st_y(tt.location::extensions.geometry) else -22.5679 end,
  case l.dir when 1 then extensions.st_x(tt.location::extensions.geometry) else 17.0794 end,
  l.minutes, 0
from sample_legs l join public.towns tt on tt.id = l.to_town_id
union all
select l.route_n, l.dir, l.id, 'stop', s.name, s.lat, s.lng,
  case l.dir when 1 then s.at else l.minutes - s.at end, s.wait
from sample_legs l join sample_stops s on s.route_n = l.route_n;

insert into public.route_points (id, route_id, kind, name, location, minutes_from_start, sort_order, wait_minutes)
select pg_temp.sample_point_id(route_id, name, kind), route_id, kind::public.point_kind, name,
  extensions.st_point(lng, lat, 4326)::extensions.geography, at,
  case kind when 'pickup' then 0 when 'dropoff' then 99 else 1 end, wait
from sample_points
on conflict (id) do nothing;

-- The next 14 days of departures, in Windhoek time, skipping days that already have them.
create temporary table sample_departures on commit drop as
select t.*, l.dir, l.id as route_id, l.closed, l.minutes as route_minutes,
  day, ((day + case l.dir when 1 then t.leaves else t.leaves + interval '7 hours' end)::timestamp
    at time zone 'Africa/Windhoek') as departs_at
from sample_templates t
join sample_legs l on l.route_n = t.route_n
cross join lateral (
  select ((now() at time zone 'Africa/Windhoek')::date + offs) as day
  from generate_series(0, 13) as offs
) days;

insert into public.departures (
  owner_id, route_id, vehicle_id, pickup_point_id, dropoff_point_id, departs_at, arrives_at,
  seat_price_cents, door_to_door, seat_count, seats_left)
select pg_temp.sample_id(0, v.owner_n), d.route_id, pg_temp.sample_id(1, v.n),
  pg_temp.sample_point_id(d.route_id, case d.dir when 1 then d.pickup else 'Town centre' end, 'pickup'),
  pg_temp.sample_point_id(d.route_id, case d.dir when 1 then 'Town centre' else 'Wernhil Park' end, 'dropoff'),
  d.departs_at, d.departs_at + make_interval(mins => coalesce(d.minutes, d.route_minutes)),
  d.price_cents, d.door_to_door, sl.seat_count, sl.seat_count
from sample_departures d
join sample_vehicles v on v.n = d.vehicle_n
join public.seat_layouts sl on sl.code = v.layout
where d.departs_at > now() + interval '1 hour'
  and (d.closed is null or extract(dow from d.day) <> d.closed)
  and not exists (
    select 1 from public.departures x
    where x.vehicle_id = pg_temp.sample_id(1, v.n) and x.departs_at = d.departs_at);

-- Seats for the new departures; the designs' taken seats are kept off sale.
insert into public.seats (departure_id, seat_number, state)
select dep.id, seat,
  case when seat = any(case d.dir when 1 then d.taken
    else array(select s from unnest(d.taken) s where s % 3 <> 0) end)
  then 'off_sale'::public.seat_state else 'free'::public.seat_state end
from public.departures dep
join sample_departures d on d.route_id = dep.route_id and d.departs_at = dep.departs_at
  and pg_temp.sample_id(1, d.vehicle_n) = dep.vehicle_id
cross join generate_series(1, dep.seat_count) as seat
where not exists (select 1 from public.seats s where s.departure_id = dep.id);

insert into public.departure_stops (departure_id, route_point_id, planned_at)
select dep.id, rp.id, dep.departs_at + make_interval(mins => rp.minutes_from_start)
from public.departures dep
join public.route_points rp on rp.route_id = dep.route_id and rp.kind = 'stop'
  and rp.id::text like '5a3e0000-%'
where dep.owner_id::text like '5a3e0000-%'
on conflict do nothing;

select count(*) as sample_departures_on_sale
from public.departures
where owner_id::text like '5a3e0000-%' and departs_at > now();

commit;
