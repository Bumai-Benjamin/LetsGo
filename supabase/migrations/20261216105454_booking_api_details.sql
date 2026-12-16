-- Details the booking API needs that the intercity schema left out.

-- How long a departure waits at a stop on the way ("15 min stop in Karibib").
alter table public.route_points
  add column wait_minutes smallint not null default 0 check (wait_minutes between 0 and 120);

-- What the rider said about large items (a bicycle, a fridge), for the driver.
alter table public.bookings
  add column large_items text check (char_length(large_items) <= 200);

-- Door to door needs an address. The rider app takes the address as typed; its map
-- position is filled in later, when addresses are matched to the map.
alter table public.bookings drop constraint bookings_door_pickup;
alter table public.bookings drop constraint bookings_door_dropoff;
alter table public.bookings
  add constraint bookings_door_pickup check (pickup_type = 'point' or pickup_address is not null),
  add constraint bookings_door_dropoff check (dropoff_type = 'point' or dropoff_address is not null);

-- The last four digits of the card that paid, from the payment provider, for the ticket.
alter table public.payments
  add column card_last4 text check (card_last4 ~ '^[0-9]{4}$');
