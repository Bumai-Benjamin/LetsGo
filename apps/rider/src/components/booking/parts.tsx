import {
  Button,
  IconButton,
  Row,
  Stack,
  Text,
  minTouch,
  radius,
  space,
  useTheme,
  type IconComponent,
} from "@letsgo/ui";
import { useRouter } from "expo-router";
import { Check, ChevronLeft } from "lucide-react-native";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export interface BottomAction {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
}

/**
 * One step of booking: a back button and title at the top, the step's content in the
 * middle, and a bar at the bottom with what's chosen so far, the price and the next step.
 */
export function StepScreen({
  title,
  subtitle,
  headerRight,
  children,
  summary,
  amount,
  action,
  scroll = true,
  testID,
}: {
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  summary?: string;
  amount?: string;
  action?: BottomAction;
  scroll?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const content = (
    <Stack gap="lg" style={{ padding: 20, paddingTop: space.sm }}>
      {children}
    </Stack>
  );
  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
      testID={testID}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <BackHeader title={title} subtitle={subtitle} right={headerRight} />
        {scroll ? (
          <ScrollView keyboardShouldPersistTaps="handled">{content}</ScrollView>
        ) : (
          <View style={{ flex: 1 }}>{content}</View>
        )}
        {action ? (
          <BottomBar summary={summary} amount={amount} action={action} />
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function BackHeader({
  title,
  subtitle,
  right,
  onBack,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onBack?: () => void;
}) {
  const router = useRouter();
  return (
    <Row
      gap="md"
      style={{
        paddingHorizontal: 20,
        paddingTop: space.sm,
        paddingBottom: space.md,
      }}
    >
      <IconButton
        icon={ChevronLeft}
        accessibilityLabel="Back"
        onPress={onBack ?? (() => router.back())}
        testID="back"
      />
      <View style={{ flex: 1 }}>
        <Text variant="title" accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </Row>
  );
}

export function BottomBar({
  summary,
  amount,
  action,
}: {
  summary?: string;
  amount?: string;
  action: BottomAction;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.line,
        paddingHorizontal: 20,
        paddingTop: space.md,
        paddingBottom: space.md,
        gap: space.md,
      }}
    >
      {summary || amount ? (
        <Row gap="md" justify="space-between">
          <Text
            variant="label"
            tone="muted"
            numberOfLines={1}
            style={{ flexShrink: 1 }}
            testID="bar-summary"
          >
            {summary}
          </Text>
          {amount ? (
            <Text variant="title" testID="bar-amount">
              {amount}
            </Text>
          ) : null}
        </Row>
      ) : null}
      <Button
        label={action.label}
        onPress={action.onPress}
        disabled={action.disabled}
        loading={action.loading}
        block
        testID={action.testID ?? "continue"}
      />
    </View>
  );
}

/** "PICKUP IN WINDHOEK", above a group of choices. */
export function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="overline" tone="muted" accessibilityRole="header">
      {children.toUpperCase()}
    </Text>
  );
}

/**
 * One of a set of options, like "Wernhil Park · Free" or "Door to door · +N$ 50".
 * The whole card is the tap target; the round mark shows which is chosen.
 */
export function ChoiceCard({
  title,
  detail,
  trailing,
  selected,
  onPress,
  icon: Icon,
  children,
  testID,
}: {
  title: string;
  detail?: string;
  trailing?: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconComponent;
  children?: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[title, detail, trailing].filter(Boolean).join(", ")}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        borderRadius: radius.lg,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? colors.selectedEdge : colors.line,
        backgroundColor: selected ? colors.accentSoft : colors.surface,
        padding: selected ? space.lg - 1 : space.lg,
        gap: space.md,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Row gap="md">
        {Icon ? (
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              backgroundColor: selected ? colors.surface : colors.mist,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon color={colors.link} size={20} strokeWidth={2.2} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text variant="subtitle">{title}</Text>
          {detail ? (
            <Text variant="caption" tone="muted">
              {detail}
            </Text>
          ) : null}
        </View>
        {trailing ? <Text variant="label">{trailing}</Text> : null}
        <RadioMark selected={selected} />
      </Row>
      {selected ? children : null}
    </Pressable>
  );
}

function RadioMark({ selected }: { selected: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: selected ? colors.selectedEdge : colors.inactive,
        backgroundColor: selected ? colors.selectedEdge : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {selected ? (
        <Check color={colors.surface} size={14} strokeWidth={3} />
      ) : null}
    </View>
  );
}

/** 0, 1, 2, 3, 4+ as a row of equal buttons. Nothing is picked until the rider picks. */
export function NumberChoice({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: "row", gap: space.sm }}
    >
      {[0, 1, 2, 3, 4].map((n) => {
        const selected = value === n;
        const text = n === 4 ? "4+" : String(n);
        return (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityLabel={`${label}: ${text}`}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(n)}
            testID={testID ? `${testID}-${n}` : undefined}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 52,
              minWidth: minTouch,
              borderRadius: radius.md,
              borderWidth: selected ? 2 : 1,
              borderColor: selected ? colors.selectedEdge : colors.line,
              backgroundColor: selected ? colors.accentSoft : colors.surface,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text variant="title">{text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A soft panel for a fact the rider should notice: the deposit, the hold, a delay. */
export function Note({
  icon: Icon,
  title,
  children,
  tone = "info",
  style,
  testID,
}: {
  icon?: IconComponent;
  title?: string;
  children?: ReactNode;
  tone?: "info" | "warning" | "danger";
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors } = useTheme();
  const bg = {
    info: colors.mist,
    warning: colors.accentSoft,
    danger: colors.surface,
  }[tone];
  const fg = tone === "danger" ? colors.dangerText : colors.link;
  return (
    <View
      testID={testID}
      style={[
        {
          flexDirection: "row",
          gap: space.md,
          padding: space.lg,
          borderRadius: radius.lg,
          backgroundColor: bg,
          borderWidth: tone === "danger" ? 1 : 0,
          borderColor: colors.dangerText,
        },
        style,
      ]}
    >
      {Icon ? <Icon color={fg} size={22} strokeWidth={2.2} /> : null}
      <Stack gap="xs" style={{ flex: 1 }}>
        {title ? <Text variant="subtitle">{title}</Text> : null}
        {typeof children === "string" ? (
          <Text variant="caption" tone="muted">
            {children}
          </Text>
        ) : (
          children
        )}
      </Stack>
    </View>
  );
}

/** A label and value pair on the review and booked screens. */
export function Fact({
  label,
  value,
  testID,
}: {
  label: string;
  value: string;
  testID?: string;
}) {
  return (
    <Stack gap="xs" style={{ minWidth: "45%", flexGrow: 1 }}>
      <Text variant="overline" tone="muted">
        {label.toUpperCase()}
      </Text>
      <Text variant="subtitle" testID={testID}>
        {value}
      </Text>
    </Stack>
  );
}

/** A line in a price breakdown. */
export function MoneyLine({
  label,
  value,
  strong,
  testID,
}: {
  label: string;
  value: string;
  strong?: boolean;
  testID?: string;
}) {
  return (
    <Row gap="md" justify="space-between">
      <Text
        tone={strong ? "default" : "muted"}
        variant={strong ? "subtitle" : "body"}
        style={{ flexShrink: 1 }}
      >
        {label}
      </Text>
      <Text variant={strong ? "title" : "subtitle"} testID={testID}>
        {value}
      </Text>
    </Row>
  );
}
