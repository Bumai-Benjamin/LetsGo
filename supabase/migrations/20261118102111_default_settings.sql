-- Starting values for the settings staff can tune (Database Design, section 8).
-- The weekly driver subscription fee and the fare rates are business decisions, so
-- staff set them in the admin dashboard; none are seeded here.
insert into public.settings (key, value)
values
  ('matching.radius_m', '5000'),
  ('matching.offer_timeout_s', '15'),
  ('matching.search_timeout_s', '180')
on conflict (key) do nothing;
