import {
  Button,
  ConfirmDialog,
  IconButton,
  Row,
  Stack,
  Text,
  space,
  useTheme,
  useToast,
} from "@letsgo/ui";
import { Redirect, useRouter } from "expo-router";
import {
  ChevronLeft,
  Clock,
  FileText,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { callNumber } from "../../components/booking/driver-card";
import { Note } from "../../components/booking/parts";
import { formatInternational } from "../../lib/phone";
import { useSession } from "../../lib/session";
import { POLICE, useSos } from "../../lib/sos";

function Fact({ icon: Icon, text }: { icon: typeof MapPin; text: string }) {
  const { colors } = useTheme();
  return (
    <Row gap="md" style={{ minHeight: 44 }}>
      <Icon color={colors.link} size={22} />
      <Text style={{ flex: 1 }}>{text}</Text>
    </Row>
  );
}

/** The alert stays on until the rider says they're safe (SDD 8.6). */
export default function SosSentScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const alert = useSos((state) => state.alert);
  const end = useSos((state) => state.end);
  const resume = useSos((state) => state.resume);
  const phone = useSession((state) => state.phone);
  const [asking, setAsking] = useState(false);

  if (!alert) return <Redirect href="/" />;
  const confirmed = alert.phase === "sent";
  // I'm safe was tapped but hasn't reached the server yet (no signal).
  const ending = alert.phase === "ending";
  const leave = () =>
    router.canGoBack() ? router.back() : router.replace("/");

  const title = ending
    ? "Ending alert"
    : confirmed
      ? "Alert sent"
      : "Sending alert";
  const text = ending
    ? "We'll tell the safety team you're safe as soon as there's signal. Changed your mind? Keep the alert on."
    : `The LetsGo safety team ${confirmed ? "has" : "will get"} your live location and trip details, and will call you${phone ? ` on ${formatInternational(phone)}` : ""}.`;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: space.sm,
          flexDirection: "row",
        }}
      >
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel={ending ? "Back" : "Back, the alert stays on"}
          onPress={leave}
          testID="back"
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
            backgroundColor: confirmed || ending ? colors.link : colors.danger,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ShieldCheck color={colors.onDanger} size={34} />
        </View>
        <Stack gap="sm">
          <Text variant="display" accessibilityRole="header" testID="sos-title">
            {title}
          </Text>
          <Text tone="muted">{text}</Text>
        </Stack>
        {!ending && !confirmed && alert.attempts > 0 ? (
          <Note tone="warning" testID="sos-retrying">
            No signal yet. The alert keeps trying every few seconds until it
            gets through.
          </Note>
        ) : null}
        {ending ? null : (
          <Stack gap="xs">
            <Fact icon={MapPin} text="Your location is shared live" />
            <Fact icon={FileText} text="Trip and driver details sent" />
            <Fact icon={Clock} text="Alert stays on until you're safe" />
            <Text variant="caption" tone="muted">
              Keep LetsGo open so your location keeps updating.
            </Text>
          </Stack>
        )}
        <View style={{ flex: 1 }} />
        <Stack gap="md">
          <Button
            label={`Call ${POLICE}`}
            variant="danger"
            icon={Phone}
            block
            onPress={() => void callNumber(POLICE, toast)}
          />
          {ending ? (
            <Button
              label="Keep alert"
              variant="secondary"
              block
              onPress={resume}
              testID="keep-alert"
            />
          ) : (
            <>
              <Button
                label="I'm safe"
                variant="secondary"
                block
                onPress={() => setAsking(true)}
                testID="im-safe"
              />
              <Text
                variant="caption"
                tone="muted"
                style={{ textAlign: "center" }}
              >
                Tap I'm safe once you're out of danger. It ends the alert.
              </Text>
            </>
          )}
        </Stack>
      </ScrollView>
      <ConfirmDialog
        visible={asking}
        title="End the alert?"
        message="Only end it once you're out of danger. The safety team stops following your location."
        confirmLabel="End alert"
        cancelLabel="Keep alert"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          end();
          toast("Ending the alert");
          leave();
        }}
      />
    </SafeAreaView>
  );
}
