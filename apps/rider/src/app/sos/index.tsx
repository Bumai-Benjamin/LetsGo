import {
  Button,
  IconButton,
  Stack,
  Text,
  space,
  useTheme,
  useToast,
} from "@letsgo/ui";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { Phone, Siren, X } from "lucide-react-native";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { callNumber } from "../../components/booking/driver-card";
import type { Tracking } from "../../lib/booking-types";
import { queryClient } from "../../lib/query";
import { POLICE, useSos } from "../../lib/sos";

/** Asks before raising an SOS alert, and offers the police line (FR-R-16). */
export default function SosScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { booking } = useLocalSearchParams<{ booking?: string }>();
  const active = useSos((state) => Boolean(state.alert));
  const raise = useSos((state) => state.raise);

  if (active) return <Redirect href="/sos/sent" />;

  const send = () => {
    // The rider is in the vehicle: its last position goes at once, the phone's follows.
    const tracking = booking
      ? queryClient.getQueryData<Tracking>(["tracking", booking])
      : undefined;
    raise(booking ?? null, tracking?.vehicle?.position ?? null);
    router.replace("/sos/sent");
  };

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: space.sm,
          alignItems: "flex-end",
        }}
      >
        <IconButton
          icon={X}
          accessibilityLabel="Close"
          onPress={() => router.back()}
          testID="close"
        />
      </View>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, padding: 20, gap: space.lg }}
      >
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: colors.danger,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Siren color={colors.onDanger} size={34} />
        </View>
        <Stack gap="sm">
          <Text variant="display" accessibilityRole="header">
            Need help?
          </Text>
          <Text tone="muted">
            The LetsGo safety team will see your live location and trip details
            straight away.
          </Text>
        </Stack>
        <View style={{ flex: 1 }} />
        <Stack gap="md">
          <Button
            label="Send alert"
            variant="danger"
            block
            onPress={send}
            testID="send-alert"
          />
          <Button
            label={`Call ${POLICE}`}
            variant="secondary"
            icon={Phone}
            block
            onPress={() => void callNumber(POLICE, toast)}
          />
          <Text variant="caption" tone="muted" style={{ textAlign: "center" }}>
            {POLICE} is the Namibian Police emergency line.
          </Text>
        </Stack>
      </ScrollView>
    </SafeAreaView>
  );
}
