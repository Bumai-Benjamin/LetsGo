import { Button, Stack, Text, space, useTheme } from "@letsgo/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CircleCheck } from "lucide-react-native";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatInternational } from "../../lib/phone";
import type { SupportTopic } from "../../lib/support";

/** The report is saved; the outbox sends it if it hasn't gone yet. */
export default function ReportSentScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { topic, driver, phone } = useLocalSearchParams<{
    topic: SupportTopic;
    driver?: string;
    phone?: string;
  }>();
  const number = phone ? formatInternational(phone) : "your number";
  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View
        style={{
          flex: 1,
          padding: 20,
          paddingTop: space.xl * 2,
          gap: space.lg,
        }}
      >
        <CircleCheck color={colors.link} size={56} />
        <Stack gap="sm">
          <Text variant="display" accessibilityRole="header">
            Report sent
          </Text>
          <Text tone="muted">
            {topic === "lost_item"
              ? `We've told ${driver ?? "the driver"} and our support team. We'll call you on ${number}.`
              : `Our support team will look into it and call you on ${number}.`}
          </Text>
          <Text tone="muted">
            You can follow your report under Account › Help.
          </Text>
        </Stack>
        <View style={{ flex: 1 }} />
        <Button
          label="Done"
          block
          onPress={() => router.dismissTo("/help")}
          testID="report-done"
        />
      </View>
    </SafeAreaView>
  );
}
