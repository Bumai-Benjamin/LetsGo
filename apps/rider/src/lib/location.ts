import * as Location from "expo-location";
import type { GeoPoint } from "./booking-types";

/**
 * Asks for while-in-use location once, ahead of time (the tracking screen does this), so an
 * SOS never has to stop for the permission prompt.
 */
export async function askForLocation(): Promise<void> {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.status === "undetermined" && current.canAskAgain) {
      await Location.requestForegroundPermissionsAsync();
    }
  } catch {
    // Location is a help, never a blocker.
  }
}

async function readPosition(): Promise<GeoPoint | null> {
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.status !== "granted") return null;
  const position =
    (await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    })) ?? (await Location.getLastKnownPositionAsync());
  return position
    ? { lat: position.coords.latitude, lng: position.coords.longitude }
    : null;
}

/**
 * The phone's position, or null without permission or a fix within the time allowed. It
 * never asks for permission itself and never waits longer than timeoutMs.
 */
export async function currentLocation(
  timeoutMs = 5_000,
): Promise<GeoPoint | null> {
  try {
    return await Promise.race([
      readPosition(),
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), timeoutMs),
      ),
    ]);
  } catch {
    return null;
  }
}
