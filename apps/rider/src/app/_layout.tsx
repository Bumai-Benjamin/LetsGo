import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";
import { Screen, Stack, Text } from "@letsgo/ui";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { AppProviders } from "../components/app-providers";
import { RootNavigator } from "../components/root-navigator";
import { config } from "../lib/config";
import { startSession, useSession, useStoresHydrated } from "../lib/session";

// Keep the splash screen up until fonts, saved settings and the login are ready, so
// the first thing the rider sees is the right screen, fully styled.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const hydrated = useStoresHydrated();
  const sessionKnown = useSession((state) => state.status !== "loading");

  useEffect(() => {
    if (!config.missingSettings) void startSession();
  }, []);

  const ready =
    (fontsLoaded || fontError !== null) &&
    (config.missingSettings || (hydrated && sessionKnown));

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <AppProviders>
      {config.missingSettings ? <MissingSettings /> : <RootNavigator />}
    </AppProviders>
  );
}

/** A release build made without its settings. Only the team should ever see this. */
function MissingSettings() {
  return (
    <Screen>
      <Stack gap="sm" justify="center" grow>
        <Text variant="title">This build isn't set up</Text>
        <Text tone="muted">
          Add EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_KEY and
          EXPO_PUBLIC_API_URL, then build again.
        </Text>
      </Stack>
    </Screen>
  );
}
