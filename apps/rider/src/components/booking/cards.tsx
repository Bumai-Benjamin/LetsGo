import { Row, Stack, Text, fonts, radius, space, useTheme } from "@letsgo/ui";
import { BusFront, CarFront, Star } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import type {
  Booking,
  DepartureSummary,
  VehicleKind,
} from "../../lib/booking-types";
import { dayKey, formatDay, formatDuration, formatTime } from "../../lib/dates";
import { formatMoney, seatLabel } from "../../lib/pricing";

const kindName: Record<VehicleKind, string> = {
  sedan: "Sedan",
  hatchback: "Hatchback",
  minibus: "Minibus",
  bus: "Bus",
};

export function VehicleIcon({
  kind,
  color,
  size = 22,
}: {
  kind: VehicleKind;
  color: string;
  size?: number;
}) {
  const Icon = kind === "minibus" || kind === "bus" ? BusFront : CarFront;
  return <Icon color={color} size={size} strokeWidth={2.2} />;
}

/** "6 of 14 seats left", "Almost full · 1 left" or "Full" (FR-R-26). */
export function seatsLeftLabel(
  d: Pick<DepartureSummary, "seatsLeft" | "seatCount">,
): {
  text: string;
  tone: "good" | "low" | "full";
} {
  if (d.seatsLeft <= 0) return { text: "Full", tone: "full" };
  if (d.seatsLeft <= 2)
    return { text: `Almost full · ${d.seatsLeft} left`, tone: "low" };
  return { text: `${d.seatsLeft} of ${d.seatCount} seats left`, tone: "good" };
}

export function Pill({
  text,
  tone,
  testID,
}: {
  text: string;
  tone: "good" | "low" | "full" | "info" | "danger";
  testID?: string;
}) {
  const { colors, scheme } = useTheme();
  const dark = scheme === "dark";
  const look = {
    good: {
      bg: dark ? "#183527" : "#E3F4EA",
      fg: dark ? "#7FD3A2" : "#1B6B44",
    },
    low: { bg: colors.accentSoft, fg: dark ? "#FFD666" : "#7A5200" },
    full: { bg: colors.mist, fg: colors.textMuted },
    info: { bg: colors.mist, fg: colors.link },
    danger: { bg: dark ? "#3A1C1C" : "#FDECEC", fg: colors.dangerText },
  }[tone];
  return (
    <View
      testID={testID}
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: space.md,
        paddingVertical: space.xs,
        borderRadius: radius.pill,
        backgroundColor: look.bg,
      }}
    >
      <Text
        variant="caption"
        style={{ color: look.fg, fontFamily: fonts.semibold }}
      >
        {text}
      </Text>
    </View>
  );
}

export function CardFrame({
  onPress,
  accessibilityLabel,
  children,
  testID,
  dimmed,
}: {
  onPress?: () => void;
  accessibilityLabel?: string;
  children: ReactNode;
  testID?: string;
  dimmed?: boolean;
}) {
  const { colors } = useTheme();
  const style = {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    gap: space.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
    opacity: dimmed ? 0.7 : 1,
  } as const;
  if (!onPress)
    return (
      <View style={style} testID={testID}>
        {children}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        style,
        { opacity: pressed ? 0.85 : style.opacity },
      ]}
    >
      {children}
    </Pressable>
  );
}

/** One departure in the list of trips between two towns (FR-R-25). */
export function DepartureCard({
  departure: d,
  doorFeeCents,
  onPress,
  action,
}: {
  departure: DepartureSummary;
  doorFeeCents?: number;
  onPress?: () => void;
  action?: ReactNode;
}) {
  const { colors } = useTheme();
  const seats = seatsLeftLabel(d);
  const pickup = d.doorToDoor
    ? `${d.pickupPoint} · door to door${doorFeeCents ? ` +${formatMoney(doorFeeCents)}` : ""}`
    : `${d.pickupPoint} only`;
  return (
    <CardFrame
      onPress={onPress}
      dimmed={seats.tone === "full"}
      testID={`departure-${formatTime(d.departsAt)}`}
      accessibilityLabel={`${formatTime(d.departsAt)}, ${d.vehicle.make} ${d.vehicle.model}, ${formatMoney(d.seatPriceCents)} a seat, ${seats.text}`}
    >
      <Row gap="md" align="flex-start">
        <Stack gap="xs" style={{ flex: 1 }}>
          <Text variant="display" style={{ fontSize: 26, lineHeight: 30 }}>
            {formatTime(d.departsAt)}
          </Text>
          <Text variant="caption" tone="muted">
            Arrives {formatTime(d.arrivesAt)} ·{" "}
            {formatDuration(d.departsAt, d.arrivesAt)}
          </Text>
        </Stack>
        <Stack gap="xs" align="flex-end">
          <Text variant="title">{formatMoney(d.seatPriceCents)}</Text>
          <Text variant="caption" tone="muted">
            a seat
          </Text>
        </Stack>
      </Row>
      <Row gap="md">
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: colors.mist,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <VehicleIcon kind={d.vehicle.kind} color={colors.link} />
        </View>
        <Stack style={{ flex: 1 }}>
          <Text variant="subtitle">
            {d.vehicle.make} {d.vehicle.model}
          </Text>
          <Row gap="xs">
            <Text variant="caption" tone="muted">
              {kindName[d.vehicle.kind]} · {d.driver.name} ·{" "}
              {d.driver.rating.toFixed(1)}
            </Text>
            <Star color={colors.accentEdge} fill={colors.accent} size={12} />
          </Row>
        </Stack>
      </Row>
      <Text variant="caption" tone="muted">
        {pickup}
      </Text>
      <Row gap="md" justify="space-between">
        <Pill text={seats.text} tone={seats.tone} />
        {action}
      </Row>
    </CardFrame>
  );
}

export const statusText: Record<
  Booking["status"],
  { text: string; tone: "good" | "info" | "danger" | "full" }
> = {
  booked: { text: "Booked", tone: "good" },
  boarded: { text: "On the way", tone: "info" },
  completed: { text: "Done", tone: "full" },
  cancelled: { text: "Cancelled", tone: "full" },
  no_show: { text: "Missed", tone: "danger" },
  refunded: { text: "Trip cancelled", tone: "danger" },
};

/** One booking on the Trips tab. */
export function BookingCard({
  booking: b,
  onPress,
}: {
  booking: Booking;
  onPress: () => void;
}) {
  const status =
    b.status === "booked" && b.departure.delayMinutes > 0
      ? { text: `${b.departure.delayMinutes} min late`, tone: "low" as const }
      : statusText[b.status];
  return (
    <CardFrame
      onPress={onPress}
      testID={`booking-${b.reference}`}
      accessibilityLabel={`${b.departure.from.name} to ${b.departure.to.name}, ${formatDay(dayKey(new Date(b.departure.departsAt)))} at ${formatTime(b.departure.departsAt)}, ${status.text}`}
    >
      <Row gap="md" justify="space-between">
        <Text variant="label" tone="muted">
          {formatDay(dayKey(new Date(b.departure.departsAt)))} ·{" "}
          {formatTime(b.departure.departsAt)}
        </Text>
        <Pill text={status.text} tone={status.tone} />
      </Row>
      <Text variant="title">
        {b.departure.from.name} → {b.departure.to.name}
      </Text>
      <Text variant="caption" tone="muted">
        {seatLabel(b.seats)} · {b.departure.vehicle.make}{" "}
        {b.departure.vehicle.model} · {b.reference}
      </Text>
    </CardFrame>
  );
}
