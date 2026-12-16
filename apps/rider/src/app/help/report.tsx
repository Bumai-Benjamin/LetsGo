import { EmptyState, SkeletonGroup, SkeletonText, Stack } from "@letsgo/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Flag } from "lucide-react-native";
import { useState } from "react";
import {
  ChoiceCard,
  SectionLabel,
  StepScreen,
} from "../../components/booking/parts";
import { dayKey, formatDay } from "../../lib/dates";
import { useBookings } from "../../lib/queries";
import {
  reportableBookings,
  TOPICS,
  type SupportTopic,
} from "../../lib/support";

/** Report a problem: which trip, and what happened (FR-R-22). */
export default function ReportScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ booking?: string }>();
  const bookings = useBookings();
  const trips = reportableBookings(bookings.data ?? []);
  const [picked, setPicked] = useState<string | undefined>(params.booking);
  const [topic, setTopic] = useState<SupportTopic | null>(null);
  const bookingId = trips.some((b) => b.id === picked)
    ? picked
    : trips.length === 1
      ? trips[0]!.id
      : undefined;

  if (!bookings.isPending && trips.length === 0) {
    return (
      <StepScreen title="Report a problem">
        <EmptyState
          icon={Flag}
          title="No past trips"
          message="You can report a problem once you've travelled with LetsGo."
          testID="report-no-trips"
        />
      </StepScreen>
    );
  }

  return (
    <StepScreen
      title="Report a problem"
      action={{
        label: "Add details",
        disabled: !bookingId || !topic,
        onPress: () =>
          router.push(
            `/help/details?booking=${encodeURIComponent(bookingId!)}&topic=${topic}`,
          ),
        testID: "add-details",
      }}
    >
      {bookings.isPending ? (
        <SkeletonGroup label="Loading your trips">
          <SkeletonText lines={3} />
        </SkeletonGroup>
      ) : (
        <Stack gap="sm">
          <SectionLabel>Which trip?</SectionLabel>
          {trips.map((b) => (
            <ChoiceCard
              key={b.id}
              title={`Trip to ${b.departure.to.name} · ${formatDay(dayKey(new Date(b.departure.departsAt)))}`}
              detail={`${b.departure.from.name} to ${b.departure.to.name} · ${b.reference}`}
              selected={b.id === bookingId}
              onPress={() => setPicked(b.id)}
              testID={`trip-${b.reference}`}
            />
          ))}
        </Stack>
      )}
      <Stack gap="sm">
        <SectionLabel>What happened?</SectionLabel>
        {TOPICS.map((t) => (
          <ChoiceCard
            key={t.topic}
            title={t.choice}
            selected={topic === t.topic}
            onPress={() => setTopic(t.topic)}
            testID={`topic-${t.topic}`}
          />
        ))}
      </Stack>
    </StepScreen>
  );
}
