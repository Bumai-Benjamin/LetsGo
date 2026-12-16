import {
  ErrorState,
  Row,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Stack,
  Text,
  radius,
  space,
  useTheme,
} from "@letsgo/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Luggage, ShieldCheck, Star } from "lucide-react-native";
import { View } from "react-native";
import {
  CardFrame,
  Pill,
  VehicleIcon,
  seatsLeftLabel,
} from "../../components/booking/cards";
import { Note, StepScreen } from "../../components/booking/parts";
import { useBookingDraft } from "../../lib/booking-draft";
import type { DepartureDetail } from "../../lib/booking-types";
import { dayKey, formatDay, formatDuration, formatTime } from "../../lib/dates";
import { formatMoney } from "../../lib/pricing";
import { useBookingSettings, useDeparture } from "../../lib/queries";

function Timeline({ d, doorFee }: { d: DepartureDetail; doorFee?: number }) {
  const { colors } = useTheme();
  const door = d.doorToDoor
    ? `Or door to door${doorFee ? `, +${formatMoney(doorFee)}` : ""}`
    : undefined;
  const points = [
    {
      at: d.departsAt,
      place: `${d.from.name} · ${d.pickupPoint}`,
      note: door,
      end: true,
    },
    ...d.stops.map((s) => ({
      at: s.at,
      place: s.name,
      note: `Stop · ${s.waitMinutes} min`,
      end: false,
    })),
    {
      at: d.arrivesAt,
      place: `${d.to.name} · ${d.dropoffPoint.toLowerCase()}`,
      note: door,
      end: true,
    },
  ];
  return (
    <Stack gap="md">
      <Text variant="overline" tone="muted">
        {`${formatDay(dayKey(new Date(d.departsAt)))} · ${formatDuration(d.departsAt, d.arrivesAt)}`.toUpperCase()}
      </Text>
      {points.map((p, i) => (
        <Row key={i} gap="md" align="flex-start">
          <Text variant="subtitle" style={{ width: 52 }}>
            {formatTime(p.at)}
          </Text>
          <View
            style={{ alignItems: "center", width: 14, alignSelf: "stretch" }}
          >
            <View
              style={{
                width: p.end ? 14 : 10,
                height: p.end ? 14 : 10,
                borderRadius: 7,
                marginTop: 5,
                backgroundColor: p.end ? colors.link : colors.surface,
                borderWidth: 2,
                borderColor: colors.link,
              }}
            />
            {i < points.length - 1 ? (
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
          <Stack style={{ flex: 1, paddingBottom: space.sm }}>
            <Text variant="subtitle">{p.place}</Text>
            {p.note ? (
              <Text variant="caption" tone="muted">
                {p.note}
              </Text>
            ) : null}
          </Stack>
        </Row>
      ))}
    </Stack>
  );
}

/** Everything about one departure before choosing seats (FR-R-29). */
export default function TripScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const departure = useDeparture(id);
  const settings = useBookingSettings();
  const chooseDeparture = useBookingDraft((s) => s.chooseDeparture);
  const d = departure.data;
  const s = settings.data;
  const seats = d ? seatsLeftLabel(d) : null;

  return (
    <StepScreen
      title="Trip details"
      summary={seats?.text}
      amount={d ? `${formatMoney(d.seatPriceCents)} a seat` : undefined}
      action={{
        label: "Choose seats",
        disabled: !d || seats?.tone === "full",
        onPress: () => {
          if (!d) return;
          chooseDeparture(d);
          router.push("/book/seats");
        },
      }}
    >
      {departure.isPending ? (
        <SkeletonGroup label="Loading trip details" testID="trip-loading">
          <Stack gap="lg">
            <Skeleton width="100%" height={120} rounded={radius.lg} />
            <SkeletonText lines={5} />
          </Stack>
        </SkeletonGroup>
      ) : departure.isError || !d ? (
        <ErrorState
          title="Couldn't load this trip"
          message="Check your connection and try again."
          onRetry={() => void departure.refetch()}
        />
      ) : (
        <>
          <CardFrame>
            <Row gap="md">
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  backgroundColor: colors.mist,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <VehicleIcon
                  kind={d.vehicle.kind}
                  color={colors.link}
                  size={24}
                />
              </View>
              <Stack style={{ flex: 1 }}>
                <Text variant="title">
                  {d.vehicle.make} {d.vehicle.model}
                </Text>
                <Text variant="caption" tone="muted">
                  {[
                    d.vehicle.kind === "minibus"
                      ? "Minibus"
                      : d.vehicle.kind === "bus"
                        ? "Bus"
                        : d.vehicle.kind === "hatchback"
                          ? "Hatchback"
                          : "Sedan",
                    ...d.features,
                  ].join(" · ")}
                </Text>
              </Stack>
              <Pill text={d.vehicle.plate} tone="info" />
            </Row>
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
                <Text variant="label">{d.driver.initials}</Text>
              </View>
              <Stack style={{ flex: 1 }}>
                <Text variant="subtitle">{d.driver.name}</Text>
                <Row gap="xs">
                  <Text variant="caption" tone="muted">
                    Driver · {d.driver.rating.toFixed(1)}
                  </Text>
                  <Star
                    color={colors.accentEdge}
                    fill={colors.accent}
                    size={12}
                  />
                  <Text variant="caption" tone="muted">
                    · {d.driver.trips} trips
                  </Text>
                </Row>
              </Stack>
              <ShieldCheck
                color={colors.link}
                size={22}
                accessibilityLabel="Permit checked by LetsGo"
              />
            </Row>
          </CardFrame>

          <CardFrame>
            <Timeline d={d} doorFee={s?.doorToDoorCents} />
          </CardFrame>

          {s ? (
            <>
              <Note
                icon={Luggage}
                title={`${s.bagsIncludedPerSeat} bag included per seat`}
              >
                {`Extra bags and parcels are ${formatMoney(s.extraBagCents)} each.`}
              </Note>
              <Note
                tone="warning"
                title={`Book with a ${Math.round(s.depositRate * 100)}% deposit`}
              >
                {`${formatMoney(Math.round(d.seatPriceCents * s.depositRate))} a seat keeps it yours until the trip leaves. Pay the rest when you board.`}
              </Note>
            </>
          ) : null}
        </>
      )}
    </StepScreen>
  );
}
