import { Text, space, useTheme } from "@letsgo/ui";
import { useRouter } from "expo-router";
import { ChevronRight, Siren } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useSos } from "../lib/sos";

/** While an SOS alert is on, a way back to it from Home, even after a restart. */
export function SosBanner() {
  const { colors } = useTheme();
  const router = useRouter();
  const phase = useSos((state) => state.alert?.phase);
  if (!phase) return null;
  const title =
    phase === "ending" ? "Ending your SOS alert" : "Your SOS alert is on";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. Open it`}
      onPress={() => router.push("/sos/sent")}
      testID="sos-banner"
      style={({ pressed }) => ({
        minHeight: 56,
        borderRadius: 18,
        paddingHorizontal: space.lg,
        paddingVertical: space.md,
        backgroundColor: colors.danger,
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Siren color={colors.onDanger} size={22} />
      <View style={{ flex: 1 }}>
        <Text variant="subtitle" style={{ color: colors.onDanger }}>
          {title}
        </Text>
        <Text variant="caption" style={{ color: colors.onDanger }}>
          Open it to call 10111 or end it
        </Text>
      </View>
      <ChevronRight color={colors.onDanger} size={20} />
    </Pressable>
  );
}
