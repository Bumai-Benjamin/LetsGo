import type { ReactNode } from "react";
import {
  ScrollView,
  Text as RNText,
  View,
  type StyleProp,
  type TextProps as RNTextProps,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useTheme } from "../theme";
import { space, typeScale, type Space, type TextVariant } from "../tokens";

type Tone = "default" | "muted" | "link" | "danger" | "onAccent" | "inverse";

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: Tone;
  center?: boolean;
}

/** All text in the apps. Grows with the phone's font size setting. */
export function Text({
  variant = "body",
  tone = "default",
  center,
  style,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  const color = {
    default: colors.text,
    muted: colors.textMuted,
    link: colors.link,
    danger: colors.dangerText,
    onAccent: colors.onAccent,
    inverse: colors.dockText,
  }[tone];
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      style={[
        typeScale[variant],
        { color },
        center && { textAlign: "center" },
        style,
      ]}
      {...rest}
    />
  );
}

interface StackProps extends ViewProps {
  /** Even gap between children, from the spacing scale. */
  gap?: Space;
  padding?: Space;
  paddingX?: Space;
  paddingY?: Space;
  align?: ViewStyle["alignItems"];
  justify?: ViewStyle["justifyContent"];
  grow?: boolean;
  wrap?: boolean;
}

function stackStyle(props: StackProps, direction: "row" | "column"): ViewStyle {
  return {
    flexDirection: direction,
    gap: props.gap ? space[props.gap] : 0,
    padding: props.padding ? space[props.padding] : undefined,
    paddingHorizontal: props.paddingX ? space[props.paddingX] : undefined,
    paddingVertical: props.paddingY ? space[props.paddingY] : undefined,
    alignItems: props.align,
    justifyContent: props.justify,
    flexGrow: props.grow ? 1 : undefined,
    flexWrap: props.wrap ? "wrap" : undefined,
  };
}

/** Lays children out top to bottom with an even gap. The apps use this instead of margins. */
export function Stack(props: StackProps) {
  const { style, ...rest } = props;
  return <View style={[stackStyle(props, "column"), style]} {...rest} />;
}

/** Lays children out side by side with an even gap. */
export function Row(props: StackProps) {
  const { style, ...rest } = props;
  return (
    <View
      style={[{ alignItems: "center" }, stackStyle(props, "row"), style]}
      {...rest}
    />
  );
}

/** Pushes what comes after it to the far end of a Stack or Row. */
export function Spacer() {
  return <View style={{ flexGrow: 1 }} />;
}

export interface ScreenProps {
  children: ReactNode;
  /** Scrolls when the content is taller than the screen (small phones, large text). */
  scroll?: boolean;
  edges?: Edge[];
  gap?: Space;
  /** Extra space under the content, e.g. useDockClearance() on a tab screen. */
  bottomSpace?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * A full screen with the safe areas of every iPhone and Android phone respected and the
 * standard 20-point side margin.
 */
export function Screen({
  children,
  scroll,
  edges = ["top", "bottom"],
  gap = "lg",
  bottomSpace = 0,
  style,
  testID,
}: ScreenProps) {
  const { colors } = useTheme();
  const content = {
    padding: 20,
    paddingTop: space.lg,
    paddingBottom: 20 + bottomSpace,
    gap: space[gap],
    flexGrow: 1,
  };
  return (
    <SafeAreaView
      edges={edges}
      style={[{ flex: 1, backgroundColor: colors.background }, style]}
      testID={testID}
    >
      {scroll ? (
        <ScrollView
          contentContainerStyle={content}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[content, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** A white (or dark) card with a hairline border. */
export function Card({ style, children, ...rest }: ViewProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: colors.line,
          padding: space.lg,
          gap: space.md,
          shadowColor: colors.shadow,
          shadowOpacity: 0.06,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 6 },
          elevation: 2,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
