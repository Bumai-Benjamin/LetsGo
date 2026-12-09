import * as Location from "expo-location";
import type { GeoPoint } from "./booking-types";

/**
 * The phone's position, asking for permission the first time. Returns null when the rider
 * says no or there's no fix within a few seconds, so callers never wait on GPS.
 */
export async function currentLocation(
  timeoutMs = 5_000,
): Promise<GeoPoint | null> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") return null;
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }),
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), timeoutMs),
      ),
    ]);
    const position = fix ?? (await Location.getLastKnownPositionAsync());
    return position
      ? { lat: position.coords.latitude, lng: position.coords.longitude }
      : null;
  } catch {
    return null;
  }
}
