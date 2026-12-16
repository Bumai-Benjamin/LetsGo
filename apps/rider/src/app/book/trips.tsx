import {
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  Row,
  RowGroup,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Stack,
  Text,
  radius,
  space,
  useTheme,
  useToast,
} from "@letsgo/ui";
import { useRouter } from "expo-router";
import { ArrowUpDown, BellRing, CalendarX, Radio } from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CardFrame, DepartureCard } from "../../components/booking/cards";
import { BackHeader } from "../../components/booking/parts";
import { getBackend } from "../../lib/backend";
import { useBookingDraft } from "../../lib/booking-draft";
import { addDays, dayKey, formatDay, formatShortDay } from "../../lib/dates";
import { useBookingSettings, useDepartures } from "../../lib/queries";

function DayStrip({
  date,
  onPick,
}: {
  date: string;
  onPick: (day: string) => void;
}) {
  const { colors } = useTheme();
  const today = dayKey();
  let first = addDays(date, -2);
  if (first < today) first = today;
  const days = [0, 1, 2, 3, 4].map((n) => addDays(first, n));
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: space.sm, paddingHorizontal: 20 }}
    >
      {days.map((day) => {
        const on = day === date;
        return (
          <Pressable
            key={day}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={formatDay(day)}
            onPress={() => onPick(day)}
            testID={`strip-${day}`}
            style={{
              minHeight: 44,
              minWidth: 72,
              paddingHorizontal: space.md,
              borderRadius: radius.pill,
              borderWidth: on ? 2 : 1,
              borderColor: on ? colors.selectedEdge : colors.line,
              backgroundColor: on ? colors.accentSoft : colors.surface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text variant="label">{formatShortDay(day)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function ListSkeleton() {
  return (
    <SkeletonGroup label="Loading trips" testID="trips-loading">
      <Stack gap="md">
        {[0, 1, 2].map((n) => (
          <CardFrame key={n}>
            <Row justify="space-between">
              <Skeleton width={80} height={28} />
              <Skeleton width={64} height={24} />
            </Row>
            <Row gap="md">
              <Skeleton width={40} height={40} rounded={12} />
              <View style={{ flex: 1 }}>
                <SkeletonText lines={2} />
              </View>
            </Row>
            <Skeleton width={140} height={26} rounded={13} />
          </CardFrame>
        ))}
      </Stack>
    </SkeletonGroup>
  );
}

/** Every departure between the two towns on the chosen day (FR-R-25, FR-R-26, FR-R-28). */
export default function TripsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const { from, to, date, setDate, swap } = useBookingDraft();
  const settings = useBookingSettings();
  const search = useDepartures(from?.id, to?.id, date);
  const doorFee = settings.data?.doorToDoorCents;
  const count = search.data?.departures.length;

  const subtitle =
    count === undefined
      ? formatDay(date)
      : count === 0
        ? `${formatDay(date)} · no trips`
        : `${formatDay(date)} · ${count} ${count === 1 ? "trip" : "trips"} · prices are per seat`;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <BackHeader
        title={`${from?.name ?? ""} → ${to?.name ?? ""}`}
        subtitle={subtitle}
        right={
          <IconButton
            icon={ArrowUpDown}
            accessibilityLabel="Swap From and To"
            onPress={swap}
            testID="swap"
          />
        }
      />
      <DayStrip date={date} onPick={setDate} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: space.md }}>
        {search.isPending ? (
          <ListSkeleton />
        ) : search.isError ? (
          <ErrorState
            title="Couldn't load trips"
            message="Check your connection and try again."
            onRetry={() => void search.refetch()}
          />
        ) : search.data.departures.length === 0 ? (
          <Stack gap="lg" testID="trips-empty">
            <EmptyState
              icon={CalendarX}
              title={`No trips on ${formatDay(date)}`}
              message="Owners haven't posted trips for this day yet. Try a day nearby."
            />
            {search.data.nearby.some((n) => n.count > 0) ? (
              <RowGroup>
                {search.data.nearby
                  .filter((n) => n.count > 0 && n.date >= dayKey())
                  .slice(0, 3)
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((n) => (
                    <ListRow
                      key={n.date}
                      title={formatDay(n.date)}
                      subtitle={`${n.count} ${n.count === 1 ? "trip" : "trips"}`}
                      onPress={() => setDate(n.date)}
                      testID={`nearby-${n.date}`}
                    />
                  ))}
              </RowGroup>
            ) : null}
            <Button
              label="Change route"
              variant="secondary"
              onPress={() => router.push("/book/towns")}
              block
            />
          </Stack>
        ) : (
          <>
            <Row gap="xs">
              <Radio color={colors.link} size={16} />
              <Text variant="caption" tone="muted">
                Seats update live
              </Text>
            </Row>
            {search.data.departures.map((d) =>
              d.seatsLeft <= 0 ? (
                <DepartureCard
                  key={d.id}
                  departure={d}
                  doorFeeCents={doorFee}
                  action={
                    <Button
                      label="Notify me"
                      variant="secondary"
                      size="medium"
                      icon={BellRing}
                      onPress={() => {
                        void getBackend()
                          .alertWhenSeatOpens(d.id)
                          .then(() => toast("We'll tell you if a seat opens"))
                          .catch(() =>
                            toast("Couldn't set the alert. Try again."),
                          );
                      }}
                    />
                  }
                />
              ) : (
                <DepartureCard
                  key={d.id}
                  departure={d}
                  doorFeeCents={doorFee}
                  onPress={() =>
                    router.push(`/book/trip?id=${encodeURIComponent(d.id)}`)
                  }
                />
              ),
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
