import {
  Button,
  Card,
  ConfirmDialog,
  ListRow,
  Row,
  RowGroup,
  Screen,
  Stack,
  Text,
  useDockClearance,
  useTheme,
} from "@letsgo/ui";
import { useNetInfo } from "@react-native-community/netinfo";
import { useRouter } from "expo-router";
import { LifeBuoy, LogOut, Wrench } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { config } from "../../lib/config";
import { useOutbox } from "../../lib/outbox";
import { formatInternational } from "../../lib/phone";
import { usePreferences } from "../../lib/preferences";
import { useLocalProfile, useMe, useProfileSync } from "../../lib/profile";
import { signOut, useSession } from "../../lib/session";
import { useSos } from "../../lib/sos";

function NameSync() {
  const { isConnected } = useNetInfo();
  const sync = useProfileSync();
  const attempts = useOutbox(
    (state) =>
      state.jobs.find((job) => job.kind === "updateProfile")?.attempts ?? 0,
  );
  const { colors } = useTheme();

  if (sync.state === "failed") {
    return (
      <Card
        style={{ borderColor: colors.dangerText }}
        testID="name-sync-failed"
      >
        <Text tone="danger">
          Your name change hasn't reached LetsGo. {sync.error}
        </Text>
        <Button
          label="Retry"
          variant="secondary"
          size="medium"
          onPress={sync.retry}
          style={{ alignSelf: "flex-start" }}
        />
      </Card>
    );
  }
  if (sync.state === "saving" && (isConnected === false || attempts > 0)) {
    return (
      <Text variant="caption" tone="muted" testID="name-sync-waiting">
        Your name is saved on this phone. It will sync when you're back online.
      </Text>
    );
  }
  return null;
}

export default function AccountScreen() {
  const router = useRouter();
  const clearance = useDockClearance();
  const { colors, scheme } = useTheme();
  const phone = useSession((state) => state.phone);
  const firstName = useLocalProfile((state) => state.firstName) ?? "";
  const lastName = useLocalProfile((state) => state.lastName) ?? "";
  const appearance = usePreferences((state) => state.appearance);
  const setAppearance = usePreferences((state) => state.setAppearance);
  const unsynced = useProfileSync().state !== "synced";
  const sosOn = useSos((state) => Boolean(state.alert));
  const reportWaiting = useOutbox((state) =>
    state.jobs.some((job) => job.kind === "createSupportTicket"),
  );
  const [confirming, setConfirming] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  useMe(); // Picks up a name changed on another phone.

  const fullName = [firstName, lastName].filter(Boolean).join(" ");

  return (
    <Screen scroll edges={["top"]} bottomSpace={clearance} gap="xl">
      <Text variant="display" accessibilityRole="header">
        Account
      </Text>

      <Stack gap="md">
        <Row gap="lg">
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: colors.accent,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text variant="title" tone="onAccent">
              {firstName.slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <Stack gap="xs" style={{ flex: 1 }}>
            <Text variant="title">{fullName}</Text>
            {phone ? (
              <Text tone="muted">{formatInternational(phone)}</Text>
            ) : null}
          </Stack>
        </Row>
        <NameSync />
      </Stack>

      <RowGroup title="Profile">
        <ListRow
          title="Name"
          value={fullName}
          onPress={() => router.push("/edit-name")}
          testID="row-name"
        />
      </RowGroup>

      <RowGroup title="Appearance">
        <ListRow
          kind="switch"
          title="Use phone setting"
          subtitle="Light or dark, the same as your phone"
          value={appearance === "system"}
          onValueChange={(on) => setAppearance(on ? "system" : scheme)}
          testID="row-phone-setting"
        />
        {appearance !== "system" ? (
          <ListRow
            kind="switch"
            title="Dark mode"
            value={appearance === "dark"}
            onValueChange={(on) => setAppearance(on ? "dark" : "light")}
            testID="row-dark-mode"
          />
        ) : null}
      </RowGroup>

      <RowGroup title="Support">
        <ListRow
          title="Help"
          subtitle="Questions, reports and calling LetsGo"
          icon={LifeBuoy}
          onPress={() => router.push("/help")}
          testID="row-help"
        />
      </RowGroup>

      {__DEV__ || config.preview ? (
        <RowGroup title="Developer">
          <ListRow
            title="UI kit"
            subtitle="Every component, in light and dark"
            icon={Wrench}
            onPress={() => router.push("/ui-kit")}
            testID="row-ui-kit"
          />
        </RowGroup>
      ) : null}

      <Button
        label="Sign out"
        icon={LogOut}
        variant="secondary"
        block
        onPress={() => setConfirming(true)}
        testID="sign-out"
      />

      {sosOn ? (
        <ConfirmDialog
          visible={confirming}
          title="Your SOS alert is on"
          message="End it before you sign out, so the safety team knows you're safe."
          confirmLabel="Open alert"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            router.push("/sos/sent");
          }}
        />
      ) : (
        <ConfirmDialog
          visible={confirming}
          title="Sign out of LetsGo?"
          message={
            unsynced
              ? "Your latest name change hasn't reached LetsGo yet. Signing out now loses it."
              : reportWaiting
                ? "A report you made hasn't reached LetsGo yet. Signing out now loses it."
                : "You'll need a new SMS code to sign back in."
          }
          confirmLabel="Sign out"
          destructive
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            if (signingOut) return;
            setSigningOut(true);
            setConfirming(false);
            await signOut();
          }}
        />
      )}
    </Screen>
  );
}
