import { Row, Stack, Text, useTheme } from "@letsgo/ui";
import { useRouter, type Href } from "expo-router";
import { CreditCard, Timer } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable } from "react-native";
import { CardFrame } from "../../components/booking/cards";
import { MoneyLine, Note, StepScreen } from "../../components/booking/parts";
import { getBackend } from "../../lib/backend";
import { draftPassengers, useBookingDraft } from "../../lib/booking-draft";
import {
  dayKey,
  formatCountdown,
  formatDay,
  formatTime,
} from "../../lib/dates";
import {
  formatMoney,
  listSeats,
  luggageLabel,
  priceBooking,
  seatLabel,
} from "../../lib/pricing";
import { useLocalProfile } from "../../lib/profile";
import { rememberBooking, useBookingSettings } from "../../lib/queries";
import { ApiError } from "../../lib/types";

/** Milliseconds left on the seat hold, ticking every second. */
function useTimeLeft(until: string | undefined): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return until ? new Date(until).getTime() - now : 0;
}

function ReviewRow({
  title,
  detail,
  href,
  testID,
}: {
  title: string;
  detail: string;
  href: Href;
  testID?: string;
}) {
  const router = useRouter();
  return (
    <Row gap="md" align="center" testID={testID}>
      <Stack style={{ flex: 1 }}>
        <Text variant="subtitle">{title}</Text>
        <Text variant="caption" tone="muted">
          {detail}
        </Text>
      </Stack>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Change ${title.toLowerCase()}`}
        onPress={() => router.dismissTo(href)}
        style={{
          minHeight: 44,
          minWidth: 44,
          justifyContent: "center",
          alignItems: "flex-end",
        }}
      >
        <Text variant="label" tone="link">
          Change
        </Text>
      </Pressable>
    </Row>
  );
}

/**
 * Everything at a glance, the price split into the deposit now and the rest at boarding
 * (FR-R-36), and the deposit paid by card (FR-R-37).
 */
export default function ReviewScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const draft = useBookingDraft();
  const settings = useBookingSettings();
  const { firstName, lastName } = useLocalProfile();
  const left = useTimeLeft(draft.hold?.heldUntil);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const key = useRef(
    `booking-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  const d = draft.departure;

  if (!d || !settings.data || !draft.hold)
    return <StepScreen title="Review and pay">{null}</StepScreen>;
  const s = settings.data;
  const bags = draft.bags ?? 0;
  const parcels = draft.parcels ?? 0;
  const price = priceBooking(s, {
    seatPriceCents: d.seatPriceCents,
    seats: draft.seats.length,
    pickup: draft.pickup.type,
    dropoff: draft.dropoff.type,
    bags,
    parcels,
  });
  const lapsed = expired || left <= 0;
  const passengers = draftPassengers(draft, {
    name: [firstName, lastName].filter(Boolean).join(" "),
    phone: "",
  });
  const names = passengers.map((p) => p.name.split(" ")[0]).join(" and ");
  const extras = [
    draft.pickup.type === "door" || draft.dropoff.type === "door"
      ? "door to door"
      : null,
    price.extraBags
      ? `${price.extraBags} extra ${price.extraBags === 1 ? "bag" : "bags"}`
      : null,
    parcels ? `${parcels} ${parcels === 1 ? "parcel" : "parcels"}` : null,
  ].filter(Boolean);
  const stopText = (type: "point" | "door", point: string, address: string) =>
    type === "door" ? `Door to door · ${address}` : point;

  const pay = async () => {
    setPaying(true);
    setError(null);
    try {
      const booking = await getBackend().book(
        {
          holdId: draft.hold!.id,
          pickup: draft.pickup,
          dropoff: draft.dropoff,
          bags,
          parcels,
          ...(draft.largeItems.trim()
            ? { largeItems: draft.largeItems.trim() }
            : {}),
          passengers,
        },
        key.current,
      );
      rememberBooking(booking);
      draft.reset();
      router.replace(`/book/booked?id=${encodeURIComponent(booking.id)}`);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "HOLD_EXPIRED")
        setExpired(true);
      else
        setError(
          cause instanceof Error
            ? cause.message
            : "The payment didn't go through. Try again.",
        );
      setPaying(false);
    }
  };

  return (
    <StepScreen
      title="Review and pay"
      action={
        lapsed
          ? {
              label: "Pick seats",
              onPress: () => router.dismissTo("/book/seats"),
              testID: "pick-again",
            }
          : {
              label: `Pay ${formatMoney(price.depositCents)}`,
              onPress: pay,
              loading: paying,
              testID: "pay",
            }
      }
    >
      {lapsed ? (
        <Note
          icon={Timer}
          tone="danger"
          title="Your seats were let go"
          testID="hold-expired"
        >
          {`Seats are held for ${s.holdMinutes} minutes while you pay. Pick them again; nothing was charged.`}
        </Note>
      ) : (
        <Note icon={Timer} tone="warning" testID="hold-timer">
          <Text variant="label">
            {`Pay the deposit within ${formatCountdown(left)} to keep ${draft.seats.length === 1 ? "seat" : "seats"} ${listSeats(draft.seats)}`}
          </Text>
        </Note>
      )}

      <CardFrame>
        <Stack gap="xs">
          <Text variant="title">
            {d.from.name} → {d.to.name}
          </Text>
          <Text variant="caption" tone="muted">
            {`${formatDay(dayKey(new Date(d.departsAt)))} · ${formatTime(d.departsAt)} → ${formatTime(d.arrivesAt)} · ${d.vehicle.make} ${d.vehicle.model}`}
          </Text>
        </Stack>
        <ReviewRow
          title={seatLabel(draft.seats)}
          detail={names}
          href="/book/seats"
          testID="review-seats"
        />
        <ReviewRow
          title={stopText(
            draft.pickup.type,
            d.pickupPoint,
            draft.pickup.type === "door" ? draft.pickup.address : "",
          )}
          detail={`Drop-off: ${stopText(draft.dropoff.type, d.dropoffPoint, draft.dropoff.type === "door" ? draft.dropoff.address : "")}`}
          href="/book/pickup"
        />
        <ReviewRow
          title={luggageLabel(bags, parcels)}
          detail={`Plus anything large: ${draft.largeItems.trim() || "none"}`}
          href="/book/luggage"
        />
      </CardFrame>

      <CardFrame>
        <MoneyLine
          label={`${draft.seats.length} ${draft.seats.length === 1 ? "seat" : "seats"} × ${formatMoney(d.seatPriceCents)}${extras.length ? ` · ${extras.join(" · ")}` : ""}`}
          value={formatMoney(price.totalCents)}
          testID="total"
        />
        <MoneyLine
          label={`Deposit now · ${Math.round(s.depositRate * 100)}% of seat fares`}
          value={formatMoney(price.depositCents)}
          strong
          testID="deposit"
        />
        <MoneyLine
          label="Pay when you board"
          value={formatMoney(price.balanceCents)}
          testID="balance"
        />
      </CardFrame>

      <Row gap="md">
        <CreditCard color={colors.link} size={22} />
        <Stack style={{ flex: 1 }}>
          <Text variant="subtitle">Card</Text>
          <Text variant="caption" tone="muted">
            Visa or Mastercard, for the deposit
          </Text>
        </Stack>
      </Row>

      <Text variant="caption" tone="muted">
        The deposit keeps your seats until the trip leaves. It isn't refunded if
        you cancel or miss the trip.
      </Text>
      {error ? (
        <Text tone="danger" testID="pay-error">
          {error}
        </Text>
      ) : null}
    </StepScreen>
  );
}
