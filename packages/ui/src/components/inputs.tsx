import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { useTheme } from "../theme";
import { radius, space, typeScale } from "../tokens";
import { Row, Stack, Text } from "./layout";

/** What a ref to a TextField points at (focus, blur, clear). */
export type TextFieldHandle = ComponentRef<typeof TextInput>;

export interface TextFieldProps extends Omit<TextInputProps, "style" | "ref"> {
  ref?: Ref<TextFieldHandle>;
  label: string;
  /** Shown under the field, next to the problem, as soon as there is one. */
  error?: string;
  hint?: string;
  /** Fixed text before the input, such as a country code. */
  prefix?: ReactNode;
  testID?: string;
}

/** A labelled text field. The whole box is tappable and at least 56 points tall. */
export function TextField({
  ref,
  label,
  error,
  hint,
  prefix,
  testID,
  onFocus,
  onBlur,
  ...input
}: TextFieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error
    ? colors.dangerText
    : focused
      ? colors.focus
      : colors.line;

  return (
    <Stack gap="sm">
      <Text variant="label">{label}</Text>
      <Row
        gap="sm"
        style={{
          minHeight: 56,
          borderRadius: radius.md,
          borderWidth: focused || error ? 2 : 1,
          borderColor,
          backgroundColor: colors.surface,
          paddingHorizontal: space.lg - (focused || error ? 1 : 0),
        }}
      >
        {prefix ? <View>{prefix}</View> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.link}
          testID={testID}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            typeScale.body,
            {
              flex: 1,
              minHeight: 52,
              color: colors.text,
              paddingVertical: space.sm,
            },
          ]}
          {...input}
        />
      </Row>
      {error ? (
        <Text
          variant="caption"
          tone="danger"
          accessibilityLiveRegion="polite"
          testID={testID ? `${testID}-error` : undefined}
        >
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </Stack>
  );
}
