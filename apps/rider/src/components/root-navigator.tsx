import { Stack } from "expo-router";
import { config } from "../lib/config";
import { useLocalProfile } from "../lib/profile";
import { useSession } from "../lib/session";
import { useSosSender } from "../lib/sos";
import { useBackgroundSync } from "../lib/sync";

/**
 * Who sees what. Signed out: sign-in screens. Signed in without a name: the name screen.
 * Signed in with a name: the app. Changing state moves the rider automatically.
 */
export function RootNavigator() {
  const signedIn = useSession((state) => state.status === "signedIn");
  const hasName = useLocalProfile((state) => Boolean(state.firstName));
  useBackgroundSync();
  useSosSender();

  // Where a blocked screen sends the rider: always the one screen that fits right now.
  const start = !signedIn ? "/sign-in" : !hasName ? "/name" : "/";

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!signedIn} redirectTo={start}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="verify" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !hasName} redirectTo={start}>
        <Stack.Screen name="name" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && hasName} redirectTo={start}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="book" />
        <Stack.Screen name="booking" />
        <Stack.Screen name="help" />
        <Stack.Screen
          name="sos"
          options={{ presentation: "fullScreenModal" }}
        />
        <Stack.Screen name="edit-name" />
        <Stack.Protected guard={__DEV__ || config.preview} redirectTo="/">
          <Stack.Screen name="ui-kit" />
        </Stack.Protected>
      </Stack.Protected>
    </Stack>
  );
}
