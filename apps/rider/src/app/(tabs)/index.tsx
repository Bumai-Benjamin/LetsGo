import {
  Row,
  Skeleton,
  SkeletonGroup,
  Stack,
  Text,
  accentGradient,
  fonts,
  radius,
  space,
  useDockClearance,
  useTheme,
} from "@letsgo/ui";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { ArrowRight, MapPin, Search } from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { Pill } from "../../components/booking/cards";
import { useBookingDraft } from "../../lib/booking-draft";
import type { Booking, Town } from "../../lib/booking-types";
import {
  addDays,
  dayKey,
  daysFromToday,
  formatDay,
  formatTime,
} from "../../lib/dates";
import { formatMoney, listSeats } from "../../lib/pricing";
import { useLocalProfile } from "../../lib/profile";
import { useBookings, useDepartures, useTowns } from "../../lib/queries";
import { SosBanner } from "../../components/sos-banner";

function greeting(hour = new Date().getHours()): string {
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

/** Hills, sun and the road out of town, drawn behind the greeting. Decoration only. */
function RoadScene() {
  return (
    <Svg
      width="100%"
      height={150}
      viewBox="0 0 390 150"
      preserveAspectRatio="xMidYMax slice"
      style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Circle cx={318} cy={44} r={22} fill="#FFC21C" opacity={0.9} />
      <Path
        d="M0 96 C70 70 120 84 190 72 C260 60 310 82 390 66 L390 150 L0 150 Z"
        fill="#3A5370"
      />
      <Path
        d="M0 118 C80 100 150 112 220 100 C290 88 340 104 390 96 L390 150 L0 150 Z"
        fill="#2E425B"
      />
      <Path d="M170 150 L198 96 L206 96 L250 150 Z" fill="#46607F" />
      <Path
        d="M202 102 L202 110 M203 118 L204 128 M206 136 L207 148"
        stroke="#FFC21C"
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function BookTile() {
  const router = useRouter();
  const from = useBookingDraft((s) => s.from);
  const fromName = from?.name ?? "Windhoek";
  return (
    <View
      style={{
        borderRadius: radius.xl,
        overflow: "hidden",
        shadowColor: "#E8A000",
        shadowOpacity: 0.28,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 4,
      }}
    >
      <LinearGradient
        colors={accentGradient}
        style={{ padding: space.lg, gap: space.md }}
      >
        <Stack gap="xs">
          <Text variant="overline" tone="onAccent" style={{ opacity: 0.75 }}>
            BETWEEN TOWNS
          </Text>
          <Text variant="title" tone="onAccent">
            Book a seat
          </Text>
          <Text variant="caption" tone="onAccent">
            Live seats, pick your own
          </Text>
        </Stack>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${fromName} to where?`}
          onPress={() => router.push("/book/towns")}
          testID="where-to"
          style={({ pressed }) => ({
            minHeight: 52,
            borderRadius: radius.md,
            backgroundColor: "#FFFFFF",
            paddingHorizontal: space.lg,
            flexDirection: "row",
            alignItems: "center",
            gap: space.md,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Search color="#46607F" size={20} strokeWidth={2.4} />
          <Text style={{ color: "#1E2B3C", fontFamily: fonts.semibold }}>
            {fromName} to where?
          </Text>
        </Pressable>
      </LinearGradient>
    </View>
  );
}

function Tile({
  overline,
  title,
  lines,
  pill,
  onPress,
  testID,
}: {
  overline: string;
  title: string;
  lines: string[];
  pill?: string;
  onPress?: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={[overline, title, ...lines, pill]
        .filter(Boolean)
        .join(", ")}
      disabled={!onPress}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 150,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.line,
        padding: space.lg,
        gap: space.xs,
        opacity: pressed ? 0.85 : 1,
        shadowColor: colors.shadow,
        shadowOpacity: 0.06,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 6 },
        elevation: 2,
      })}
    >
      <Text variant="overline" tone="muted">
        {overline}
      </Text>
      <Text variant="subtitle" numberOfLines={2}>
        {title}
      </Text>
      {lines.map((line) => (
        <Text key={line} variant="caption" tone="muted" numberOfLines={1}>
          {line}
        </Text>
      ))}
      {pill ? (
        <View style={{ marginTop: "auto", paddingTop: space.sm }}>
          <Pill text={pill} tone="info" />
        </View>
      ) : null}
    </Pressable>
  );
}

function inDays(iso: string): string {
  const days = daysFromToday(dayKey(new Date(iso)));
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

/** The next trip and, when there is one, a ride home a couple of days later. */
function TripTiles() {
  const router = useRouter();
  const bookings = useBookings();
  const towns = useTowns();
  const setRoute = useBookingDraft((s) => s.setRoute);
  const setDate = useBookingDraft((s) => s.setDate);
  const next: Booking | undefined = bookings.data
    ?.filter(
      (b) =>
        b.status === "booked" &&
        new Date(b.departure.arrivesAt).getTime() > Date.now(),
    )
    .sort((a, b) =>
      a.departure.departsAt.localeCompare(b.departure.departsAt),
    )[0];
  const returnDate = next
    ? addDays(dayKey(new Date(next.departure.departsAt)), 2)
    : dayKey();
  const back = useDepartures(
    next?.departure.to.id,
    next?.departure.from.id,
    returnDate,
  );

  if (bookings.isPending) {
    return (
      <SkeletonGroup label="Loading your trips" testID="tiles-loading">
        <Row gap="md">
          <Skeleton width="48%" height={150} rounded={radius.lg} />
          <Skeleton width="48%" height={150} rounded={radius.lg} />
        </Row>
      </SkeletonGroup>
    );
  }
  if (!next) {
    return (
      <Tile
        overline="NEXT TRIP"
        title="No trips booked"
        lines={["Your next trip shows here once you book a seat."]}
        testID="next-trip-empty"
      />
    );
  }
  const count = back.data?.departures.length ?? 0;
  const cheapest = back.data?.departures.reduce<number | null>(
    (low, d) =>
      low === null || d.seatPriceCents < low ? d.seatPriceCents : low,
    null,
  );
  return (
    <Row gap="md" align="stretch">
      <Tile
        overline="NEXT TRIP"
        title={next.departure.to.name}
        lines={[
          `${formatDay(dayKey(new Date(next.departure.departsAt)))} · ${formatTime(next.departure.departsAt)}`,
          `${next.seats.length === 1 ? "Seat" : "Seats"} ${listSeats(next.seats)}`,
        ]}
        pill={inDays(next.departure.departsAt)}
        onPress={() => router.push(`/booking/${next.id}`)}
        testID="next-trip"
      />
      <Tile
        overline="RETURN TRIP"
        title={`Back to ${next.departure.from.name}`}
        lines={[
          `From ${next.departure.to.name}`,
          back.isPending
            ? "Checking trips…"
            : `${formatDay(returnDate)} · ${count} ${count === 1 ? "trip" : "trips"}`,
        ]}
        pill={cheapest ? `From ${formatMoney(cheapest)}` : undefined}
        onPress={() => {
          const from =
            towns.data?.find((t) => t.id === next.departure.to.id) ??
            next.departure.to;
          const to =
            towns.data?.find((t) => t.id === next.departure.from.id) ??
            next.departure.from;
          setRoute(from, to);
          setDate(returnDate);
          router.push("/book/trips");
        }}
        testID="return-trip"
      />
    </Row>
  );
}

function Popular() {
  const router = useRouter();
  const { colors } = useTheme();
  const towns = useTowns();
  const draft = useBookingDraft();
  const windhoek = towns.data?.find((t) => t.name === "Windhoek");
  const popular: Town[] = (towns.data ?? [])
    .filter((t) => t.fromPriceCents)
    .slice(0, 4);

  if (towns.isPending) {
    return (
      <SkeletonGroup label="Loading popular towns" testID="popular-loading">
        <Row gap="md">
          <Skeleton width={150} height={96} rounded={radius.lg} />
          <Skeleton width={150} height={96} rounded={radius.lg} />
        </Row>
      </SkeletonGroup>
    );
  }
  if (towns.isError || popular.length === 0) return null;
  return (
    <Stack gap="md">
      <Row justify="space-between">
        <Text variant="subtitle" accessibilityRole="header">
          Popular
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/book/towns")}
          style={{
            minHeight: 44,
            justifyContent: "center",
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
          }}
        >
          <Text variant="label" tone="link">
            See all
          </Text>
          <ArrowRight color={colors.link} size={16} />
        </Pressable>
      </Row>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space.md }}
      >
        {popular.map((town) => (
          <Pressable
            key={town.id}
            accessibilityRole="button"
            accessibilityLabel={`${town.name}, from ${formatMoney(town.fromPriceCents ?? 0)}`}
            onPress={() => {
              draft.setRoute(draft.from ?? windhoek ?? null, town);
              router.push("/book/date");
            }}
            testID={`popular-${town.id}`}
            style={({ pressed }) => ({
              width: 150,
              borderRadius: radius.lg,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
              padding: space.lg,
              gap: space.sm,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                backgroundColor: colors.mist,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MapPin color={colors.link} size={18} strokeWidth={2.2} />
            </View>
            <Text variant="subtitle">{town.name}</Text>
            <Text variant="caption" tone="muted">
              from {formatMoney(town.fromPriceCents ?? 0)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </Stack>
  );
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const clearOfDock = useDockClearance();
  const firstName = useLocalProfile((s) => s.firstName) ?? "";

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: clearOfDock }}
    >
      <LinearGradient
        colors={["#2E425B", "#1E2B3C", "#172231"]}
        style={{
          paddingTop: insets.top + space.md,
          paddingHorizontal: 20,
          paddingBottom: 96,
          borderBottomLeftRadius: 28,
          borderBottomRightRadius: 28,
          overflow: "hidden",
        }}
      >
        <RoadScene />
        <Row justify="space-between">
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel="LetsGo"
            style={{ flexDirection: "row", alignItems: "center" }}
          >
            <Text variant="title" style={{ color: "#FFFFFF" }}>
              Lets
            </Text>
            <View
              style={{
                marginLeft: 2,
                paddingHorizontal: 6,
                borderRadius: 8,
                backgroundColor: colors.accent,
              }}
            >
              <Text variant="title" tone="onAccent">
                Go
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Account"
            onPress={() => router.navigate("/account")}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: "rgba(255,255,255,0.14)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text variant="subtitle" style={{ color: "#FFFFFF" }}>
              {firstName.slice(0, 1).toUpperCase()}
            </Text>
          </Pressable>
        </Row>
        <Stack gap="xs" style={{ marginTop: space.xl }}>
          <Text variant="label" style={{ color: "#C3CCD8" }}>
            {greeting()}, {firstName}
          </Text>
          <Text
            variant="display"
            style={{ color: "#FFFFFF" }}
            accessibilityRole="header"
          >
            Where to next?
          </Text>
        </Stack>
      </LinearGradient>

      <Stack gap="lg" style={{ paddingHorizontal: 20, marginTop: -72 }}>
        <SosBanner />
        <BookTile />
        <TripTiles />
        <Popular />
      </Stack>
    </ScrollView>
  );
}
