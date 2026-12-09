import {
  Button,
  Card,
  Screen,
  Spacer,
  Stack,
  Text,
  TextField,
  useTheme,
} from "@letsgo/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { Wordmark } from "../components/wordmark";
import { getBackend } from "../lib/backend";
import { config } from "../lib/config";
import { formatLocal, phoneProblem, toE164 } from "../lib/phone";

export default function SignInScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const sendCode = async () => {
    const problem = phoneProblem(phone);
    if (problem) {
      setError(problem);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const e164 = toE164(phone);
      await getBackend().sendCode(e164);
      router.push({ pathname: "/verify", params: { phone: e164 } });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Couldn't send the code. Try again.",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen scroll gap="xl">
        <Stack gap="sm">
          <Wordmark size={34} />
          <Text variant="title">Rides across Windhoek at a fixed price</Text>
          <Text tone="muted">You see the fare before you book.</Text>
        </Stack>

        <Stack gap="lg">
          <Stack gap="xs">
            <Text variant="subtitle" accessibilityRole="header">
              Your phone number
            </Text>
            <Text tone="muted">We'll send you a 6-digit code by SMS.</Text>
          </Stack>
          <TextField
            label="Phone number"
            prefix={<Text variant="subtitle">+264</Text>}
            placeholder="81 234 5678"
            value={phone}
            onChangeText={(text) => {
              setPhone(formatLocal(text));
              if (error) setError(null);
            }}
            error={error ?? undefined}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            returnKeyType="send"
            onSubmitEditing={sendCode}
            testID="phone"
          />
          {config.preview ? (
            <Card
              style={{ backgroundColor: colors.mist, borderColor: colors.mist }}
            >
              <Text variant="caption">
                Preview mode: any Namibian mobile number works, and the code is
                123456.
              </Text>
            </Card>
          ) : null}
        </Stack>

        <Spacer />
        <Stack gap="md">
          <Button
            label="Send code"
            onPress={sendCode}
            loading={sending}
            block
            testID="send-code"
          />
          <Text variant="caption" tone="muted" center>
            By continuing you agree to the LetsGo Terms and Privacy Policy.
          </Text>
        </Stack>
      </Screen>
    </KeyboardAvoidingView>
  );
}
