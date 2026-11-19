/// <reference path="../assets.d.ts" />
import { Image, Pressable, type ImageSourcePropType } from "react-native";
import comfort from "../../assets/vehicles/comfort.png";
import go from "../../assets/vehicles/go.png";
import xl from "../../assets/vehicles/xl.png";
import { useTheme } from "../theme";
import { radius, space } from "../tokens";
import { Stack, Text } from "./layout";

export const rideTypes = ["go", "xl", "comfort"] as const;
export type RideType = (typeof rideTypes)[number];

/** The vehicle picture for each ride type: hatchback for Go, van for XL, sedan for Comfort. */
export const vehicleImages: Record<RideType, ImageSourcePropType> = {
  go,
  xl,
  comfort,
};

export interface VehicleImageProps {
  type: RideType;
  /** Width in points; the height keeps a 3:2 shape. */
  width?: number;
  testID?: string;
}

/** The vehicle picture on its own. Decorative: the ride name next to it says what it is. */
export function VehicleImage({ type, width = 72, testID }: VehicleImageProps) {
  return (
    <Image
      source={vehicleImages[type]}
      resizeMode="contain"
      accessible={false}
      accessibilityIgnoresInvertColors
      testID={testID}
      style={{ width, height: Math.round((width * 2) / 3) }}
    />
  );
}

export interface RideOptionProps {
  type: RideType;
  /** "Go", "XL", "Comfort". */
  name: string;
  /** Seats and pickup time, e.g. "4 seats · pickup in 3 min". */
  detail: string;
  /** Fixed fare, e.g. "N$ 45". */
  price: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}

/**
 * One ride type on the "Choose a ride" sheet. The whole card is the tap target and reads
 * out as a single choice.
 */
export function RideOption({
  type,
  name,
  detail,
  price,
  selected,
  onPress,
  testID,
}: RideOptionProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={`${name}, ${detail}, ${price}`}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => ({
        minHeight: 72,
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        paddingLeft: space.sm,
        paddingRight: space.lg,
        paddingVertical: space.xs,
        borderRadius: radius.lg,
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? colors.selectedEdge : colors.line,
        backgroundColor: selected ? colors.accentSoft : colors.surface,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <VehicleImage
        type={type}
        testID={testID ? `${testID}-vehicle` : undefined}
      />
      <Stack style={{ flex: 1 }} gap="xs">
        <Text variant="subtitle">{name}</Text>
        <Text variant="caption" tone="muted">
          {detail}
        </Text>
      </Stack>
      <Text variant="subtitle">{price}</Text>
    </Pressable>
  );
}
