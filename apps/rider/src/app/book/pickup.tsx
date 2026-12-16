import { Stack, Text, TextField } from "@letsgo/ui";
import { useRouter } from "expo-router";
import { DoorOpen, MapPin } from "lucide-react-native";
import { useState } from "react";
import {
  ChoiceCard,
  SectionLabel,
  StepScreen,
} from "../../components/booking/parts";
import { useBookingDraft } from "../../lib/booking-draft";
import type { StopChoice } from "../../lib/booking-types";
import { addMinutes, formatTime } from "../../lib/dates";
import { formatMoney, priceBooking, seatLabel } from "../../lib/pricing";
import { useBookingSettings } from "../../lib/queries";

/** Door-to-door pickups start this long before the departure leaves. */
const PICKUP_LEAD_MINUTES = 45;

function StopChoices({
  title,
  point,
  pointDetail,
  doorDetail,
  doorFee,
  allowDoor,
  value,
  onChange,
  addressLabel,
  error,
  testID,
  extraNote,
}: {
  title: string;
  point: string;
  pointDetail: string;
  doorDetail: string;
  doorFee: string;
  allowDoor: boolean;
  value: StopChoice;
  onChange: (choice: StopChoice) => void;
  addressLabel: string;
  error?: string;
  testID: string;
  extraNote?: string;
}) {
  const address = value.type === "door" ? value.address : "";
  return (
    <Stack gap="sm" accessibilityRole="radiogroup" accessibilityLabel={title}>
      <SectionLabel>{title}</SectionLabel>
      <ChoiceCard
        icon={MapPin}
        title={point}
        detail={pointDetail}
        selected={value.type === "point"}
        onPress={() => onChange({ type: "point" })}
        testID={`${testID}-point`}
      />
      {allowDoor ? (
        <ChoiceCard
          icon={DoorOpen}
          title="Door to door"
          detail={`${doorDetail} · +${doorFee}`}
          selected={value.type === "door"}
          onPress={() => onChange({ type: "door", address })}
          testID={`${testID}-door`}
        >
          <TextField
            label={addressLabel}
            value={address}
            onChangeText={(text) => onChange({ type: "door", address: text })}
            placeholder="Street, number and area"
            error={error}
            testID={`${testID}-address`}
          />
          {extraNote ? (
            <Text variant="caption" tone="muted">
              {extraNote}
            </Text>
          ) : null}
        </ChoiceCard>
      ) : (
        <Text variant="caption" tone="muted">
          This trip doesn't offer door to door.
        </Text>
      )}
    </Stack>
  );
}

/** Pickup point or door to door, at each end (FR-R-32). */
export default function PickupScreen() {
  const router = useRouter();
  const {
    departure: d,
    seats,
    pickup,
    dropoff,
    setPickup,
    setDropoff,
  } = useBookingDraft();
  const settings = useBookingSettings();
  const [tried, setTried] = useState(false);
  if (!d || !settings.data)
    return <StepScreen title="Pickup and drop-off">{null}</StepScreen>;
  const fee = formatMoney(settings.data.doorToDoorCents);
  const price = priceBooking(settings.data, {
    seatPriceCents: d.seatPriceCents,
    seats: seats.length,
    pickup: pickup.type,
    dropoff: dropoff.type,
  });
  const missing = (c: StopChoice) =>
    c.type === "door" && c.address.trim().length < 5;
  const pickupError =
    tried && missing(pickup)
      ? "Enter the address the driver should come to"
      : undefined;
  const dropoffError =
    tried && missing(dropoff) ? "Enter the address you're going to" : undefined;
  const parts = [
    pickup.type === "door" ? "pickup" : null,
    dropoff.type === "door" ? "drop-off" : null,
  ].filter(Boolean);

  return (
    <StepScreen
      title="Pickup and drop-off"
      summary={`${seatLabel(seats)}${parts.length ? ` · ${parts.join(" and ")}` : ""}`}
      amount={formatMoney(price.fareCents + price.doorFeeCents)}
      action={{
        label: "Continue",
        onPress: () => {
          setTried(true);
          if (missing(pickup) || missing(dropoff)) return;
          router.push("/book/luggage");
        },
      }}
    >
      <StopChoices
        title={`Pickup in ${d.from.name}`}
        point={d.pickupPoint}
        pointDetail="Meet the car at the pickup point · Free"
        doorDetail="The driver collects you"
        doorFee={fee}
        allowDoor={d.doorToDoor}
        value={pickup}
        onChange={setPickup}
        addressLabel="Where should the driver collect you?"
        error={pickupError}
        testID="pickup"
        extraNote={`Pickup starts from ${formatTime(addMinutes(d.departsAt, -PICKUP_LEAD_MINUTES))}. The driver calls when close.`}
      />
      <StopChoices
        title={`Drop-off in ${d.to.name}`}
        point={d.dropoffPoint}
        pointDetail="Get off at the drop-off point · Free"
        doorDetail="Taken to your address"
        doorFee={fee}
        allowDoor={d.doorToDoor}
        value={dropoff}
        onChange={setDropoff}
        addressLabel="Where are you going?"
        error={dropoffError}
        testID="dropoff"
      />
    </StepScreen>
  );
}
