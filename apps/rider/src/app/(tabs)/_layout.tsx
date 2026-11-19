import { Dock, OfflineBanner, space } from "@letsgo/ui";
import { useNetInfo } from "@react-native-community/netinfo";
import { Tabs } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Car, House, UserRound } from "lucide-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const TABS = {
  index: { label: "Home", icon: House },
  trips: { label: "Trips", icon: Car },
  account: { label: "Account", icon: UserRound },
} as const;

function DockBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  return (
    <Dock
      tabs={state.routes.map((route, index) => {
        const tab = TABS[route.name as keyof typeof TABS];
        const active = state.index === index;
        return {
          key: route.name,
          label: tab.label,
          icon: tab.icon,
          active,
          onPress: () => {
            const event = emitter.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!active && !event.defaultPrevented) navigateToTab(route.key);
          },
        };
      })}
    />
  );
}

/** Home, Trips and Account, with the floating dock from the designs. */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { isConnected } = useNetInfo();
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <DockBar {...props} />}
      >
        <Tabs.Screen name="index" options={{ title: "Home" }} />
        <Tabs.Screen name="trips" options={{ title: "Trips" }} />
        <Tabs.Screen name="account" options={{ title: "Account" }} />
      </Tabs>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: insets.top + space.sm,
          left: 0,
          right: 0,
        }}
      >
        <OfflineBanner visible={isConnected === false} />
      </View>
    </View>
  );
}
