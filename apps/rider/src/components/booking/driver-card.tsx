import { Row, Stack, Text, useTheme, useToast } from "@letsgo/ui";
import { Phone, Star } from "lucide-react-native";
import { Linking, Pressable, View } from "react-native";
import type { DepartureSummary } from "../../lib/booking-types";
import { formatInternational } from "../../lib/phone";
import { CardFrame, Pill } from "./cards";

export function firstName(name: string): string {
  return name.split(" ")[0] ?? name;
}

/**
 * Opens the phone's dialer with the driver's number (FR-R-13). Where the device can't
 * place calls (a tablet, the web preview), says so and shows the number instead.
 */
export async function callNumber(
  number: string,
  onUnavailable: (message: string) => void,
): Promise<void> {
  const url = `tel:${number}`;
  try {
    if (await Linking.canOpenURL(url)) {
      await Linking.openURL(url);
      return;
    }
  } catch {
    // Fall through to the message below.
  }
  onUnavailable(
    `This device can't make calls. The number is ${number.startsWith("+") ? formatInternational(number) : number}.`,
  );
}

/**
 * The driver, their vehicle and plate, with a Call button while the booking is live.
 * The phone number comes only with the rider's own active booking, never with search results.
 */
export function DriverCard({
  departure,
  phone,
}: {
  departure: DepartureSummary;
  phone?: string;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const { driver, vehicle } = departure;
  const name = firstName(driver.name);
  return (
    <CardFrame>
      <Row gap="md">
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: colors.accentSoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text variant="label">{driver.initials}</Text>
        </View>
        <Stack style={{ flex: 1 }}>
          <Row gap="xs">
            <Text variant="subtitle">{driver.name}</Text>
            <Star color={colors.accentEdge} fill={colors.accent} size={13} />
            <Text variant="caption">{driver.rating.toFixed(1)}</Text>
          </Row>
          <Row gap="sm">
            <Text variant="caption" tone="muted">
              {vehicle.make} {vehicle.model}
            </Text>
            <Pill text={vehicle.plate} tone="info" />
          </Row>
        </Stack>
        {phone ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Call ${name}`}
            onPress={() => void callNumber(phone, toast)}
            testID="call-driver"
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: colors.line,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Phone color={colors.text} size={20} />
          </Pressable>
        ) : null}
      </Row>
    </CardFrame>
  );
}
