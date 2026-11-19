import {
  Button,
  Chip,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  OfflineBanner,
  RideOption,
  Row,
  RowGroup,
  Screen,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Stack,
  Text,
  TextField,
  useToast,
  type RideType,
} from "@letsgo/ui";
import { useRouter } from "expo-router";
import {
  Briefcase,
  Car,
  ChevronLeft,
  House,
  Phone,
  Plus,
  Trash2,
} from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { View } from "react-native";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="md">
      <Text variant="overline" tone="muted" accessibilityRole="header">
        {title.toUpperCase()}
      </Text>
      {children}
    </Stack>
  );
}

const rides: { type: RideType; name: string; detail: string; price: string }[] =
  [
    {
      type: "go",
      name: "Go",
      detail: "4 seats · pickup in 3 min",
      price: "N$ 45",
    },
    {
      type: "xl",
      name: "XL",
      detail: "6 seats · pickup in 6 min",
      price: "N$ 70",
    },
    {
      type: "comfort",
      name: "Comfort",
      detail: "4 seats · pickup in 5 min",
      price: "N$ 60",
    },
  ];

/** Every shared component on one page, for checking the look in light and dark. */
export default function UiKitScreen() {
  const router = useRouter();
  const toast = useToast();
  const [ride, setRide] = useState<RideType>("go");
  const [notifications, setNotifications] = useState(true);
  const [payment, setPayment] = useState<"cash" | "card">("cash");
  const [dialog, setDialog] = useState(false);

  return (
    <Screen scroll gap="xl">
      <Row gap="sm">
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel="Back"
          onPress={() => router.back()}
        />
        <Text variant="title" accessibilityRole="header">
          UI kit
        </Text>
      </Row>

      <Section title="Ride options">
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          {rides.map((option) => (
            <RideOption
              key={option.type}
              {...option}
              selected={ride === option.type}
              onPress={() => setRide(option.type)}
            />
          ))}
        </View>
        <Button
          label="Request"
          onPress={() =>
            toast(`${rides.find((r) => r.type === ride)?.name} requested`)
          }
          block
        />
      </Section>

      <Section title="Buttons">
        <Button label="Request" onPress={() => undefined} block />
        <Button label="Request" onPress={() => undefined} loading block />
        <Row gap="sm" wrap>
          <Button
            label="Call driver"
            icon={Phone}
            variant="secondary"
            size="medium"
            onPress={() => undefined}
          />
          <Button
            label="Delete"
            icon={Trash2}
            variant="danger"
            size="medium"
            onPress={() => undefined}
          />
          <Button
            label="Cancel ride"
            variant="ghost"
            size="medium"
            onPress={() => undefined}
          />
        </Row>
      </Section>

      <Section title="Fields">
        <TextField
          label="Phone number"
          prefix={<Text variant="subtitle">+264</Text>}
          placeholder="81 234 5678"
        />
        <TextField
          label="First name"
          placeholder="First name"
          error="Enter your first name"
        />
      </Section>

      <Section title="Rows">
        <RowGroup>
          <ListRow title="Name" value="Ndapewa" onPress={() => undefined} />
          <ListRow
            kind="switch"
            title="Trip updates"
            subtitle="Tap anywhere on the row"
            value={notifications}
            onValueChange={setNotifications}
          />
          <ListRow
            kind="choice"
            title="Cash"
            selected={payment === "cash"}
            onPress={() => setPayment("cash")}
          />
          <ListRow
            kind="choice"
            title="Card"
            selected={payment === "card"}
            onPress={() => setPayment("card")}
          />
        </RowGroup>
      </Section>

      <Section title="Chips">
        <Row gap="sm" wrap>
          <Chip label="Home" icon={House} onPress={() => undefined} />
          <Chip
            label="Work"
            icon={Briefcase}
            tone="outline"
            onPress={() => undefined}
          />
          <Chip
            label="Add place"
            icon={Plus}
            tone="dashed"
            onPress={() => undefined}
          />
        </Row>
      </Section>

      <Section title="Loading">
        <SkeletonGroup>
          <Stack gap="md">
            <Row gap="md">
              <Skeleton width={44} height={44} rounded={22} />
              <View style={{ flex: 1 }}>
                <SkeletonText lines={2} />
              </View>
            </Row>
            <SkeletonText lines={3} />
          </Stack>
        </SkeletonGroup>
      </Section>

      <Section title="Empty and error">
        <EmptyState
          icon={Car}
          title="No trips yet"
          message="Your rides will show here."
          action={{ label: "Book ride", onPress: () => undefined }}
        />
        <ErrorState
          message="Check your connection and try again."
          onRetry={() => toast("Trying again")}
        />
        <OfflineBanner visible />
      </Section>

      <Section title="Dialogs and messages">
        <Row gap="sm" wrap>
          <Button
            label="Show dialog"
            variant="secondary"
            size="medium"
            onPress={() => setDialog(true)}
          />
          <Button
            label="Show message"
            variant="secondary"
            size="medium"
            onPress={() => toast("Place saved")}
          />
        </Row>
      </Section>

      <ConfirmDialog
        visible={dialog}
        title="Leave without saving?"
        message="Your changes will be lost."
        confirmLabel="Leave"
        destructive
        onCancel={() => setDialog(false)}
        onConfirm={() => setDialog(false)}
      />
    </Screen>
  );
}
