import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme";
import { space } from "../tokens";
import type { IconComponent } from "./buttons";
import { Text } from "./layout";

export interface DockTab {
  key: string;
  label: string;
  icon: IconComponent;
  active: boolean;
  onPress: () => void;
}

export const DOCK_HEIGHT = 68;

/** Space to leave under scrolling content so the last item can scroll clear of the dock. */
export function useDockClearance(): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, space.lg) + DOCK_HEIGHT + space.lg;
}

/** The floating bottom navigation from the designs: one column per tab, the active one in a pill. */
export function Dock({ tabs }: { tabs: DockTab[] }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        position: "absolute",
        left: space.lg,
        right: space.lg,
        bottom: Math.max(insets.bottom, space.lg),
        height: DOCK_HEIGHT,
        padding: 6,
        borderRadius: DOCK_HEIGHT / 2,
        backgroundColor: colors.dock,
        borderWidth: 1,
        borderColor: colors.dockBorder,
        flexDirection: "row",
        gap: 4,
        shadowColor: colors.shadow,
        shadowOpacity: 0.3,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
        elevation: 10,
      }}
    >
      {tabs.map(({ key, label, icon: Icon, active, onPress }) => (
        <Pressable
          key={key}
          testID={`tab-${key}`}
          accessibilityRole="tab"
          accessibilityLabel={label}
          accessibilityState={{ selected: active }}
          onPress={onPress}
          style={({ pressed }) => ({
            flex: 1,
            borderRadius: 28,
            alignItems: "center",
            justifyContent: "center",
            gap: 3,
            backgroundColor: active ? colors.dockActive : "transparent",
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Icon
            color={active ? colors.accent : colors.inactive}
            size={22}
            strokeWidth={active ? 2.2 : 1.9}
          />
          <Text
            variant="caption"
            style={{
              color: active ? colors.dockText : colors.inactive,
              fontSize: 12,
            }}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
