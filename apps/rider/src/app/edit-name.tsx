import {
  ConfirmDialog,
  IconButton,
  Row,
  Screen,
  Text,
  useToast,
} from "@letsgo/ui";
import { usePreventRemove, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { NameForm } from "../components/name-form";
import { saveName, useLocalProfile } from "../lib/profile";

export default function EditNameScreen() {
  const router = useRouter();
  const toast = useToast();
  const firstName = useLocalProfile((state) => state.firstName) ?? "";
  const lastName = useLocalProfile((state) => state.lastName) ?? "";
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [leave, setLeave] = useState<(() => void) | null>(null);

  // Ask before throwing away an edit, whichever way the rider leaves (back button, swipe).
  usePreventRemove(dirty, ({ repeat }) => setLeave(() => repeat));

  useEffect(() => {
    if (saved) router.back();
  }, [saved, router]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen scroll gap="xl">
        <Row gap="sm">
          <IconButton
            icon={ChevronLeft}
            accessibilityLabel="Back"
            onPress={() => router.back()}
          />
          <Text variant="title" accessibilityRole="header">
            Your name
          </Text>
        </Row>
        <NameForm
          initialFirst={firstName}
          initialLast={lastName}
          onDirtyChange={setDirty}
          onSave={(first, last) => {
            saveName(first, last);
            toast("Name saved");
            setDirty(false);
            setSaved(true);
          }}
        />
      </Screen>
      <ConfirmDialog
        visible={leave !== null}
        title="Leave without saving?"
        message="Your changes to your name will be lost."
        confirmLabel="Leave"
        destructive
        onCancel={() => setLeave(null)}
        onConfirm={() => {
          const go = leave;
          setLeave(null);
          setDirty(false);
          go?.();
        }}
      />
    </KeyboardAvoidingView>
  );
}
