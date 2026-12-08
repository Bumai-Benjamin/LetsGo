import {
  Button,
  IconButton,
  Row,
  Stack,
  Text,
  radius,
  space,
  useTheme,
} from "@letsgo/ui";
import { useRouter } from "expo-router";
import { ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useBookingDraft } from "../../lib/booking-draft";
import {
  addDays,
  dayKey,
  formatDay,
  formatMonth,
  formatRelativeDay,
  fromDayKey,
  monthGrid,
} from "../../lib/dates";

/** How far ahead owners post departures. */
const DAYS_AHEAD = 60;
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** Pick the travel date: quick chips for the next three days, or the calendar. */
export default function DateScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { date, setDate, from, to } = useBookingDraft();
  const today = dayKey();
  const last = addDays(today, DAYS_AHEAD);
  const [chosen, setChosen] = useState(date < today ? today : date);
  const start = fromDayKey(chosen);
  const [month, setMonth] = useState({
    y: start.getFullYear(),
    m: start.getMonth(),
  });

  const shiftMonth = (by: number) => {
    const d = new Date(month.y, month.m + by, 1);
    setMonth({ y: d.getFullYear(), m: d.getMonth() });
  };
  const firstOfMonth = dayKey(new Date(month.y, month.m, 1));
  const canGoBack = firstOfMonth > today;
  const canGoOn = dayKey(new Date(month.y, month.m + 1, 1)) <= last;

  const quick = [today, addDays(today, 1), addDays(today, 2)];

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <Row
        gap="md"
        style={{
          paddingHorizontal: 20,
          paddingTop: space.sm,
          paddingBottom: space.md,
        }}
      >
        <Stack style={{ flex: 1 }}>
          <Text variant="title" accessibilityRole="header">
            Travel date
          </Text>
          {from && to ? (
            <Text variant="caption" tone="muted">
              {from.name} → {to.name}
            </Text>
          ) : null}
        </Stack>
        <IconButton
          icon={X}
          accessibilityLabel="Close"
          onPress={() => router.back()}
        />
      </Row>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingTop: 0, gap: space.xl }}
      >
        <Row gap="sm">
          {quick.map((key) => {
            const on = key === chosen;
            return (
              <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={formatRelativeDay(key)}
                onPress={() => setChosen(key)}
                testID={`quick-${key}`}
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: radius.pill,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? colors.selectedEdge : colors.line,
                  backgroundColor: on ? colors.accentSoft : colors.surface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text variant="label">{formatRelativeDay(key)}</Text>
              </Pressable>
            );
          })}
        </Row>

        <View
          style={{
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            padding: space.md,
            gap: space.sm,
          }}
        >
          <Row justify="space-between">
            <IconButton
              icon={ChevronLeft}
              variant="plain"
              accessibilityLabel="Previous month"
              onPress={() => canGoBack && shiftMonth(-1)}
              style={{ opacity: canGoBack ? 1 : 0.3 }}
            />
            <Text variant="subtitle" accessibilityRole="header">
              {formatMonth(month.y, month.m)}
            </Text>
            <IconButton
              icon={ChevronRight}
              variant="plain"
              accessibilityLabel="Next month"
              onPress={() => canGoOn && shiftMonth(1)}
              style={{ opacity: canGoOn ? 1 : 0.3 }}
            />
          </Row>
          <Row>
            {WEEKDAYS.map((d, i) => (
              <Text
                key={i}
                variant="caption"
                tone="muted"
                center
                style={{ flex: 1 }}
              >
                {d}
              </Text>
            ))}
          </Row>
          {monthGrid(month.y, month.m).map((week, w) => (
            <Row key={w}>
              {week.map((key, i) => {
                if (!key)
                  return <View key={i} style={{ flex: 1, height: 44 }} />;
                const off = key < today || key > last;
                const on = key === chosen;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={formatDay(key)}
                    accessibilityState={{ selected: on, disabled: off }}
                    disabled={off}
                    onPress={() => setChosen(key)}
                    testID={`day-${key}`}
                    style={{
                      flex: 1,
                      height: 44,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        backgroundColor: on ? colors.accent : "transparent",
                        borderWidth: key === today && !on ? 1 : 0,
                        borderColor: colors.line,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        variant="label"
                        style={{
                          color: on
                            ? colors.onAccent
                            : off
                              ? colors.inactive
                              : colors.text,
                        }}
                      >
                        {fromDayKey(key).getDate()}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </Row>
          ))}
        </View>
      </ScrollView>
      <View
        style={{
          padding: 20,
          paddingTop: space.md,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          backgroundColor: colors.surface,
        }}
      >
        <Button
          label="Find trips"
          block
          disabled={!from || !to}
          onPress={() => {
            setDate(chosen);
            router.replace("/book/trips");
          }}
          testID="find-trips"
        />
      </View>
    </SafeAreaView>
  );
}
