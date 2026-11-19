# Rider app

The LetsGo rider app for Android and iOS, built with Expo (SDK 58) and Expo Router. Screens, colours and spacing come from `@letsgo/ui` (`packages/ui`), so the rider and driver apps look the same in light and dark mode.

## Run it

```bash
pnpm install
cp apps/rider/.env.example apps/rider/.env.local   # then fill in the three values
pnpm --filter @letsgo/rider dev
```

**Preview mode.** Without the three `EXPO_PUBLIC_*` values, a development build runs against a pretend backend kept on the phone: any Namibian mobile number works and the SMS code is `123456`. It's for design reviews and building screens without a Supabase project. A release build never uses it unless it's built with `EXPO_PUBLIC_PREVIEW=1` (used for the web review build).

```bash
# Web build for reviews (preview mode)
EXPO_PUBLIC_PREVIEW=1 pnpm --filter @letsgo/rider build
```

## How it's put together

- `src/app/`: screens, one file per route. `components/root-navigator.tsx` decides who sees what: signed out → sign-in and code; signed in without a name → name; otherwise Home, Trips and Account.
- `src/lib/backend.ts`: everything the app asks of the outside world. The live version uses Supabase phone login and the LetsGo API (`/v1/me`); the preview version answers on the phone.
- `src/lib/outbox.ts` and `sync.ts`: **save first, sync later.** A change (like the rider's name) is saved on the phone and shown straight away, then sent when there's signal. Failed sends retry after 2 s, 4 s, 8 s … up to 5 minutes; after 8 tries, or if the server turns the change down, the rider sees what went wrong and a Retry button.
- `src/lib/secure-storage.ts`: the login is kept in the iOS Keychain or Android Keystore.

## UI rules every screen follows

- Buttons say what they do in one or two words ("Send code", "Save name", "Request"), never Yes, No or OK. Dialogs name both choices ("Cancel" / "Leave").
- Everything you can tap is at least 44 × 44 points; on switch rows, the whole row flips the switch.
- Loading shows skeletons shaped like the content; empty lists say so and offer a next step; failures say what happened and offer Retry.
- Spacing comes from one scale (`space` in `@letsgo/ui`) and layouts use flexbox gaps, so it stays even on every phone size.
- Light and dark mode follow the phone; Account has a switch to pick one instead.

## Tests

```bash
pnpm --filter @letsgo/rider test
```

The screen tests (`src/__tests__/app.test.tsx`) run the real routes against the preview backend: signing in, the name step, Home's loading, empty and error states, Trips, Account's switches and dialogs, and saving offline then syncing.
