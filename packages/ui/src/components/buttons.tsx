import { LinearGradient } from "expo-linear-gradient";
import type { ComponentType } from "react";
import {
  ActivityIndicator,
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { checkButtonLabel } from "../standards";
import { useTheme } from "../theme";
import { accentGradient, minTouch, radius, space } from "../tokens";
import { Text } from "./layout";

/** Any icon component that takes a colour and size, such as the lucide-react-native icons. */
export type IconComponent = ComponentType<{
  color?: string;
  size?: number;
  strokeWidth?: number;
}>;

export interface ButtonProps {
  /** One or two words that say what the button does: "Request", "Delete", "Save name". */
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  icon?: IconComponent;
  /** Shows a spinner inside the button and ignores taps while the action runs. */
  loading?: boolean;
  disabled?: boolean;
  size?: "large" | "medium";
  /** Stretches to the full width of its container. */
  block?: boolean;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  icon: Icon,
  loading = false,
  disabled = false,
  size = "large",
  block = false,
  accessibilityHint,
  testID,
  style,
}: ButtonProps) {
  checkButtonLabel(label);
  const { colors } = useTheme();
  const look = {
    primary: { bg: colors.accent, fg: colors.onAccent, border: colors.accent },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.line },
    danger: { bg: colors.danger, fg: colors.onDanger, border: colors.danger },
    ghost: { bg: "transparent", fg: colors.link, border: "transparent" },
  }[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        {
          minHeight: size === "large" ? 56 : 48,
          minWidth: minTouch,
          paddingHorizontal: space.xl,
          borderRadius: radius.md,
          borderWidth: 1,
          backgroundColor: look.bg,
          borderColor: look.border,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: space.sm,
          alignSelf: block ? "stretch" : "auto",
          overflow: "hidden",
          opacity: disabled && !loading ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !inactive ? 0.98 : 1 }],
        },
        variant === "primary" && !inactive
          ? {
              shadowColor: "#E8A000",
              shadowOpacity: 0.28,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 6 },
              elevation: 3,
            }
          : null,
        style,
      ]}
    >
      {variant === "primary" ? (
        <LinearGradient
          colors={accentGradient}
          pointerEvents="none"
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
        />
      ) : null}
      {loading ? (
        <ActivityIndicator
          color={look.fg}
          testID={testID ? `${testID}-spinner` : undefined}
        />
      ) : Icon ? (
        <Icon color={look.fg} size={20} strokeWidth={2.2} />
      ) : null}
      <Text variant="subtitle" style={{ color: look.fg }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface IconButtonProps {
  icon: IconComponent;
  /** Read out by screen readers, for example "Back" or "Show my location". */
  accessibilityLabel: string;
  onPress: () => void;
  variant?: "surface" | "plain";
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A round icon button, always at least 44 by 44 points. */
export function IconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  variant = "surface",
  testID,
  style,
}: IconButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        {
          width: minTouch,
          height: minTouch,
          borderRadius: minTouch / 2,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor:
            variant === "surface" ? colors.surface : "transparent",
          borderWidth: variant === "surface" ? 1 : 0,
          borderColor: colors.line,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <View pointerEvents="none">
        <Icon color={colors.text} size={22} strokeWidth={2.2} />
      </View>
    </Pressable>
  );
}
