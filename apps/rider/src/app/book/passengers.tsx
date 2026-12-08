import { Row, Stack, Text, TextField, useTheme } from "@letsgo/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { CardFrame, Pill } from "../../components/booking/cards";
import { StepScreen } from "../../components/booking/parts";
import { useBookingDraft } from "../../lib/booking-draft";
import {
  formatInternational,
  formatLocal,
  phoneProblem,
} from "../../lib/phone";
import { formatMoney, priceBooking } from "../../lib/pricing";
import { useLocalProfile } from "../../lib/profile";
import { useBookingSettings } from "../../lib/queries";
import { useSession } from "../../lib/session";

/**
 * Who's travelling (FR-R-34). The rider takes the first seat; every other passenger
 * needs a name and phone number so they get their own ticket by SMS.
 */
export default function PassengersScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const draft = useBookingDraft();
  const settings = useBookingSettings();
  const phone = useSession((s) => s.phone) ?? "";
  const { firstName, lastName } = useLocalProfile();
  const [tried, setTried] = useState(false);
  const d = draft.departure;
  if (!d || !settings.data)
    return <StepScreen title="Who's travelling?">{null}</StepScreen>;
  const [mine, ...others] = draft.seats;
  const riderName = [firstName, lastName].filter(Boolean).join(" ");
  const price = priceBooking(settings.data, {
    seatPriceCents: d.seatPriceCents,
    seats: draft.seats.length,
    pickup: draft.pickup.type,
    dropoff: draft.dropoff.type,
    bags: draft.bags ?? 0,
    parcels: draft.parcels ?? 0,
  });

  const problems = Object.fromEntries(
    others.map((seat) => {
      const p = draft.others[seat] ?? { name: "", phone: "" };
      return [
        seat,
        {
          name: p.name.trim().length < 2 ? "Enter their full name" : undefined,
          phone: phoneProblem(p.phone) ?? undefined,
        },
      ];
    }),
  );
  const valid = others.every(
    (seat) => !problems[seat]?.name && !problems[seat]?.phone,
  );

  return (
    <StepScreen
      title="Who's travelling?"
      summary={`${draft.seats.length} ${draft.seats.length === 1 ? "passenger" : "passengers"}`}
      amount={formatMoney(price.totalCents)}
      action={{
        label: "Continue",
        onPress: () => {
          setTried(true);
          if (valid) router.push("/book/review");
        },
      }}
    >
      <Text tone="muted">The driver checks names when you board.</Text>
      <CardFrame>
        <Row gap="md">
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: colors.accentSoft,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text variant="label">
              {(firstName ?? "").slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <Stack style={{ flex: 1 }}>
            <Text variant="subtitle">{riderName}</Text>
            <Text variant="caption" tone="muted">
              You · {formatInternational(phone)}
            </Text>
          </Stack>
          <Pill text={`Seat ${mine}`} tone="info" />
        </Row>
      </CardFrame>
      {others.map((seat, i) => {
        const p = draft.others[seat] ?? { name: "", phone: "" };
        const firstOf = p.name.trim().split(/\s+/)[0];
        return (
          <CardFrame key={seat} testID={`passenger-${seat}`}>
            <Row justify="space-between">
              <Text variant="subtitle">
                {i === 0 ? "Second passenger" : `Passenger ${i + 2}`}
              </Text>
              <Pill text={`Seat ${seat}`} tone="info" />
            </Row>
            <TextField
              label="Full name"
              value={p.name}
              onChangeText={(name) => draft.setOther(seat, { name })}
              autoCapitalize="words"
              error={tried ? problems[seat]?.name : undefined}
              testID={`name-${seat}`}
            />
            <TextField
              label="Phone number"
              value={formatLocal(p.phone)}
              onChangeText={(text) => draft.setOther(seat, { phone: text })}
              keyboardType="phone-pad"
              prefix={<Text tone="muted">+264</Text>}
              placeholder="81 234 5678"
              error={tried ? problems[seat]?.phone : undefined}
              testID={`phone-${seat}`}
            />
            <Text variant="caption" tone="muted">
              {`We'll text ${firstOf || "them"} their ticket.`}
            </Text>
          </CardFrame>
        );
      })}
    </StepScreen>
  );
}
