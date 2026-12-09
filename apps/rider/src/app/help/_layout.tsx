import { Stack } from "expo-router";

/** Help: questions, reports and calling LetsGo. */
export default function HelpLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="sent" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
