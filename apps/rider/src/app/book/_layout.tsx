import { Stack } from "expo-router";

/** The booking steps, from choosing towns to the booked screen. */
export default function BookLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="towns" options={{ presentation: "modal" }} />
      <Stack.Screen name="date" options={{ presentation: "modal" }} />
      <Stack.Screen name="booked" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
