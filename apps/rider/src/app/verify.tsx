import {
  Button,
  IconButton,
  Row,
  Screen,
  Spacer,
  Stack,
  Text,
} from "@letsgo/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { CODE_LENGTH, CodeInput } from "../components/code-input";
import { getBackend } from "../lib/backend";
import { formatInternational } from "../lib/phone";
import { signIn } from "../lib/session";

const RESEND_AFTER = 45;

function useCountdown(seconds: number): [number, () => void] {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, () => setLeft(seconds)];
}

export default function VerifyScreen() {
  const router = useRouter();
  const { phone = "" } = useLocalSearchParams<{ phone: string }>();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [left, restart] = useCountdown(RESEND_AFTER);

  const verify = async (value = code) => {
    if (value.length < CODE_LENGTH) {
      setError("Enter all 6 digits from the SMS");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      // On success the app moves on by itself (see RootNavigator).
      await signIn(phone, value);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Couldn't check the code. Try again.",
      );
      setCode("");
      setChecking(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError(null);
    try {
      await getBackend().sendCode(phone);
      restart();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Couldn't send a new code. Try again.",
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen scroll gap="xl">
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel="Back"
          onPress={() => router.back()}
        />
        <Stack gap="xs">
          <Text variant="display" accessibilityRole="header">
            Enter the code
          </Text>
          <Text tone="muted">
            Sent by SMS to {phone ? formatInternational(phone) : "your phone"}.
          </Text>
          <Button
            label="Change number"
            variant="ghost"
            size="medium"
            onPress={() => router.back()}
            style={{ alignSelf: "flex-start", marginLeft: -16 }}
          />
        </Stack>

        <CodeInput
          value={code}
          onChange={(value) => {
            setCode(value);
            if (error) setError(null);
            if (value.length === CODE_LENGTH && !checking) void verify(value);
          }}
          error={error}
          autoFocus
          testID="code"
        />

        {left > 0 ? (
          <Text tone="muted">
            Didn't get it? You can ask for a new code in 0:
            {String(left).padStart(2, "0")}.
          </Text>
        ) : (
          <Row gap="sm">
            <Text tone="muted">Didn't get it?</Text>
            <Button
              label="Send again"
              variant="ghost"
              size="medium"
              loading={resending}
              onPress={resend}
            />
          </Row>
        )}

        <Spacer />
        <Button
          label="Verify code"
          onPress={() => verify()}
          loading={checking}
          block
          testID="verify-code"
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}
