import {
  Button,
  IconButton,
  Row,
  Stack,
  Text,
  accentGradient,
  space,
  useTheme,
} from "@letsgo/ui";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Check, X } from "lucide-react-native";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CardFrame } from "../../components/booking/cards";
import { Fact } from "../../components/booking/parts";
import { addMinutes, dayKey, formatDay, formatTime } from "../../lib/dates";
import { formatMoney, listSeats, luggageLabel } from "../../lib/pricing";
import { useBooking } from "../../lib/queries";

/** Straight after paying the deposit: the reference and what happens next (FR-R-38). */
export default function BookedScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const booking = useBooking(id);
  const b = booking.data;
  if (!b)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} />
    );
  const d = b.departure;
  const pickup =
    b.pickup.type === "door"
      ? `Door to door · from ${formatTime(addMinutes(d.departsAt, -45))}`
      : `${d.pickupPoint} · ${formatTime(d.departsAt)}`;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <Row
        justify="flex-end"
        style={{ paddingHorizontal: 20, paddingTop: space.sm }}
      >
        <IconButton
          icon={X}
          accessibilityLabel="Close"
          onPress={() => router.dismissTo("/")}
        />
      </Row>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingTop: 0, gap: space.xl }}
      >
        <Stack gap="md" align="center">
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <LinearGradient
              colors={accentGradient}
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
              }}
            />
            <Check color={colors.onAccent} size={36} strokeWidth={3} />
          </View>
          <Text variant="display" center accessibilityRole="header">
            You're booked
          </Text>
          <Text tone="muted" center>
            {`Your seats are yours until the trip leaves. Pay the rest, ${formatMoney(b.price.balanceCents)}, when you board.`}
          </Text>
        </Stack>
        <CardFrame>
          <Stack gap="xs">
            <Text variant="title">
              {d.from.name} → {d.to.name}
            </Text>
            <Text variant="caption" tone="muted">
              {`${formatDay(dayKey(new Date(d.departsAt)))} · ${formatTime(d.departsAt)} → ${formatTime(d.arrivesAt)}`}
            </Text>
          </Stack>
          <Row gap="lg" wrap align="flex-start">
            <Fact label="Reference" value={b.reference} testID="reference" />
            <Fact label="Seats" value={listSeats(b.seats)} />
            <Fact label="Pickup" value={pickup} />
            <Fact label="Bags" value={luggageLabel(b.bags, b.parcels)} />
            <Fact label="Vehicle" value={d.vehicle.plate} />
            <Fact
              label="Deposit paid"
              value={formatMoney(b.price.depositCents)}
            />
            <Fact
              label="At boarding"
              value={formatMoney(b.price.balanceCents)}
              testID="at-boarding"
            />
          </Row>
        </CardFrame>
        <Stack gap="md">
          <Button
            label="Show ticket"
            block
            onPress={() => router.push(`/booking/${b.id}/ticket`)}
          />
          <Button
            label="View booking"
            variant="secondary"
            block
            onPress={() => router.replace(`/booking/${b.id}`)}
          />
        </Stack>
      </ScrollView>
    </SafeAreaView>
  );
}
