import { Text, radius, typeScale, useTheme } from "@letsgo/ui";
import { View } from "react-native";

/** "Lets" with "Go" on a yellow tab, as in the designs. */
export function Wordmark({ size = 28 }: { size?: number }) {
  const { colors } = useTheme();
  const style = {
    ...typeScale.display,
    fontSize: size,
    lineHeight: size * 1.2,
  };
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel="LetsGo"
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
      }}
    >
      <Text style={style}>Lets</Text>
      <View
        style={{
          marginLeft: 2,
          paddingHorizontal: size * 0.25,
          borderRadius: radius.sm + size * 0.1,
          backgroundColor: colors.accent,
        }}
      >
        <Text style={[style, { color: colors.onAccent }]}>Go</Text>
      </View>
    </View>
  );
}
