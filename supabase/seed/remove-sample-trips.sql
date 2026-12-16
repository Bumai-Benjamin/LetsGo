-- Removes everything sample-trips.sql made, and the test bookings people made on those
-- trips. Real owners, routes and trips are untouched: only rows with ids starting
-- 5a3e0000 are sample rows.

begin;

create temporary table sample_departure_ids on commit drop as
select id from public.departures where owner_id::text like '5a3e0000-%';

create temporary table sample_booking_ids on commit drop as
select id from public.bookings where departure_id in (select id from sample_departure_ids);

update public.support_tickets set booking_id = null where booking_id in (select id from sample_booking_ids);
update public.sos_alerts set booking_id = null where booking_id in (select id from sample_booking_ids);
update public.sos_alerts set departure_id = null where departure_id in (select id from sample_departure_ids);
delete from public.ratings where booking_id in (select id from sample_booking_ids);
delete from public.booking_events where booking_id in (select id from sample_booking_ids);
delete from public.booking_passengers where booking_id in (select id from sample_booking_ids);
delete from public.refunds where payment_id in
  (select id from public.payments where booking_id in (select id from sample_booking_ids));
delete from public.payments where booking_id in (select id from sample_booking_ids);
update public.seats set booking_id = null, state = 'free', held_until = null
  where departure_id in (select id from sample_departure_ids);
delete from public.bookings where id in (select id from sample_booking_ids);
delete from public.seat_alerts where departure_id in (select id from sample_departure_ids);
delete from public.trail_points where departure_id in (select id from sample_departure_ids);
delete from public.departure_events where departure_id in (select id from sample_departure_ids);
delete from public.departures where id in (select id from sample_departure_ids);

delete from public.route_points where id::text like '5a3e0000-%';
delete from public.routes r where r.id::text like '5a3e0000-%'
  and not exists (select 1 from public.departures d where d.route_id = r.id)
  and not exists (select 1 from public.route_points p where p.route_id = r.id);
delete from public.vehicles where id::text like '5a3e0000-%';
delete from public.drivers where user_id::text like '5a3e0000-%';
delete from public.owners where user_id::text like '5a3e0000-%';
delete from public.riders where user_id::text like '5a3e0000-%';
delete from public.users where id::text like '5a3e0000-%';
delete from auth.users where id::text like '5a3e0000-%';

select count(*) as sample_rows_left from public.departures where owner_id::text like '5a3e0000-%';

commit;
