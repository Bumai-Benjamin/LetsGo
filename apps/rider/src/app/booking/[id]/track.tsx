import {
  Button,
  ErrorState,
  IconButton,
  Row,
  SkeletonGroup,
  SkeletonText,
  Stack,
  Text,
  space,
  useTheme,
} from "@letsgo/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, QrCode, Share2, WifiOff } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DriverCard, firstName } from "../../../components/booking/driver-card";
import { Note } from "../../../components/booking/parts";
import { RouteMap } from "../../../components/booking/route-map";
import type {
  Booking,
  Tracking,
  VehicleKind,
} from "../../../lib/booking-types";
import { formatTime } from "../../../lib/dates";
import { useBooking, useTracking } from "../../../lib/queries";
import { askForLocation } from "../../../lib/location";
import { useSos } from "../../../lib/sos";
import { isStale, nextStop } from "../../../lib/tracking";
import { ApiError } from "../../../lib/types";

function vehicleWord(kind: VehicleKind): string {
  return kind === "minibus" ? "minibus" : kind === "bus" ? "bus" : "car";
}

/** The big line and the line under it, for each stage of the trip. */
function trackingHeadline(
  booking: Booking,
  tracking: Tracking,
  now = Date.now(),
): { title: string; detail: string } {
  const d = booking.departure;
  const driver = firstName(d.driver.name);
  const to = d.to.name;
  const leaves = tracking.stops[0]?.at ?? d.departsAt;
  switch (tracking.state) {
    case "not_started":
      return {
        title: `Tracking starts at ${formatTime(tracking.startsAt)}`,
        detail:
          booking.pickup.type === "door"
            ? `You'll see ${driver} on the map from when they set off to collect you.`
            : `You'll see the ${vehicleWord(d.vehicle.kind)} on the map from when it leaves ${d.pickupPoint} at ${formatTime(leaves)}.`,
      };
    case "collecting":
      return {
        title: `Arrive about ${formatTime(tracking.arrivesAt)}`,
        detail: `Collecting riders in ${d.from.name} · leaves ${formatTime(leaves)}`,
      };
    case "arrived":
      return {
        title: `Arrived in ${to}`,
        detail: `${d.dropoffPoint} · ${formatTime(tracking.arrivesAt)}`,
      };
    default: {
      const waiting = tracking.stops.find(
        (stop, i) =>
          i > 0 &&
          i < tracking.stops.length - 1 &&
          now >= new Date(stop.at).getTime() &&
          now < new Date(stop.at).getTime() + stop.waitMinutes * 60_000,
      );
      if (waiting)
        return {
          title: `Arrive about ${formatTime(tracking.arrivesAt)}`,
          detail: `Stopped in ${waiting.name} for ${waiting.waitMinutes} min, then ${to}`,
        };
      const next = nextStop(tracking);
      return {
        title: `Arrive about ${formatTime(tracking.arrivesAt)}`,
        detail:
          next && next.name !== to && next.waitMinutes > 0
            ? `On the way · ${next.waitMinutes} min stop in ${next.name}, then ${to}`
            : `On the way to ${to}`,
      };
    }
  }
}

/** Towns passed, the one coming next, and the rest (the progress line in the sheet). */
function StopProgress({ tracking }: { tracking: Tracking }) {
  const { colors } = useTheme();
  const next = nextStop(tracking);
  const passed = tracking.stops
    .filter((stop) => stop.passed)
    .map((s) => s.name);
  const label = [
    passed.length ? `Passed ${passed.join(", ")}` : null,
    next ? `next ${next.name}` : null,
  ]
    .filter(Boolean)
    .join("; ");
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label || "Not left yet"}
      style={{ flexDirection: "row" }}
      testID="stop-progress"
    >
      {tracking.stops.map((stop, i) => {
        const isNext = stop === next;
        return (
          <View
            key={stop.name}
            style={{ flex: 1, alignItems: "center", gap: space.xs }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                alignSelf: "stretch",
              }}
            >
              <View
                style={{
                  flex: 1,
                  height: 2,
                  backgroundColor:
                    i === 0
                      ? "transparent"
                      : stop.passed || isNext
                        ? colors.link
                        : colors.line,
                }}
              />
              <View
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  borderWidth: 2.5,
                  backgroundColor: stop.passed
                    ? colors.link
                    : isNext
                      ? colors.accent
                      : colors.surface,
                  borderColor: stop.passed
                    ? colors.link
                    : isNext
                      ? colors.accentEdge
                      : colors.inactive,
                }}
              />
              <View
                style={{
                  flex: 1,
                  height: 2,
                  backgroundColor:
                    i === tracking.stops.length - 1
                      ? "transparent"
                      : stop.passed
                        ? colors.link
                        : colors.line,
                }}
              />
            </View>
            <Text
              variant="caption"
              tone={stop.passed || isNext ? "default" : "muted"}
              numberOfLines={1}
            >
              {stop.name}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Live trip progress: the vehicle on the route, arrival estimate and the driver (FR-R-12). */
export default function TrackScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const booking = useBooking(id);
  const tracking = useTracking(id);
  const sosOn = useSos((state) => Boolean(state.alert));
  const b = booking.data;
  const t = tracking.data;
  const back = () =>
    router.canGoBack() ? router.back() : router.replace(`/booking/${id}`);

  // A clock for "no signal since…": the payload stays the same when the vehicle goes quiet.
  const [now, setNow] = useState(() => Date.now());
  // Ask now, calmly, so an SOS never waits on the permission prompt.
  useEffect(() => void askForLocation(), []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  const failed =
    tracking.error instanceof ApiError &&
    tracking.error.code === "NOT_TRACKABLE";

  let sheet;
  if (!b || (!t && tracking.isPending)) {
    sheet = (
      <SkeletonGroup label="Loading trip" testID="tracking-loading">
        <SkeletonText lines={5} />
      </SkeletonGroup>
    );
  } else if (!t) {
    sheet = failed ? (
      <Stack gap="md">
        <Text variant="title">No trip to follow</Text>
        <Text tone="muted">{tracking.error?.message}</Text>
        <Button label="Back" variant="secondary" block onPress={back} />
      </Stack>
    ) : (
      <ErrorState
        title="Couldn't load the trip"
        message="Check your connection and try again."
        onRetry={() => void tracking.refetch()}
      />
    );
  } else {
    const d = b.departure;
    const headline = trackingHeadline(b, t, now);
    // This phone can't reach LetsGo: the map shows the last answer it got.
    const offline = tracking.isError && !failed;
    const stale = !offline && isStale(t, now) && t.state !== "arrived";
    const live = b.status === "booked" || b.status === "boarded";
    sheet = (
      <Stack gap="lg">
        <Stack gap="xs">
          <Text
            variant="display"
            accessibilityRole="header"
            testID="tracking-title"
          >
            {headline.title}
          </Text>
          <Text tone="muted" testID="tracking-detail">
            {headline.detail}
          </Text>
        </Stack>
        {offline ? (
          <Note icon={WifiOff} tone="warning" testID="tracking-offline">
            {`You're offline. The map shows the trip as it was at ${formatTime(new Date(tracking.dataUpdatedAt).toISOString())}.`}
          </Note>
        ) : null}
        {stale && t.vehicle ? (
          <Note icon={WifiOff} tone="warning" testID="tracking-stale">
            {`No signal from ${firstName(d.driver.name)} since ${formatTime(t.vehicle.at)}. The map shows where the ${vehicleWord(d.vehicle.kind)} was then.`}
          </Note>
        ) : null}
        <StopProgress tracking={t} />
        <DriverCard departure={d} phone={live ? b.driverPhone : undefined} />
        <Row gap="md">
          <View style={{ flex: 1 }}>
            <Button
              label="Share trip"
              variant="secondary"
              icon={Share2}
              block
              onPress={() =>
                void Share.share({
                  message: `I'm on the LetsGo ${formatTime(d.departsAt)} from ${d.from.name} to ${d.to.name} with ${firstName(d.driver.name)}, ${d.vehicle.make} ${d.vehicle.model} ${d.vehicle.plate}. Arriving about ${formatTime(t.arrivesAt)}.`,
                })
              }
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label="Ticket"
              variant="secondary"
              icon={QrCode}
              block
              onPress={() => router.push(`/booking/${b.id}/ticket`)}
            />
          </View>
        </Row>
      </Stack>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.mapGround }}>
      <View style={{ flex: 1, minHeight: 240 }}>
        {t ? (
          <RouteMap
            tracking={t}
            vehicleLabel={
              b
                ? `Your ${vehicleWord(b.departure.vehicle.kind)}`
                : "The vehicle"
            }
          />
        ) : null}
        <SafeAreaView
          edges={["top"]}
          pointerEvents="box-none"
          style={{ position: "absolute", left: 0, right: 0, top: 0 }}
        >
          <View
            style={{ padding: space.lg, flexDirection: "row" }}
            pointerEvents="box-none"
          >
            <IconButton
              icon={ChevronLeft}
              accessibilityLabel="Back to booking"
              onPress={back}
              testID="back"
            />
            <View style={{ flex: 1 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                sosOn
                  ? "SOS alert is on. Open it"
                  : "SOS. Get help in an emergency"
              }
              onPress={() =>
                router.push(
                  sosOn
                    ? "/sos/sent"
                    : `/sos?booking=${encodeURIComponent(id ?? "")}`,
                )
              }
              testID="sos"
              style={({ pressed }) => ({
                minHeight: 44,
                minWidth: 64,
                paddingHorizontal: space.lg,
                borderRadius: 22,
                backgroundColor: colors.danger,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Text variant="label" style={{ color: colors.onDanger }}>
                {sosOn ? "SOS on" : "SOS"}
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
      <SafeAreaView
        edges={["bottom"]}
        style={{
          backgroundColor: colors.surface,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          marginTop: -24,
        }}
      >
        <ScrollView
          style={{ maxHeight: 460 }}
          contentContainerStyle={{ padding: 20, paddingTop: space.lg }}
          accessibilityLabel="Trip progress"
        >
          {sheet}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
