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
  useDockClearance,
} from "@letsgo/ui";
import { useRouter } from "expo-router";
import { Car } from "lucide-react-native";
import { View } from "react-native";
import { useTrips } from "../../lib/queries";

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

export default function TripsScreen() {
  const router = useRouter();
  const clearance = useDockClearance();
  const trips = useTrips();

  return (
    <Screen scroll edges={["top"]} bottomSpace={clearance}>
      <Text variant="display" accessibilityRole="header">
        Trips
      </Text>
      {trips.isPending ? (
        <TripsSkeleton />
      ) : trips.isError ? (
        <ErrorState
          title="Couldn't load your trips"
          message="Check your connection and try again."
          onRetry={() => void trips.refetch()}
        />
      ) : trips.data.length === 0 ? (
        <EmptyState
          icon={Car}
          title="No trips yet"
          message="Your rides will show here."
          action={{ label: "Book ride", onPress: () => router.navigate("/") }}
          testID="trips-empty"
        />
      ) : (
        <Stack gap="md">
          {trips.data.map((trip) => (
            <Card key={trip.id}>
              <Text variant="subtitle">{trip.to}</Text>
              <Text variant="caption" tone="muted">
                From {trip.from} · {trip.fare}
              </Text>
            </Card>
          ))}
        </Stack>
      )}
    </Screen>
  );
}
