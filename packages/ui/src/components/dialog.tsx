import { Modal, Pressable, View } from "react-native";
import { useTheme } from "../theme";
import { radius, space } from "../tokens";
import { Button } from "./buttons";
import { Row, Stack, Text } from "./layout";

export interface ConfirmDialogProps {
  visible: boolean;
  /** The real question, for example "Leave without saving?" or "Cancel this ride?". */
  title: string;
  message?: string;
  /** Names the action, for example "Leave" or "Cancel ride". Never "Yes". */
  confirmLabel: string;
  /** Names the way back. Defaults to "Cancel"; use "Keep ride" when "Cancel" would be confusing. */
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks before something that can't easily be undone. Both buttons say what they do. */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { colors } = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable
        accessibilityLabel={cancelLabel}
        onPress={onCancel}
        style={{
          flex: 1,
          backgroundColor: colors.scrim,
          justifyContent: "center",
          padding: space.xl,
        }}
      >
        <Pressable accessibilityRole="none" onPress={() => undefined}>
          <View
            accessibilityViewIsModal
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.xl,
              padding: space.xl,
              gap: space.lg,
            }}
          >
            <Stack gap="sm">
              <Text variant="title" accessibilityRole="header">
                {title}
              </Text>
              {message ? <Text tone="muted">{message}</Text> : null}
            </Stack>
            <Row gap="md">
              <Button
                label={cancelLabel}
                variant="secondary"
                onPress={onCancel}
                style={{ flex: 1 }}
                size="medium"
              />
              <Button
                label={confirmLabel}
                variant={destructive ? "danger" : "primary"}
                onPress={onConfirm}
                style={{ flex: 1 }}
                size="medium"
              />
            </Row>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
