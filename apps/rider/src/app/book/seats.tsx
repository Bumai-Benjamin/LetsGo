import {
  Button,
  ErrorState,
  Skeleton,
  SkeletonGroup,
  Stack,
  Text,
} from "@letsgo/ui";
import { useRouter } from "expo-router";
import { TriangleAlert } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pill } from "../../components/booking/cards";
import { Note, StepScreen } from "../../components/booking/parts";
import { SeatMap } from "../../components/booking/seat-map";
import { getBackend } from "../../lib/backend";
import { useBookingDraft } from "../../lib/booking-draft";
import { formatTime } from "../../lib/dates";
import { formatMoney, listSeats, seatLabel } from "../../lib/pricing";
import { useDeparture } from "../../lib/queries";
import { ApiError } from "../../lib/types";

const newKey = () =>
  `hold-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Pick exact seats on the live seat map (FR-R-30). Continue holds them for 10 minutes
 * while the rider finishes (FR-R-35); a seat someone else took first is let go and the
 * rider is told straight away (FR-R-31).
 */
export default function SeatsScreen() {
  const router = useRouter();
  const draft = useBookingDraft();
  const live = useDeparture(draft.departure?.id);
  const d = live.data ?? draft.departure;
  const [lost, setLost] = useState<number[]>([]);
  const [holding, setHolding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { seats, setSeats, toggleSeat } = draft;

  // A chosen seat that the live map now shows as taken is let go at once.
  useEffect(() => {
    if (!live.data) return;
    const gone = seats.filter(
      (seat) =>
        live.data.takenSeats.includes(seat) &&
        !draft.hold?.seats.includes(seat),
    );
    if (gone.length > 0) {
      setSeats(seats.filter((seat) => !gone.includes(seat)));
      setLost(gone);
    }
  }, [live.data, seats, setSeats, draft.hold]);

  if (!d) {
    return (
      <StepScreen title="Choose seats">
        <ErrorState
          title="Choose a trip first"
          message="Go back and pick a trip."
          onRetry={() => router.back()}
        />
      </StepScreen>
    );
  }

  // Seats in this rider's own hold show as theirs, not taken.
  const taken = d.takenSeats.filter(
    (seat) => !draft.hold?.seats.includes(seat),
  );
  const free = d.seatCount - taken.length - seats.length;
  const sedanFront = d.vehicle.seatLayout === "sedan_4" && seats.includes(1);

  const hold = async () => {
    setError(null);
    const same =
      draft.hold &&
      draft.hold.departureId === d.id &&
      draft.hold.seats.join() === seats.join() &&
      new Date(draft.hold.heldUntil).getTime() > Date.now() + 60_000;
    if (same) {
      router.push("/book/pickup");
      return;
    }
    setHolding(true);
    try {
      if (draft.hold)
        await getBackend()
          .releaseHold(draft.hold.id)
          .catch(() => undefined);
      const hold = await getBackend().holdSeats(d.id, seats, newKey());
      draft.setHold(hold);
      router.push("/book/pickup");
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "SEAT_TAKEN") {
        const gone = (cause as ApiError & { seats?: number[] }).seats ?? [];
        setSeats(seats.filter((seat) => !gone.includes(seat)));
        setLost(gone);
        void live.refetch();
      } else {
        setError(
          cause instanceof Error
            ? cause.message
            : "Couldn't hold your seats. Try again.",
        );
      }
    } finally {
      setHolding(false);
    }
  };

  return (
    <StepScreen
      title={
        seats.length > 1 || d.seatCount > 4 ? "Choose seats" : "Choose a seat"
      }
      subtitle={`${formatTime(d.departsAt)} · ${d.vehicle.make} ${d.vehicle.model} · ${d.vehicle.plate}`}
      headerRight={<Pill text="Live" tone="good" />}
      summary={seats.length ? seatLabel(seats) : "No seats chosen"}
      amount={
        seats.length ? formatMoney(d.seatPriceCents * seats.length) : undefined
      }
      action={{
        label: "Continue",
        onPress: hold,
        disabled: seats.length === 0,
        loading: holding,
      }}
    >
      {lost.length > 0 ? (
        <Note
          icon={TriangleAlert}
          tone="warning"
          title={`${seatLabel(lost)} ${lost.length === 1 ? "was" : "were"} just taken`}
          testID="seat-taken"
        >
          <Stack gap="sm">
            <Text variant="caption" tone="muted">
              {`Someone else booked ${lost.length === 1 ? "it" : "them"} a moment ago.${seats.length ? ` ${seatLabel(seats)} ${seats.length === 1 ? "is" : "are"} still yours. Pick another seat to sit together.` : " Pick another seat."}`}
            </Text>
            <Button
              label="Pick another"
              variant="secondary"
              size="medium"
              onPress={() => setLost([])}
            />
          </Stack>
        </Note>
      ) : null}
      {live.isPending && !draft.departure?.seatMap.length ? (
        <SkeletonGroup label="Loading seats" testID="seats-loading">
          <Skeleton width="100%" height={360} rounded={36} />
        </SkeletonGroup>
      ) : (
        <SeatMap
          rows={d.seatMap}
          taken={taken}
          chosen={seats}
          onToggle={(seat) => {
            setLost([]);
            toggleSeat(seat);
          }}
        />
      )}
      {sedanFront ? (
        <Note title="Front seat, next to the driver">
          {free === 0
            ? "The last free seat in this car."
            : "Sits beside the driver."}
        </Note>
      ) : (
        <Text variant="caption" tone="muted" center testID="seats-free">
          {free <= 0
            ? "No more free seats"
            : `${free} ${seats.length ? "more " : ""}${free === 1 ? "seat" : "seats"} free · tap a seat to add or remove it`}
        </Text>
      )}
      {error ? (
        <Text tone="danger" testID="hold-error">
          {error}
        </Text>
      ) : null}
      {seats.length > 0 &&
      draft.hold &&
      draft.hold.seats.join() !== seats.join() ? (
        <Text variant="caption" tone="muted" center>
          {`Seats ${listSeats(draft.hold.seats)} stay held until you continue.`}
        </Text>
      ) : null}
    </StepScreen>
  );
}
