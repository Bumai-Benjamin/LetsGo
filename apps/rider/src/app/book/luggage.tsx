import { Stack, Text, TextField } from "@letsgo/ui";
import { useRouter } from "expo-router";
import { CardFrame } from "../../components/booking/cards";
import { NumberChoice, StepScreen } from "../../components/booking/parts";
import { useBookingDraft } from "../../lib/booking-draft";
import { formatMoney, luggageLabel, priceBooking } from "../../lib/pricing";
import { useBookingSettings } from "../../lib/queries";

/**
 * Bags and parcels are always counted (FR-R-33): Continue waits until the rider picks a
 * number for each, 0 included, so the driver can plan the space.
 */
export default function LuggageScreen() {
  const router = useRouter();
  const {
    departure: d,
    seats,
    pickup,
    dropoff,
    bags,
    parcels,
    largeItems,
    setLuggage,
  } = useBookingDraft();
  const settings = useBookingSettings();
  if (!d || !settings.data)
    return <StepScreen title="Bags and parcels">{null}</StepScreen>;
  const s = settings.data;
  const included = seats.length * s.bagsIncludedPerSeat;
  const price = priceBooking(s, {
    seatPriceCents: d.seatPriceCents,
    seats: seats.length,
    pickup: pickup.type,
    dropoff: dropoff.type,
    bags: bags ?? 0,
    parcels: parcels ?? 0,
  });
  const ready = bags !== null && parcels !== null;

  return (
    <StepScreen
      title="Bags and parcels"
      summary={ready ? luggageLabel(bags, parcels) : "Pick a number for each"}
      amount={formatMoney(price.totalCents)}
      action={{
        label: "Continue",
        disabled: !ready,
        onPress: () => router.push("/book/passengers"),
      }}
    >
      <Text tone="muted">
        Count everything you're bringing, so the driver can plan the space. Pick
        0 if you have none.
      </Text>
      <CardFrame>
        <Stack gap="xs">
          <Text variant="subtitle">Bags</Text>
          <Text variant="caption" tone="muted">
            {`Suitcases, backpacks and handbags. ${included} ${included === 1 ? "is" : "are"} included for ${seats.length} ${seats.length === 1 ? "seat" : "seats"}; more are ${formatMoney(s.extraBagCents)} each.`}
          </Text>
        </Stack>
        <NumberChoice
          label="Bags"
          value={bags}
          onChange={(n) => setLuggage({ bags: n })}
          testID="bags"
        />
      </CardFrame>
      <CardFrame>
        <Stack gap="xs">
          <Text variant="subtitle">Parcels</Text>
          <Text variant="caption" tone="muted">
            {`Boxes or items you're carrying or sending. ${formatMoney(s.parcelCents)} each.`}
          </Text>
        </Stack>
        <NumberChoice
          label="Parcels"
          value={parcels}
          onChange={(n) => setLuggage({ parcels: n })}
          testID="parcels"
        />
      </CardFrame>
      <TextField
        label="Anything large? (optional)"
        value={largeItems}
        onChangeText={(text) => setLuggage({ largeItems: text })}
        placeholder="Like a cooler box or a bicycle"
        testID="large-items"
      />
      {price.extraBags > 0 ? (
        <Text variant="caption" tone="muted" testID="extra-bags">
          {`${price.extraBags} extra ${price.extraBags === 1 ? "bag" : "bags"} · paid at boarding`}
        </Text>
      ) : null}
    </StepScreen>
  );
}
