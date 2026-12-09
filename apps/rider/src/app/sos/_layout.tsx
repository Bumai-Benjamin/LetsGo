import { Stack } from "expo-router";

/** SOS: ask, then the alert that stays on until the rider is safe. */
export default function SosLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ presentation: "modal" }} />
      <Stack.Screen name="sent" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
