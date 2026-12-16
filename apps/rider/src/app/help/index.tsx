import {
  Button,
  Card,
  ErrorState,
  ListRow,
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
import { ChevronDown, Flag, Phone } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Pill } from "../../components/booking/cards";
import { callNumber } from "../../components/booking/driver-card";
import { SectionLabel, StepScreen } from "../../components/booking/parts";
import { config } from "../../lib/config";
import { dayKey, formatDay } from "../../lib/dates";
import { useOutbox } from "../../lib/outbox";
import { formatInternational } from "../../lib/phone";
import {
  useBookingSettings,
  useBookings,
  useSupportTickets,
} from "../../lib/queries";
import { reportTitle, type SupportTicket } from "../../lib/support";
import { flushNow } from "../../lib/sync";

const STATUS: Record<
  SupportTicket["status"],
  { text: string; tone: "info" | "good" | "low" }
> = {
  open: { text: "Open", tone: "low" },
  in_progress: { text: "In progress", tone: "info" },
  closed: { text: "Closed", tone: "good" },
};

function Question({ question, answer }: { question: string; answer: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={question}
      onPress={() => setOpen(!open)}
      style={({ pressed }) => ({
        minHeight: 56,
        paddingHorizontal: space.lg,
        paddingVertical: space.md,
        justifyContent: "center",
        backgroundColor: pressed ? colors.raised : colors.surface,
      })}
    >
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: space.md }}
      >
        <Text variant="subtitle" style={{ flex: 1 }}>
          {question}
        </Text>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
          <ChevronDown color={colors.textMuted} size={20} />
        </View>
      </View>
      {open ? (
        <Text tone="muted" style={{ marginTop: space.sm }}>
          {answer}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** One report: on the server, or still on the phone waiting for signal. */
function ReportRow({
  title,
  trip,
  status,
  note,
  onRetry,
}: {
  title: string;
  trip: string;
  status?: SupportTicket["status"];
  note?: string;
  onRetry?: () => void;
}) {
  const { colors } = useTheme();
  const look = status ? STATUS[status] : null;
  return (
    <Pressable
      accessibilityRole={onRetry ? "button" : "text"}
      accessibilityLabel={[title, trip, look?.text, note]
        .filter(Boolean)
        .join(", ")}
      disabled={!onRetry}
      onPress={onRetry}
      style={{
        minHeight: 64,
        paddingHorizontal: space.lg,
        paddingVertical: space.md,
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="subtitle" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" tone="muted">
          {trip}
        </Text>
        {note ? (
          <Text variant="caption" tone={onRetry ? "danger" : "muted"}>
            {note}
          </Text>
        ) : null}
      </View>
      {look ? <Pill text={look.text} tone={look.tone} /> : null}
    </Pressable>
  );
}

/** Help: your reports, common questions and the support line (FR-R-22). */
export default function HelpScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const { booking } = useLocalSearchParams<{ booking?: string }>();
  const tickets = useSupportTickets();
  const bookings = useBookings();
  const settings = useBookingSettings();
  const jobs = useOutbox((state) => state.jobs);
  const waiting = jobs.filter((job) => job.kind === "createSupportTicket");
  const retry = useOutbox((state) => state.retry);
  const deposit = Math.round((settings.data?.depositRate ?? 0.25) * 100);

  const tripLine = (bookingId: string, fallback?: SupportTicket["trip"]) => {
    const b = bookings.data?.find((item) => item.id === bookingId);
    const trip = b
      ? { to: b.departure.to.name, departsAt: b.departure.departsAt }
      : fallback;
    return trip
      ? `Trip to ${trip.to}, ${formatDay(dayKey(new Date(trip.departsAt)))}`
      : "Trip";
  };

  const rows = [
    ...waiting.map((job) =>
      job.kind === "createSupportTicket" ? (
        <ReportRow
          key={job.id}
          title={reportTitle(job.body.topic, job.body.description)}
          trip={tripLine(job.body.bookingId)}
          note={job.state === "failed" ? "Not sent yet. Retry" : "Sending…"}
          onRetry={
            job.state === "failed"
              ? () => {
                  retry(job.id);
                  void flushNow();
                }
              : undefined
          }
        />
      ) : null,
    ),
    ...(tickets.data ?? []).map((ticket) => (
      <ReportRow
        key={ticket.id}
        title={reportTitle(ticket.topic, ticket.description)}
        trip={tripLine(ticket.bookingId, ticket.trip)}
        status={ticket.status}
      />
    )),
  ];

  return (
    <StepScreen title="Help">
      <Stack gap="sm">
        <SectionLabel>Your reports</SectionLabel>
        {tickets.isPending && waiting.length === 0 ? (
          <SkeletonGroup label="Loading your reports" testID="reports-loading">
            <SkeletonText lines={2} />
          </SkeletonGroup>
        ) : tickets.isError && waiting.length === 0 ? (
          <ErrorState
            title="Couldn't load your reports"
            message="Check your connection and try again."
            onRetry={() => void tickets.refetch()}
          />
        ) : rows.length === 0 ? (
          <Card testID="reports-empty">
            <Text variant="subtitle">No reports yet</Text>
            <Text tone="muted">
              Report a problem with a trip and you can follow it here.
            </Text>
          </Card>
        ) : (
          <View
            style={{
              borderRadius: 18,
              borderWidth: 1,
              borderColor: colors.line,
              overflow: "hidden",
              gap: 1,
              backgroundColor: colors.line,
            }}
            testID="reports"
          >
            {rows}
          </View>
        )}
        <Button
          label="Report a problem"
          variant="secondary"
          icon={Flag}
          block
          onPress={() =>
            router.push(
              booking
                ? `/help/report?booking=${encodeURIComponent(booking)}`
                : "/help/report",
            )
          }
          testID="report-problem"
        />
      </Stack>

      <Stack gap="sm">
        <SectionLabel>Common questions</SectionLabel>
        <View
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: colors.line,
            overflow: "hidden",
            gap: 1,
            backgroundColor: colors.line,
          }}
        >
          <Question
            question="How does the deposit work?"
            answer={`When you book, you pay ${deposit}% of the seat fares by card to keep your seats. The rest is paid to the driver at boarding, in cash or by card. If you cancel, the deposit isn't refunded. If the owner or LetsGo cancels, you get it back within 3 days.`}
          />
          <Question
            question="How do I pay?"
            answer="Pay the deposit by card in the app. Pay the rest to the driver when you board. Door to door, extra bags and parcels are paid at boarding too."
          />
          <Question
            question="Can I cancel a booking?"
            answer="Yes, from the booking until the trip leaves. You won't be charged the rest, but the deposit isn't refunded, and your seats go back on sale."
          />
          <Question
            question="Are drivers checked?"
            answer="Every owner and driver sends their ID, driving licence and vehicle papers, and LetsGo checks them before they can post trips."
          />
        </View>
      </Stack>

      <RowGroup title="Talk to us">
        <ListRow
          title="Call LetsGo"
          subtitle={`${formatInternational(config.supportPhone)} · every day 07:00 to 20:00`}
          icon={Phone}
          onPress={() => void callNumber(config.supportPhone, toast)}
          testID="call-letsgo"
        />
      </RowGroup>
    </StepScreen>
  );
}
