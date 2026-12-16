-- Settings and reference data for intercity seat booking.
--
-- The deposit, commission and payout day are working figures until management confirms
-- them (SRS OI-5, OI-6, OI-11). Staff change every value here in the admin dashboard.

delete from public.settings where key like 'matching.%';

insert into public.settings (key, value)
values
  ('booking.deposit_rate', '0.25'),
  ('booking.commission_rate', '0.10'),
  ('booking.hold_minutes', '10'),
  ('sales.close_minutes_before', '30'),
  ('fees.door_to_door_cents', '5000'),
  ('fees.bags_included_per_seat', '1'),
  ('fees.extra_bag_cents', '3000'),
  ('fees.parcel_cents', '3000'),
  ('payouts.weekday', '"monday"')
on conflict (key) do nothing;

-- Seat layouts used by the app designs. Rows run from the front: a number is a seat,
-- "D" the driver and "A" the aisle.
insert into public.seat_layouts (code, name, kind, seat_count, grid)
values
  ('sedan_4', 'Sedan, 4 seats', 'sedan', 4,
   '{"rows": [[1, null, "D"], [2, 3, 4]], "windows": [0, 2]}'),
  ('quantum_14', 'Minibus, 14 seats', 'minibus', 14,
   '{"rows": [[1, 2, "A", "D"], [3, 4, "A", 5], [6, 7, "A", 8], [9, 10, "A", 11], [12, 13, "A", 14]], "windows": [0, 3]}')
on conflict (code) do nothing;

-- Towns with intercity departures, at their town centres. Staff add routes and pickup
-- points between them in the admin dashboard.
insert into public.towns (name, region, location)
values
  ('Windhoek', 'Khomas', extensions.st_point(17.0836, -22.5609, 4326)::extensions.geography),
  ('Swakopmund', 'Erongo', extensions.st_point(14.5266, -22.6784, 4326)::extensions.geography),
  ('Walvis Bay', 'Erongo', extensions.st_point(14.5053, -22.9575, 4326)::extensions.geography),
  ('Okahandja', 'Otjozondjupa', extensions.st_point(16.9167, -21.9833, 4326)::extensions.geography),
  ('Otjiwarongo', 'Otjozondjupa', extensions.st_point(16.6477, -20.4637, 4326)::extensions.geography),
  ('Tsumeb', 'Oshikoto', extensions.st_point(17.7167, -19.2500, 4326)::extensions.geography),
  ('Oshakati', 'Oshana', extensions.st_point(15.6995, -17.7883, 4326)::extensions.geography),
  ('Ondangwa', 'Oshana', extensions.st_point(15.9500, -17.9167, 4326)::extensions.geography),
  ('Rundu', 'Kavango East', extensions.st_point(19.7731, -17.9180, 4326)::extensions.geography),
  ('Katima Mulilo', 'Zambezi', extensions.st_point(24.2667, -17.5000, 4326)::extensions.geography),
  ('Gobabis', 'Omaheke', extensions.st_point(18.9667, -22.4500, 4326)::extensions.geography),
  ('Rehoboth', 'Hardap', extensions.st_point(17.0833, -23.3167, 4326)::extensions.geography),
  ('Mariental', 'Hardap', extensions.st_point(17.9667, -24.6333, 4326)::extensions.geography),
  ('Keetmanshoop', 'ǁKaras', extensions.st_point(18.1333, -26.5833, 4326)::extensions.geography),
  ('Lüderitz', 'ǁKaras', extensions.st_point(15.1594, -26.6481, 4326)::extensions.geography)
on conflict (name) do nothing;
