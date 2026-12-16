import { Screen, Stack, Text } from "@letsgo/ui";
import { KeyboardAvoidingView, Platform } from "react-native";
import { NameForm } from "../components/name-form";
import { saveName } from "../lib/profile";

/** First sign-in only. Saving moves the rider on to Home straight away. */
export default function NameScreen() {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen scroll gap="xl">
        <Stack gap="xs">
          <Text variant="display" accessibilityRole="header">
            What's your name?
          </Text>
          <Text tone="muted">
            Your driver sees your first name, so they know who to pick up.
          </Text>
        </Stack>
        <NameForm onSave={saveName} />
        <Text variant="caption" tone="muted" center>
          You only do this once. You can change it later under Account.
        </Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}
