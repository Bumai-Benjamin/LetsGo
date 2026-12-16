import { ChevronRight } from "lucide-react-native";
import { Platform, Pressable, Switch, View } from "react-native";
import { useTheme } from "../theme";
import { minTouch, radius, space } from "../tokens";
import type { IconComponent } from "./buttons";
import { Stack, Text } from "./layout";

/** White knob on a grey (off) or yellow (on) track, so the switch shows up in both modes. */
const SWITCH_THUMB = "#FFFFFF";

interface BaseRowProps {
  title: string;
  subtitle?: string;
  icon?: IconComponent;
  testID?: string;
}

export type ListRowProps = BaseRowProps &
  (
    | { kind?: "link"; onPress: () => void; value?: string }
    | { kind: "switch"; value: boolean; onValueChange: (next: boolean) => void }
    | { kind: "choice"; selected: boolean; onPress: () => void }
  );

/**
 * One row of a list or settings page. The whole row is the tap target, including rows
 * with a switch: tapping anywhere on the row flips it.
 */
export function ListRow(props: ListRowProps) {
  const { colors } = useTheme();
  const { title, subtitle, icon: Icon, testID } = props;

  const isSwitch = props.kind === "switch";
  const isChoice = props.kind === "choice";
  const onPress = isSwitch
    ? () => props.onValueChange(!props.value)
    : (props as { onPress: () => void }).onPress;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole={isSwitch ? "switch" : isChoice ? "radio" : "button"}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={
        isSwitch
          ? { checked: props.value }
          : isChoice
            ? { checked: props.selected }
            : undefined
      }
      style={({ pressed }) => ({
        minHeight: Math.max(minTouch, 56),
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        paddingVertical: space.sm,
        paddingHorizontal: space.lg,
        backgroundColor: pressed ? colors.raised : "transparent",
      })}
    >
      {Icon ? (
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.mist,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon color={colors.text} size={18} strokeWidth={2.2} />
        </View>
      ) : null}
      <Stack style={{ flex: 1 }} gap="xs">
        <Text variant="subtitle">{title}</Text>
        {subtitle ? (
          <Text variant="caption" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </Stack>
      {isSwitch ? (
        // The row handles the tap; the switch only shows the state.
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Switch
            value={props.value}
            trackColor={{ false: colors.inactive, true: colors.accent }}
            thumbColor={SWITCH_THUMB}
            ios_backgroundColor={colors.inactive}
            // The web build (used for reviews) otherwise draws the "on" knob in teal.
            {...(Platform.OS === "web"
              ? { activeThumbColor: SWITCH_THUMB }
              : {})}
          />
        </View>
      ) : isChoice ? (
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            borderWidth: 2,
            borderColor: props.selected ? colors.accent : colors.inactive,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {props.selected ? (
            <View
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: colors.accent,
              }}
            />
          ) : null}
        </View>
      ) : (
        <>
          {props.value ? (
            <Text variant="caption" tone="muted">
              {props.value}
            </Text>
          ) : null}
          <ChevronRight color={colors.inactive} size={20} />
        </>
      )}
    </Pressable>
  );
}

/** A group of rows on a card, with dividers between them. */
export function RowGroup({
  children,
  title,
}: {
  children: React.ReactNode;
  title?: string;
}) {
  const { colors } = useTheme();
  const items = Array.isArray(children) ? children.filter(Boolean) : [children];
  return (
    <Stack gap="sm">
      {title ? (
        <Text variant="overline" tone="muted" accessibilityRole="header">
          {title.toUpperCase()}
        </Text>
      ) : null}
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.line,
          overflow: "hidden",
        }}
      >
        {items.map((child, index) => (
          <View
            key={index}
            style={
              index > 0
                ? { borderTopWidth: 1, borderTopColor: colors.line }
                : undefined
            }
          >
            {child}
          </View>
        ))}
      </View>
    </Stack>
  );
}

export interface ChipProps {
  label: string;
  onPress: () => void;
  icon?: IconComponent;
  tone?: "soft" | "outline" | "dashed";
  testID?: string;
}

/** A pill-shaped shortcut, such as a saved or popular place. At least 44 points tall. */
export function Chip({
  label,
  onPress,
  icon: Icon,
  tone = "soft",
  testID,
}: ChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: minTouch,
        paddingHorizontal: space.lg,
        borderRadius: radius.pill,
        flexDirection: "row",
        alignItems: "center",
        gap: space.sm,
        backgroundColor: tone === "soft" ? colors.mist : colors.surface,
        borderWidth: tone === "soft" ? 0 : 1,
        borderStyle: tone === "dashed" ? "dashed" : "solid",
        borderColor: tone === "dashed" ? colors.inactive : colors.line,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {Icon ? <Icon color={colors.text} size={18} strokeWidth={2.2} /> : null}
      <Text variant="label">{label}</Text>
    </Pressable>
  );
}
