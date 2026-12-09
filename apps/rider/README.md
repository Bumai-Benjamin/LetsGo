# Rider app

The LetsGo rider app for Android and iOS, built with Expo (SDK 58) and Expo Router. Screens, colours and spacing come from `@letsgo/ui` (`packages/ui`), so the rider and owner apps look the same in light and dark mode. Type is Inter, with Inter Tight for headings.

Riders book seats on fixed intercity departures: pick a route and day, a trip, the exact seats, pickup at a point or door to door, bags and parcels, and who's travelling, then pay a 25% deposit on the seat fares by card. The rest is paid at boarding.

## Run it

```bash
pnpm install
cp apps/rider/.env.example apps/rider/.env.local   # then fill in the values
pnpm --filter @letsgo/rider dev
```

**Preview mode.** Without the three `EXPO_PUBLIC_*` values, a development build runs against a pretend backend kept on the phone: any Namibian mobile number works and the SMS code is `123456`. It's for design reviews and building screens without a Supabase project. In preview, Windhoek to Swakopmund has the four trips from the designs (no trips on Sundays), and Walvis Bay, Oshakati, Rundu and Keetmanshoop have a few more. A release build never uses it unless it's built with `EXPO_PUBLIC_PREVIEW=1` (used for the web review build).

```bash
# Web build for reviews (preview mode)
EXPO_PUBLIC_PREVIEW=1 pnpm --filter @letsgo/rider build
```

## How it's put together

- `src/app/`: screens, one file per route. `components/root-navigator.tsx` decides who sees what: signed out → sign-in and code; signed in without a name → name; otherwise Home, Trips and Account.
- `src/app/book/`: the booking steps, in order: `towns` → `date` → `trips` → `trip` → `seats` → `pickup` → `luggage` → `passengers` → `review` → `booked`. Choosing seats holds them for 10 minutes; Review shows the countdown and asks the rider to pick again if it runs out. `src/lib/booking-draft.ts` keeps the choices between steps.
- `src/app/booking/[id]/`: a booking's status (booked, running late, cancelled by the owner, missed, cancelled, done) with Cancel booking and Call for the driver, the ticket with its QR code, and `track`: the vehicle on the route, the arrival estimate and the towns passed, refreshed every 5 seconds. The route is drawn from the stop positions for now; the MapLibre tile map (SDD 4.4) replaces it once the map provider is set up.
- `src/app/sos/` and `src/lib/sos.ts`: the SOS button on the tracking screen. The alert is saved on the phone the moment the rider presses Send alert, retried every 5 seconds until it gets through (it never gives up), and sends the phone's position every 10 seconds until the rider taps I'm safe.
- `src/app/help/`: Help (the rider's reports, common questions, Call LetsGo) and Report a problem on a past trip: which trip, what happened, details, sent. Reports go through the outbox like name changes.
- `src/lib/pricing.ts`: the money. Deposit is a share of seat fares only; door-to-door (N$ 50 per end), extra bags and parcels (N$ 30 each, 1 bag included per seat) are paid at boarding. The rates come from `/v1/settings/booking`.
- `src/lib/backend.ts`: everything the app asks of the outside world. The live version uses Supabase phone login and the LetsGo API (`/v1/me`, `/v1/towns`, `/v1/departures`, `/v1/holds`, `/v1/bookings`, `/v1/bookings/{id}/tracking`, `/v1/seat-alerts`, `/v1/sos`, `/v1/support/tickets`), sending an `Idempotency-Key` with every hold, booking, SOS alert and report so a retry never repeats it. The preview version answers on the phone (`src/lib/sample-trips.ts`).
- `src/lib/outbox.ts` and `sync.ts`: **save first, sync later.** A change (like the rider's name, or a report) is saved on the phone and shown straight away, then sent when there's signal. Failed sends retry after 2 s, 4 s, 8 s … up to 5 minutes; after 8 tries, or if the server turns the change down, the rider sees what went wrong and a Retry button.
- `src/lib/secure-storage.ts`: the login is kept in the iOS Keychain or Android Keystore.

## UI rules every screen follows

- Buttons say what they do in one or two words ("Send code", "Choose seats", "Pay N$ 140"), never Yes, No or OK. Dialogs name both choices ("Keep booking" / "Cancel booking").
- Everything you can tap is at least 44 × 44 points; on switch rows, the whole row flips the switch.
- Loading shows skeletons shaped like the content; empty lists say so and offer a next step; failures say what happened and offer Retry.
- Spacing comes from one scale (`space` in `@letsgo/ui`) and layouts use flexbox gaps, so it stays even on every phone size.
- Light and dark mode follow the phone; Account has a switch to pick one instead.

## Tests

```bash
pnpm --filter @letsgo/rider test
```

The screen tests (`src/__tests__/app.test.tsx`) run the real routes against the preview backend: signing in, the name step, Home, a full booking from Home to ticket (with the deposit and balance checked), a seat taken by someone else, a hold running out, a day with no trips, cancelling a booking, an owner's cancellation, a delay, calling the driver, tracking (before the trip, on the way, lost signal), SOS (sending, retrying without signal, I'm safe, the police line), Help and reports (lost item end to end, the unsafe topic, no past trips, a report that failed and was retried), Trips (empty and listed), Account's switches and dialogs, and saving offline then syncing. `src/lib/__tests__` covers the money, the route maths and the report rules.
