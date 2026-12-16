import {
  Button,
  ErrorState,
  Row,
  Stack,
  Text,
  space,
  useTheme,
} from "@letsgo/ui";
import { useLocalSearchParams } from "expo-router";
import { Share2 } from "lucide-react-native";
import { ScrollView, Share } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CardFrame, Pill } from "../../../components/booking/cards";
import { BackHeader, MoneyLine } from "../../../components/booking/parts";
import { TicketQr } from "../../../components/booking/ticket-qr";
import { dayKey, formatDay, formatTime } from "../../../lib/dates";
import { formatMoney, listSeats } from "../../../lib/pricing";
import { useBooking } from "../../../lib/queries";

/** The QR ticket the driver scans at boarding. Saved with the booking, so it works offline. */
export default function TicketScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const booking = useBooking(id);
  const b = booking.data;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <BackHeader title="Ticket" />
      {!b ? (
        booking.isError ? (
          <ErrorState
            message="Check your connection and try again."
            onRetry={() => void booking.refetch()}
          />
        ) : null
      ) : (
        <ScrollView
          contentContainerStyle={{
            padding: 20,
            paddingTop: space.sm,
            gap: space.lg,
          }}
        >
          <CardFrame>
            <Stack gap="md" align="center">
              <Text variant="display" testID="ticket-reference">
                {b.reference}
              </Text>
              <TicketQr code={b.ticketCode} />
              <Text tone="muted" center>
                {`Show this to ${b.departure.driver.name.split(" ")[0]} when you board. It works offline.`}
              </Text>
            </Stack>
          </CardFrame>
          <CardFrame>
            {b.passengers.map((p) => (
              <Row key={p.seat} justify="space-between">
                <Text variant="subtitle">{p.name}</Text>
                <Pill text={`Seat ${p.seat}`} tone="info" />
              </Row>
            ))}
            <Text variant="caption" tone="muted">
              {`${b.departure.from.name} → ${b.departure.to.name} · ${formatDay(dayKey(new Date(b.departure.departsAt)))} · ${formatTime(b.departure.departsAt)} · ${b.departure.vehicle.plate}`}
            </Text>
            <MoneyLine
              label="To pay at boarding"
              value={formatMoney(b.price.balanceCents)}
              strong
            />
          </CardFrame>
          <Button
            label="Share ticket"
            variant="secondary"
            icon={Share2}
            block
            onPress={() =>
              void Share.share({
                message: `LetsGo ticket ${b.reference}: ${b.departure.from.name} to ${b.departure.to.name}, ${formatDay(dayKey(new Date(b.departure.departsAt)))} at ${formatTime(b.departure.departsAt)}, seats ${listSeats(b.seats)}, ${b.departure.vehicle.plate}.`,
              })
            }
          />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
