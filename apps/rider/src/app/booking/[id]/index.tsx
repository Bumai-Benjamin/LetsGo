import {
  Button,
  ConfirmDialog,
  ErrorState,
  ListRow,
  Row,
  RowGroup,
  SkeletonGroup,
  SkeletonText,
  Stack,
  Text,
  space,
  useTheme,
  useToast,
} from "@letsgo/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Check,
  CircleAlert,
  Clock,
  QrCode,
  Star,
  Wallet,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  CardFrame,
  Pill,
  VehicleIcon,
} from "../../../components/booking/cards";
import {
  BackHeader,
  MoneyLine,
  Note,
  SectionLabel,
} from "../../../components/booking/parts";
import { useBookingDraft } from "../../../lib/booking-draft";
import type { Booking } from "../../../lib/booking-types";
import {
  addMinutes,
  dayKey,
  daysFromToday,
  formatDay,
  formatTime,
} from "../../../lib/dates";
import { formatMoney, listSeats, luggageLabel } from "../../../lib/pricing";
import {
  useBooking,
  useCancelBooking,
  useDepartures,
} from "../../../lib/queries";

const PICKUP_LEAD_MINUTES = 45;

function firstName(name: string) {
  return name.split(" ")[0] ?? name;
}

function Step({
  time,
  was,
  title,
  detail,
  done,
  last,
}: {
  time?: string;
  was?: string;
  title: string;
  detail?: string;
  done?: boolean;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Row gap="md" align="flex-start">
      <Stack style={{ width: 52 }}>
        {done ? (
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 12,
              backgroundColor: colors.link,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Check color={colors.surface} size={14} strokeWidth={3} />
          </View>
        ) : (
          <Text variant="subtitle">{time}</Text>
        )}
        {was ? (
          <Text
            variant="caption"
            tone="muted"
            style={{ textDecorationLine: "line-through" }}
          >
            {was}
          </Text>
        ) : null}
      </Stack>
      <View style={{ alignItems: "center", width: 12, alignSelf: "stretch" }}>
        <View
          style={{
            width: 12,
            height: 12,
            borderRadius: 6,
            marginTop: 6,
            backgroundColor: done ? colors.link : colors.surface,
            borderWidth: 2,
            borderColor: colors.link,
          }}
        />
        {!last ? (
          <View
            style={{
              flex: 1,
              width: 2,
              backgroundColor: colors.line,
              marginTop: 4,
            }}
          />
        ) : null}
      </View>
      <Stack style={{ flex: 1, paddingBottom: space.md }}>
        <Text variant="subtitle">{title}</Text>
        {detail ? (
          <Text variant="caption" tone="muted">
            {detail}
          </Text>
        ) : null}
      </Stack>
    </Row>
  );
}

/** Booked, delayed or on the way: the plan, the driver, the ticket and the balance. */
function ActiveBooking({ b }: { b: Booking }) {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const cancel = useCancelBooking();
  const [asking, setAsking] = useState(false);
  const d = b.departure;
  const delay = d.delayMinutes;
  const shift = (iso: string) => addMinutes(iso, delay);
  const day = dayKey(new Date(d.departsAt));
  const today = daysFromToday(day) === 0;
  const driver = firstName(d.driver.name);
  const pickupAt = addMinutes(d.departsAt, -PICKUP_LEAD_MINUTES);
  const door = b.pickup.type === "door" ? b.pickup.address : null;

  const headline = delay
    ? {
        title: `Running ${delay} minutes late`,
        body: door
          ? `${driver} moved departure to ${formatTime(shift(d.departsAt))} and will now collect you at about ${formatTime(shift(pickupAt))}.`
          : `${driver} moved departure to ${formatTime(shift(d.departsAt))}.`,
      }
    : door
      ? {
          title: today
            ? `Pickup today at ${formatTime(pickupAt)}`
            : `Pickup ${formatDay(day)} at ${formatTime(pickupAt)}`,
          body: `${driver} will collect you from ${door}. Be ready 10 minutes early.`,
        }
      : {
          title: today
            ? `Leaves today at ${formatTime(d.departsAt)}`
            : `Leaves ${formatDay(day)} at ${formatTime(d.departsAt)}`,
          body: `Be at ${d.pickupPoint} 15 minutes early.`,
        };

  return (
    <>
      <Note
        icon={delay ? CircleAlert : Clock}
        tone={delay ? "warning" : "info"}
        title={headline.title}
        testID="booking-headline"
      >
        {headline.body}
      </Note>
      <CardFrame>
        <Step
          done
          title="Booked"
          detail={`${formatDay(dayKey(new Date(b.bookedAt)))} · deposit ${formatMoney(b.price.depositCents)} paid`}
        />
        {door ? (
          <Step
            time={formatTime(shift(pickupAt))}
            was={delay ? formatTime(pickupAt) : undefined}
            title={`Pickup · ${door}`}
            detail="Door to door"
          />
        ) : null}
        <Step
          time={formatTime(shift(d.departsAt))}
          was={delay ? formatTime(d.departsAt) : undefined}
          title={`Leaves ${d.pickupPoint}`}
        />
        <Step
          time={formatTime(shift(d.arrivesAt))}
          was={delay ? formatTime(d.arrivesAt) : undefined}
          title={`Arrives in ${d.to.name}`}
          detail={
            b.dropoff.type === "door"
              ? `Door to door · ${b.dropoff.address}`
              : d.dropoffPoint
          }
          last
        />
      </CardFrame>

      <CardFrame>
        <Row gap="md">
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.accentSoft,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text variant="label">{d.driver.initials}</Text>
          </View>
          <Stack style={{ flex: 1 }}>
            <Row gap="xs">
              <Text variant="subtitle">{d.driver.name}</Text>
              <Text variant="caption" tone="muted">
                {d.driver.rating.toFixed(1)}
              </Text>
              <Star color={colors.accentEdge} fill={colors.accent} size={12} />
            </Row>
            <Text variant="caption" tone="muted">
              {d.vehicle.make} {d.vehicle.model}
            </Text>
          </Stack>
          <Row gap="sm">
            <VehicleIcon kind={d.vehicle.kind} color={colors.link} size={18} />
            <Pill text={d.vehicle.plate} tone="info" />
          </Row>
        </Row>
      </CardFrame>

      <RowGroup>
        <ListRow
          title="Show ticket"
          subtitle={`${b.reference} · ${b.seats.length === 1 ? "seat" : "seats"} ${listSeats(b.seats)}`}
          icon={QrCode}
          onPress={() => router.push(`/booking/${b.id}/ticket`)}
          testID="show-ticket"
        />
        <ListRow
          title={`${formatMoney(b.price.balanceCents)} to pay at boarding`}
          subtitle={`Cash or card · ${luggageLabel(b.bags, b.parcels)}`}
          icon={Wallet}
          onPress={() => router.push(`/booking/${b.id}/ticket`)}
        />
      </RowGroup>

      <Stack gap="md">
        <Button
          label="Get help"
          variant="secondary"
          block
          onPress={() => toast("Help and support open in the next build")}
        />
        <Button
          label="Cancel booking"
          variant="ghost"
          block
          onPress={() => setAsking(true)}
          loading={cancel.isPending}
          testID="cancel-booking"
        />
      </Stack>

      <ConfirmDialog
        visible={asking}
        title="Cancel booking?"
        message={`You'll lose your ${formatMoney(b.price.depositCents)} deposit, and you won't be charged the rest. ${b.seats.length === 1 ? "Seat" : "Seats"} ${listSeats(b.seats)} ${b.seats.length === 1 ? "goes" : "go"} back on sale.`}
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        destructive
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          cancel.mutate(b.id, {
            onSuccess: () => toast("Booking cancelled"),
            onError: (error) =>
              toast(
                error instanceof Error
                  ? error.message
                  : "Couldn't cancel. Try again.",
              ),
          });
        }}
      />
    </>
  );
}

/** The owner or LetsGo cancelled the departure: the deposit comes back (FR-R-40). */
function CancelledByOwner({ b }: { b: Booking }) {
  const router = useRouter();
  const { colors } = useTheme();
  const toast = useToast();
  const d = b.departure;
  const day = dayKey(new Date(d.departsAt));
  const others = useDepartures(d.from.id, d.to.id, day);
  const { setRoute, setDate } = useBookingDraft();
  const list = (others.data?.departures ?? []).filter(
    (o) => o.id !== d.id && o.seatsLeft > 0,
  );
  const openDay = () => {
    setRoute(d.from, d.to);
    setDate(day);
  };
  return (
    <>
      <Note
        icon={CircleAlert}
        tone="danger"
        title="Trip cancelled"
        testID="booking-headline"
      >
        {`${firstName(d.driver.name)} cancelled the ${formatTime(d.departsAt)} trip on ${formatDay(day)}. You'll get your ${formatMoney(b.price.depositCents)} deposit back on your card within 3 days.`}
      </Note>
      {others.isPending ? (
        <SkeletonGroup label="Loading other trips">
          <SkeletonText lines={3} />
        </SkeletonGroup>
      ) : list.length > 0 ? (
        <Stack gap="sm">
          <SectionLabel>Other trips that day</SectionLabel>
          {list.map((o) => (
            <Pressable
              key={o.id}
              accessibilityRole="button"
              onPress={() => {
                openDay();
                router.push(`/book/trip?id=${encodeURIComponent(o.id)}`);
              }}
              style={({ pressed }) => ({
                padding: space.lg,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.surface,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Text variant="subtitle">
                {formatTime(o.departsAt)} · {o.vehicle.make} {o.vehicle.model}
              </Text>
              <Text variant="caption" tone="muted">
                {`${formatMoney(o.seatPriceCents)} a seat · ${o.seatsLeft} of ${o.seatCount} seats left`}
              </Text>
            </Pressable>
          ))}
        </Stack>
      ) : null}
      <Button
        label="See all trips"
        block
        onPress={() => {
          openDay();
          router.push("/book/trips");
        }}
      />
      <Button
        label="Get help"
        variant="secondary"
        block
        onPress={() => toast("Help and support open in the next build")}
      />
    </>
  );
}

/** A finished booking: missed, cancelled by the rider, or done. */
function Finished({ b }: { b: Booking }) {
  const router = useRouter();
  const toast = useToast();
  const { setRoute, setDate } = useBookingDraft();
  const d = b.departure;
  const content = {
    no_show: {
      title: "You missed this trip",
      body: `The ${formatTime(d.departsAt)} trip to ${d.to.name} left without you. The ${formatMoney(b.price.depositCents)} deposit went to the owner, and you weren't charged the rest.`,
    },
    cancelled: {
      title: "You cancelled this booking",
      body: `The ${formatMoney(b.price.depositCents)} deposit went to the owner, and you weren't charged the rest.`,
    },
    completed: {
      title: "Trip done",
      body: `You travelled from ${d.from.name} to ${d.to.name} on ${formatDay(dayKey(new Date(d.departsAt)))}.`,
    },
  }[b.status as "no_show" | "cancelled" | "completed"];
  return (
    <>
      <Note
        icon={b.status === "completed" ? Check : CircleAlert}
        tone={b.status === "completed" ? "info" : "warning"}
        title={content.title}
        testID="booking-headline"
      >
        {content.body}
      </Note>
      <CardFrame>
        {b.status === "completed" ? (
          <>
            <MoneyLine
              label="Deposit paid"
              value={formatMoney(b.price.depositCents)}
            />
            <MoneyLine
              label="Paid at boarding"
              value={formatMoney(b.price.balanceCents)}
            />
          </>
        ) : (
          <>
            <MoneyLine
              label="Deposit kept"
              value={formatMoney(b.price.depositCents)}
            />
            <MoneyLine label="Charged at boarding" value={formatMoney(0)} />
          </>
        )}
      </CardFrame>
      <Button
        label="Book again"
        block
        onPress={() => {
          setRoute(d.from, d.to);
          setDate(dayKey());
          router.push("/book/date");
        }}
      />
      <Button
        label="Get help"
        variant="secondary"
        block
        onPress={() => toast("Help and support open in the next build")}
      />
    </>
  );
}

export default function BookingScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const booking = useBooking(id);
  const b = booking.data;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <BackHeader
        title="Your booking"
        subtitle={
          b
            ? `${b.departure.from.name} → ${b.departure.to.name} · ${b.reference}`
            : undefined
        }
        onBack={() =>
          router.canGoBack() ? router.back() : router.navigate("/trips")
        }
      />
      <ScrollView
        contentContainerStyle={{
          padding: 20,
          paddingTop: space.sm,
          gap: space.lg,
        }}
      >
        {!b ? (
          booking.isError ? (
            <ErrorState
              title="Couldn't load this booking"
              message="Check your connection and try again."
              onRetry={() => void booking.refetch()}
            />
          ) : (
            <SkeletonGroup label="Loading booking" testID="booking-loading">
              <SkeletonText lines={6} />
            </SkeletonGroup>
          )
        ) : b.status === "booked" || b.status === "boarded" ? (
          <ActiveBooking b={b} />
        ) : b.status === "refunded" ? (
          <CancelledByOwner b={b} />
        ) : (
          <Finished b={b} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
