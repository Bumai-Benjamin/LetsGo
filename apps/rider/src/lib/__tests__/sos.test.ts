import AsyncStorage from "@react-native-async-storage/async-storage";
import { createPreviewBackend, setBackend } from "../backend";
import type { SosAlert } from "../booking-types";
import { newUuid } from "../ids";
import { stepSos, useSos } from "../sos";

jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({
    status: "denied",
    canAskAgain: false,
  })),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(async () => null),
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  useSos.setState({ alert: null });
});

describe("the SOS sender", () => {
  it("sends at once, without waiting for a location", async () => {
    const backend = createPreviewBackend(0);
    setBackend(backend);
    useSos.getState().raise("b1");
    expect(await stepSos()).toBe("wait-location");
    expect(backend.sosAlerts()).toHaveLength(1);
    expect(backend.sosAlerts()[0]?.locations).toEqual([]);
    expect(useSos.getState().alert?.phase).toBe("sent");
  });

  it("never lets a late answer for an old alert change a newer one", async () => {
    const backend = createPreviewBackend(0);
    let answer!: (alert: SosAlert) => void;
    backend.sendSos = () => new Promise((resolve) => (answer = resolve));
    setBackend(backend);

    useSos.getState().raise("b1");
    const late = stepSos();
    // I'm safe, gone through, and a new alert raised before the first answer came back.
    useSos.getState().clear();
    useSos.getState().raise("b2");
    const newer = useSos.getState().alert!.key;
    answer({ id: "old", status: "open", createdAt: new Date().toISOString() });
    await late;

    expect(useSos.getState().alert).toMatchObject({
      key: newer,
      phase: "sending",
      bookingId: "b2",
    });
    expect(useSos.getState().alert?.serverId).toBeUndefined();
  });

  it("makes keys in the UUID format the API asks for", () => {
    const key = newUuid();
    expect(key).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(newUuid()).not.toBe(key);
  });
});
