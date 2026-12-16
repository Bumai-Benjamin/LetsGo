import { Row, Stack, Text, accentGradient, space, useTheme } from "@letsgo/ui";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, View } from "react-native";
import type { SeatCell } from "../../lib/booking-types";

const SEAT = 52;
const AISLE = 20;

/**
 * The seat map of one vehicle, front at the top (FR-R-30). Free seats can be tapped to
 * add or remove them; taken seats can't.
 */
export function SeatMap({
  rows,
  taken,
  chosen,
  onToggle,
}: {
  rows: SeatCell[][];
  taken: number[];
  chosen: number[];
  onToggle: (seat: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <Stack gap="lg" align="center">
      <Legend />
      <View
        style={{
          alignSelf: "center",
          paddingHorizontal: space.xl,
          paddingTop: space.lg,
          paddingBottom: space.xl,
          borderRadius: 36,
          borderWidth: 1,
          borderColor: colors.line,
          backgroundColor: colors.surface,
          gap: space.md,
        }}
      >
        <Text variant="overline" tone="muted" center>
          FRONT
        </Text>
        {rows.map((row, r) => (
          <View
            key={r}
            style={{
              flexDirection: "row",
              gap: space.sm,
              justifyContent: "center",
            }}
          >
            {row.map((cell, c) => {
              if (cell === "A")
                return <View key={c} style={{ width: AISLE }} />;
              if (cell === null)
                return <View key={c} style={{ width: SEAT, height: SEAT }} />;
              if (cell === "D") return <DriverSeat key={c} />;
              return (
                <Seat
                  key={c}
                  number={cell}
                  state={
                    chosen.includes(cell)
                      ? "yours"
                      : taken.includes(cell)
                        ? "taken"
                        : "free"
                  }
                  onPress={() => onToggle(cell)}
                />
              );
            })}
          </View>
        ))}
      </View>
    </Stack>
  );
}

function Seat({
  number,
  state,
  onPress,
}: {
  number: number;
  state: "free" | "taken" | "yours";
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const taken = state === "taken";
  const yours = state === "yours";
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`Seat ${number}, ${taken ? "taken" : yours ? "yours" : "free"}`}
      accessibilityState={{ checked: yours, disabled: taken }}
      disabled={taken}
      onPress={onPress}
      testID={`seat-${number}`}
      style={({ pressed }) => ({
        width: SEAT,
        height: SEAT,
        borderRadius: 14,
        borderWidth: yours ? 0 : 1,
        borderColor: taken ? colors.mist : colors.line,
        backgroundColor: taken ? colors.mist : colors.raised,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {yours ? (
        <LinearGradient
          colors={accentGradient}
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
        />
      ) : null}
      <Text
        variant="subtitle"
        style={{
          color: yours
            ? colors.onAccent
            : taken
              ? colors.inactive
              : colors.text,
          textDecorationLine: taken ? "line-through" : "none",
        }}
      >
        {number}
      </Text>
    </Pressable>
  );
}

function DriverSeat() {
  const { colors } = useTheme();
  return (
    <View
      accessibilityLabel="Driver"
      style={{
        width: SEAT,
        height: SEAT,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          borderWidth: 4,
          borderColor: colors.inactive,
        }}
      />
    </View>
  );
}

function Legend() {
  const { colors } = useTheme();
  const swatch = (bg: string, border?: string) => (
    <View
      style={{
        width: 16,
        height: 16,
        borderRadius: 5,
        backgroundColor: bg,
        borderWidth: border ? 1 : 0,
        borderColor: border,
      }}
    />
  );
  return (
    <Row gap="lg" justify="center">
      <Row gap="xs">
        {swatch(colors.raised, colors.line)}
        <Text variant="caption" tone="muted">
          Free
        </Text>
      </Row>
      <Row gap="xs">
        {swatch(colors.mist)}
        <Text variant="caption" tone="muted">
          Taken
        </Text>
      </Row>
      <Row gap="xs">
        {swatch(colors.accent)}
        <Text variant="caption" tone="muted">
          Yours
        </Text>
      </Row>
    </Row>
  );
}
