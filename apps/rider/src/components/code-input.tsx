import {
  Row,
  Stack,
  Text,
  radius,
  useTheme,
  type TextFieldHandle,
} from "@letsgo/ui";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

export const CODE_LENGTH = 6;

interface CodeInputProps {
  value: string;
  onChange: (code: string) => void;
  error?: string | null;
  autoFocus?: boolean;
  testID?: string;
}

/**
 * Six boxes for the SMS code. One real text field sits on top of them, so the phone can
 * fill the code in from the SMS and tapping anywhere on the boxes opens the keyboard.
 */
export function CodeInput({
  value,
  onChange,
  error,
  autoFocus,
  testID,
}: CodeInputProps) {
  const { colors } = useTheme();
  const input = useRef<TextFieldHandle>(null);
  const [focused, setFocused] = useState(false);
  const current = Math.min(value.length, CODE_LENGTH - 1);

  return (
    <Stack gap="sm">
      <Pressable accessible={false} onPress={() => input.current?.focus()}>
        <Row
          gap="sm"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {Array.from({ length: CODE_LENGTH }, (_, index) => {
            const active = focused && index === current;
            return (
              <View
                key={index}
                style={{
                  flex: 1,
                  height: 56,
                  borderRadius: radius.md,
                  borderWidth: active || error ? 2 : 1,
                  borderColor: error
                    ? colors.dangerText
                    : active
                      ? colors.focus
                      : colors.line,
                  backgroundColor: colors.surface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text variant="title">{value[index] ?? ""}</Text>
              </View>
            );
          })}
        </Row>
        <TextInput
          ref={input}
          testID={testID}
          value={value}
          onChangeText={(text) =>
            onChange(text.replace(/\D/g, "").slice(0, CODE_LENGTH))
          }
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus={autoFocus}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={CODE_LENGTH}
          caretHidden
          accessibilityLabel="6-digit code"
          accessibilityHint={error ?? undefined}
          style={[
            StyleSheet.absoluteFill,
            { opacity: 0.02, color: "transparent" },
          ]}
        />
      </Pressable>
      {error ? (
        <Text
          variant="caption"
          tone="danger"
          accessibilityLiveRegion="polite"
          testID={testID ? `${testID}-error` : undefined}
        >
          {error}
        </Text>
      ) : null}
    </Stack>
  );
}
