import {
  Card,
  EmptyState,
  ErrorState,
  Row,
  Screen,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Stack,
  Text,
  radius,
  useDockClearance,
  useTheme,
} from "@letsgo/ui";
import { useRouter } from "expo-router";
import { Ticket } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { BookingCard } from "../../components/booking/cards";
import { SectionLabel } from "../../components/booking/parts";
import type { Booking } from "../../lib/booking-types";
import { useBookings } from "../../lib/queries";

function TripsSkeleton() {
  return (
    <SkeletonGroup label="Loading trips" testID="trips-loading">
      <Stack gap="md">
        {[0, 1, 2].map((card) => (
          <Card key={card}>
            <Row gap="md">
              <Skeleton width={44} height={44} rounded={14} />
              <View style={{ flex: 1 }}>
                <SkeletonText lines={2} />
              </View>
            </Row>
          </Card>
        ))}
      </Stack>
    </SkeletonGroup>
  );
}

/** Still to travel: booked and not yet arrived. */
function isUpcoming(b: Booking): boolean {
  return (
    (b.status === "booked" || b.status === "boarded") &&
    new Date(b.departure.arrivesAt).getTime() > Date.now()
  );
}

function Segments({
  value,
  onChange,
}: {
  value: "upcoming" | "past";
  onChange: (v: "upcoming" | "past") => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: radius.md,
        backgroundColor: colors.mist,
      }}
    >
      {(["upcoming", "past"] as const).map((key) => {
        const on = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(key)}
            testID={`segment-${key}`}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: radius.sm + 2,
              backgroundColor: on ? colors.surface : "transparent",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text variant="label" tone={on ? "default" : "muted"}>
              {key === "upcoming" ? "Upcoming" : "Past"}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The rider's bookings, coming up and past (FR-R-21). */
export default function TripsScreen() {
  const router = useRouter();
  const clearance = useDockClearance();
  const bookings = useBookings();
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const list = (bookings.data ?? []).filter((b) =>
    tab === "upcoming" ? isUpcoming(b) : !isUpcoming(b),
  );
  if (tab === "past") list.reverse();

  return (
    <Screen scroll edges={["top"]} bottomSpace={clearance}>
      <Text variant="display" accessibilityRole="header">
        Trips
      </Text>
      <Segments value={tab} onChange={setTab} />
      {bookings.isPending ? (
        <TripsSkeleton />
      ) : bookings.isError ? (
        <ErrorState
          title="Couldn't load your trips"
          message="Check your connection and try again."
          onRetry={() => void bookings.refetch()}
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title={tab === "upcoming" ? "No trips booked" : "No past trips yet"}
          message={
            tab === "upcoming"
              ? "Book a seat between towns and it shows here."
              : "Trips you've taken or cancelled show here."
          }
          action={
            tab === "upcoming"
              ? {
                  label: "Book seat",
                  onPress: () => router.push("/book/towns"),
                }
              : undefined
          }
          testID="trips-empty"
        />
      ) : (
        <Stack gap="md">
          <SectionLabel>
            {tab === "upcoming" ? "Coming up" : "Past"}
          </SectionLabel>
          {list.map((b) => (
            <BookingCard
              key={b.id}
              booking={b}
              onPress={() => router.push(`/booking/${b.id}`)}
            />
          ))}
        </Stack>
      )}
    </Screen>
  );
}
