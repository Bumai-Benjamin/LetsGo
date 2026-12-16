import {
  ErrorState,
  IconButton,
  ListRow,
  Row,
  RowGroup,
  Skeleton,
  SkeletonGroup,
  Stack,
  Text,
  TextField,
  radius,
  space,
  useTheme,
} from "@letsgo/ui";
import { useRouter } from "expo-router";
import { ArrowUpDown, MapPin, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SectionLabel } from "../../components/booking/parts";
import { useBookingDraft } from "../../lib/booking-draft";
import type { Town } from "../../lib/booking-types";
import { useTowns } from "../../lib/queries";

type Field = "from" | "to";

function TownField({
  label,
  value,
  active,
  onPress,
  testID,
}: {
  label: string;
  value: string;
  active: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value || "not chosen"}`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      testID={testID}
      style={{
        minHeight: 56,
        borderRadius: radius.md,
        borderWidth: active ? 2 : 1,
        borderColor: active ? colors.focus : colors.line,
        backgroundColor: colors.surface,
        paddingHorizontal: active ? space.lg - 1 : space.lg,
        justifyContent: "center",
      }}
    >
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text variant="subtitle" tone={value ? "default" : "muted"}>
        {value || "Choose a town"}
      </Text>
    </Pressable>
  );
}

/** Choose From and To (FR-R-24). Picking To moves on to the date. */
export default function TownsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const towns = useTowns();
  const { from, to, setRoute, swap } = useBookingDraft();
  const [editing, setEditing] = useState<Field>("to");
  const [query, setQuery] = useState("");

  // Windhoek is where most trips start.
  useEffect(() => {
    if (!from && towns.data) {
      const windhoek = towns.data.find((t) => t.name === "Windhoek");
      if (windhoek) setRoute(windhoek, to);
    }
  }, [from, to, towns.data, setRoute]);

  const results = useMemo(() => {
    const list = towns.data ?? [];
    const other = editing === "to" ? from : to;
    const q = query.trim().toLowerCase();
    const pool = list.filter((t) => t.id !== other?.id);
    if (q)
      return pool.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.region.toLowerCase().includes(q),
      );
    return pool;
  }, [towns.data, editing, from, to, query]);

  const popular = results.filter((t) => t.tripsThisWeek);
  const rest = results.filter((t) => !t.tripsThisWeek);

  const choose = (town: Town) => {
    setQuery("");
    if (editing === "from") {
      setRoute(town, to?.id === town.id ? null : to);
      setEditing("to");
      return;
    }
    setRoute(from, town);
    if (from) router.replace("/book/date");
  };

  const row = (t: Town) => (
    <ListRow
      key={t.id}
      title={t.name}
      subtitle={
        t.tripsThisWeek
          ? `${t.region} · ${t.tripsThisWeek} trips this week`
          : t.region
      }
      icon={MapPin}
      onPress={() => choose(t)}
      testID={`town-${t.id}`}
    />
  );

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
        <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>
          Where to?
        </Text>
        <IconButton
          icon={X}
          accessibilityLabel="Close"
          onPress={() => router.back()}
          testID="close"
        />
      </Row>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingTop: 0, gap: space.lg }}
      >
        <Row gap="md" align="center">
          <Stack gap="sm" style={{ flex: 1 }}>
            <TownField
              label="From"
              value={from?.name ?? ""}
              active={editing === "from"}
              onPress={() => setEditing("from")}
              testID="field-from"
            />
            <TownField
              label="To"
              value={to?.name ?? ""}
              active={editing === "to"}
              onPress={() => setEditing("to")}
              testID="field-to"
            />
          </Stack>
          <IconButton
            icon={ArrowUpDown}
            accessibilityLabel="Swap From and To"
            onPress={swap}
            testID="swap"
          />
        </Row>
        <TextField
          label={
            editing === "to"
              ? "Search towns to travel to"
              : "Search towns to leave from"
          }
          value={query}
          onChangeText={setQuery}
          placeholder="Town or region"
          autoCorrect={false}
          testID="town-search"
        />
        {towns.isPending ? (
          <SkeletonGroup label="Loading towns" testID="towns-loading">
            <Stack gap="lg" padding="lg">
              {[0, 1, 2, 3].map((n) => (
                <Row key={n} gap="md">
                  <Skeleton width={36} height={36} rounded={18} />
                  <Skeleton width={n % 2 ? "40%" : "55%"} height={16} />
                </Row>
              ))}
            </Stack>
          </SkeletonGroup>
        ) : towns.isError ? (
          <ErrorState
            title="Couldn't load towns"
            message="Check your connection and try again."
            onRetry={() => void towns.refetch()}
          />
        ) : results.length === 0 ? (
          <View style={{ paddingVertical: space.xl }} testID="towns-empty">
            <Text tone="muted" center>
              No town called "{query.trim()}". Check the spelling, or try the
              region.
            </Text>
          </View>
        ) : (
          <Stack gap="md">
            {popular.length > 0 && !query ? (
              <>
                <SectionLabel>{`Popular from ${from?.name ?? "Windhoek"}`}</SectionLabel>
                <RowGroup>{popular.map(row)}</RowGroup>
                <SectionLabel>All towns</SectionLabel>
                <RowGroup>{rest.map(row)}</RowGroup>
              </>
            ) : (
              <RowGroup>{results.map(row)}</RowGroup>
            )}
          </Stack>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
