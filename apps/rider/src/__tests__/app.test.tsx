import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  act,
  cleanup,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { Linking } from "react-native";
import { AppProviders } from "../components/app-providers";
import { RootNavigator } from "../components/root-navigator";
import {
  createPreviewBackend,
  setBackend,
  type PreviewBackend,
} from "../lib/backend";
import { addDays, dayKey, formatTime, fromDayKey } from "../lib/dates";
import { ApiError } from "../lib/types";
import { useOutbox } from "../lib/outbox";
import { usePreferences } from "../lib/preferences";
import { saveName, useLocalProfile } from "../lib/profile";
import { queryClient } from "../lib/query";
import { resetSessionForTests, startSession } from "../lib/session";
import { stepSos, useSos } from "../lib/sos";
import { flushNow } from "../lib/sync";

jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({
    status: "granted",
  })),
  getForegroundPermissionsAsync: jest.fn(async () => ({
    status: "granted",
    canAskAgain: true,
  })),
  getCurrentPositionAsync: jest.fn(async () => ({
    coords: { latitude: -21.95, longitude: 16.2 },
  })),
  getLastKnownPositionAsync: jest.fn(async () => null),
}));

const PHONE = "+264812345678";

/** The real screens, with a root layout that skips font loading and the splash screen. */
function TestRoot() {
  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}

const app = { appDir: "src/app", overrides: { _layout: TestRoot } };

let backend: PreviewBackend;

/** Starts the app on Home's URL. Signed out unless a name is given; `adjust` can change the backend first. */
async function freshApp({
  signedInAs,
  adjust,
}: {
  signedInAs?: string;
  adjust?: (backend: PreviewBackend) => void | Promise<void>;
} = {}) {
  backend = createPreviewBackend(0);
  if (signedInAs) {
    await backend.verifyCode(PHONE, "123456");
    await backend.updateMe({ firstName: signedInAs });
  }
  await adjust?.(backend);
  setBackend(backend);
  await startSession();
  return renderRouter(app, { initialUrl: "/" });
}

afterEach(async () => {
  await cleanup();
  jest.useRealTimers();
});

beforeEach(async () => {
  await AsyncStorage.clear();
  resetSessionForTests();
  useLocalProfile.setState({ firstName: null, lastName: null });
  useOutbox.setState({ jobs: [] });
  useSos.setState({ alert: null });
  usePreferences.setState({ appearance: "system" });
  queryClient.clear();
  // No retries, and no clean-up timers that would keep Jest running after the tests.
  queryClient.setDefaultOptions({
    queries: { retry: false, networkMode: "always", gcTime: Infinity },
  });
});

describe("signing in", () => {
  it("takes a new rider from phone number to Home", async () => {
    await freshApp();
    expect(await screen.findByText("Your phone number")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("phone"), "0812345678");
    await fireEvent.press(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByText("Enter the code")).toBeTruthy();
    expect(screen.getByText("Sent by SMS to +264 81 234 5678.")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("code"), "123456");
    expect(await screen.findByText("What's your name?")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("first-name"), "Ndapewa");
    await fireEvent.press(screen.getByRole("button", { name: "Save name" }));
    expect(await screen.findByText("Where to next?")).toBeTruthy();

    // Saved on the phone first, then sent to the server.
    await act(() => flushNow());
    expect(useOutbox.getState().jobs).toEqual([]);
    expect((await backend.getMe())?.firstName).toBe("Ndapewa");
  });

  it("says what's wrong with the number, under the field", async () => {
    await freshApp();
    await fireEvent.changeText(
      await screen.findByTestId("phone"),
      "61 234 5678",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Send code" }));
    expect(screen.getByTestId("phone-error")).toHaveTextContent(
      "Enter a mobile number, like 81 234 5678",
    );
  });

  it("explains a wrong code and lets the rider try again", async () => {
    await freshApp();
    await fireEvent.changeText(
      await screen.findByTestId("phone"),
      "81 234 5678",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Send code" }));
    await fireEvent.changeText(await screen.findByTestId("code"), "000000");
    expect(await screen.findByTestId("code-error")).toHaveTextContent(
      "That code is wrong. In preview mode, use 123456.",
    );
  });

  it("asks for the first name before saving", async () => {
    await freshApp();
    await fireEvent.changeText(
      await screen.findByTestId("phone"),
      "81 234 5678",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Send code" }));
    await fireEvent.changeText(await screen.findByTestId("code"), "123456");
    await fireEvent.press(
      await screen.findByRole("button", { name: "Save name" }),
    );
    expect(screen.getByTestId("first-name-error")).toHaveTextContent(
      "Enter your first name",
    );
  });

  it("takes a returning rider straight to Home, even after a reinstall", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    expect(await screen.findByText("Where to next?")).toBeTruthy();
    expect(useLocalProfile.getState().firstName).toBe("Ndapewa");
  });
});

/** Tomorrow, or the day after when tomorrow is a Sunday (the sample routes don't run on Sundays). */
function travelDay(): string {
  const tomorrow = addDays(dayKey(), 1);
  return fromDayKey(tomorrow).getDay() === 0 ? addDays(tomorrow, 1) : tomorrow;
}

/** Home → Windhoek to Swakopmund → the 07:00 Quantum → seats 6 and 7. Leaves the rider on Choose seats. */
async function pickSeats() {
  await fireEvent.press(await screen.findByTestId("where-to"));
  await fireEvent.press(await screen.findByTestId("town-swakopmund"));
  await fireEvent.press(await screen.findByTestId(`quick-${travelDay()}`));
  await fireEvent.press(screen.getByTestId("find-trips"));
  await fireEvent.press(await screen.findByTestId("departure-07:00"));
  // The button is there, disabled, while the trip loads.
  await screen.findByText("Petrus N.");
  await fireEvent.press(screen.getByRole("button", { name: "Choose seats" }));
  await fireEvent.press(await screen.findByTestId("seat-6"));
  await fireEvent.press(screen.getByTestId("seat-7"));
}

/** From Choose seats to Review and pay, with 1 bag and a second passenger on seat 7. */
async function fillDetails() {
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Pickup and drop-off")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Bags and parcels")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("bags-1"));
  await fireEvent.press(screen.getByTestId("parcels-0"));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Who's travelling?")).toBeTruthy();
  await fireEvent.changeText(
    screen.getByTestId("name-7"),
    "Selma Nghipandulwa",
  );
  await fireEvent.changeText(screen.getByTestId("phone-7"), "81 765 4321");
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Review and pay")).toBeTruthy();
}

/** Books seats 6 and 7 and lands on "You're booked". */
async function bookTrip() {
  await pickSeats();
  await fillDetails();
  await fireEvent.press(screen.getByTestId("pay"));
  expect(await screen.findByText("You're booked")).toBeTruthy();
}

describe("Home", () => {
  it("greets the rider and shows an empty next-trip tile", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    expect(await screen.findByText("Where to next?")).toBeTruthy();
    expect(await screen.findByTestId("next-trip-empty")).toBeTruthy();
  });

  it("shows popular towns once they load", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    expect(await screen.findByTestId("popular-swakopmund")).toBeTruthy();
    expect(screen.queryByLabelText("Loading popular towns")).toBeNull();
  });
});

describe("booking a seat", () => {
  it("goes from Home to a ticket, taking a 25% deposit on the seat fares", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await pickSeats();
    expect(screen.getByTestId("seat-6")).toBeChecked();
    expect(screen.getByTestId("seat-7")).toBeChecked();
    await fillDetails();

    // 2 seats × N$ 280 = N$ 560; 1 bag each is included. Deposit is 25% of the fares.
    expect(screen.getByTestId("total")).toHaveTextContent("N$ 560");
    expect(screen.getByTestId("deposit")).toHaveTextContent("N$ 140");
    expect(screen.getByTestId("balance")).toHaveTextContent("N$ 420");
    expect(screen.getByTestId("hold-timer")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Pay N$ 140" }));
    expect(await screen.findByText("You're booked")).toBeTruthy();
    expect(screen.getByTestId("at-boarding")).toHaveTextContent("N$ 420");
    const reference = screen.getByTestId("reference");
    expect(reference).toHaveTextContent(/LG-[A-Z0-9]{4}/);

    await fireEvent.press(screen.getByRole("button", { name: "Show ticket" }));
    expect(await screen.findByTestId("ticket-reference")).toHaveTextContent(
      /LG-[A-Z0-9]{4}/,
    );
    expect(screen.getByRole("button", { name: "Share ticket" })).toBeTruthy();

    const [booking] = await backend.listBookings();
    expect(booking?.seats).toEqual([6, 7]);
    expect(booking?.passengers.map((p) => p.name)).toContain(
      "Selma Nghipandulwa",
    );
  });

  it("asks for the other passenger's name and number before review", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await pickSeats();
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await fireEvent.press(
      await screen.findByRole("button", { name: "Continue" }),
    );
    await fireEvent.press(await screen.findByTestId("bags-0"));
    await fireEvent.press(screen.getByTestId("parcels-0"));
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Who's travelling?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Enter their full name")).toBeTruthy();
    expect(screen.getByText("Enter your phone number")).toBeTruthy();
    expect(screen.queryByText("Review and pay")).toBeNull();
  });

  it("says which seat went when another rider takes it first", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await pickSeats();
    const departureId = `windhoek~swakopmund~${travelDay()}~0700`;
    backend.takeSeats(departureId, [7]);
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByTestId("seat-taken")).toHaveTextContent(
      /^Seat 7 was just taken/,
    );
    expect(screen.getByTestId("seat-6")).toBeChecked();
    expect(screen.getByTestId("seat-7")).not.toBeChecked();
  });

  it("lets the rider pick seats again when the hold runs out", async () => {
    await freshApp({
      signedInAs: "Ndapewa",
      adjust: (b) => {
        const hold = b.holdSeats.bind(b);
        b.holdSeats = async (...args) => ({
          ...(await hold(...args)),
          heldUntil: new Date(Date.now() - 1000).toISOString(),
        });
      },
    });
    await pickSeats();
    await fillDetails();
    expect(screen.getByTestId("hold-expired")).toBeTruthy();
    expect(screen.queryByTestId("pay")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Pick seats" }));
    expect(await screen.findByTestId("seat-6")).toBeTruthy();
  });

  it("shows nearby days when a day has no trips", async () => {
    await freshApp({
      signedInAs: "Ndapewa",
      adjust: (b) => {
        const search = b.searchDepartures.bind(b);
        b.searchDepartures = async (...args) => ({
          ...(await search(...args)),
          departures: [],
        });
      },
    });
    await fireEvent.press(await screen.findByTestId("where-to"));
    await fireEvent.press(await screen.findByTestId("town-swakopmund"));
    await fireEvent.press(await screen.findByTestId("find-trips"));
    expect(await screen.findByTestId("trips-empty")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Change route" })).toBeTruthy();
  });
});

describe("a booking", () => {
  it("can be cancelled, after saying the deposit is kept", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await bookTrip();
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    expect(await screen.findByTestId("booking-headline")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("cancel-booking"));
    expect(
      await screen.findByText(
        "You'll lose your N$ 140 deposit, and you won't be charged the rest. Seats 6 and 7 go back on sale.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Keep booking" })).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Cancel booking" });
    await fireEvent.press(buttons[buttons.length - 1]!);

    expect(await screen.findByText("You cancelled this booking")).toBeTruthy();
    const [booking] = await backend.listBookings();
    expect(booking?.status).toBe("cancelled");
  });

  it("offers other trips that day when the owner cancels", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await bookTrip();
    const [booking] = await backend.listBookings();
    await backend.adjustBooking(booking!.id, { status: "refunded" });
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    expect(await screen.findByText("Trip cancelled")).toBeTruthy();
    expect(await screen.findByText(/other trips that day/i)).toBeTruthy();
  });

  it("shows the new times when the trip runs late", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await bookTrip();
    const [booking] = await backend.listBookings();
    await backend.adjustBooking(booking!.id, { delayMinutes: 25 });
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    expect(await screen.findByText("Running 25 minutes late")).toBeTruthy();
    expect(screen.getByText("07:25")).toBeTruthy();
  });
});

describe("calling the driver", () => {
  it("opens the dialer with the driver's number from the booking", async () => {
    const canOpen = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await freshApp({ signedInAs: "Ndapewa" });
    await bookTrip();
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    await fireEvent.press(
      await screen.findByRole("button", { name: "Call Petrus" }),
    );
    const [booking] = await backend.listBookings();
    expect(booking?.driverPhone).toMatch(/^\+26481\d{7}$/);
    expect(open).toHaveBeenCalledWith(`tel:${booking?.driverPhone}`);
    canOpen.mockRestore();
    open.mockRestore();
  });

  it("shows the number when the device can't make calls", async () => {
    const canOpen = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(false);
    await freshApp({ signedInAs: "Ndapewa" });
    await bookTrip();
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    await fireEvent.press(await screen.findByTestId("call-driver"));
    expect(
      await screen.findByText(
        /This device can't make calls\. The number is \+264 81/,
      ),
    ).toBeTruthy();
    canOpen.mockRestore();
  });

  it("has no Call button once the booking is cancelled", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await bookTrip();
    const [booking] = await backend.listBookings();
    await backend.adjustBooking(booking!.id, { status: "cancelled" });
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    expect(await screen.findByText("You cancelled this booking")).toBeTruthy();
    expect(screen.queryByTestId("call-driver")).toBeNull();
  });
});

describe("tracking the trip", () => {
  async function openTracking(change?: (id: string) => Promise<void> | void) {
    await freshApp({ signedInAs: "Ndapewa" });
    await bookTrip();
    const [booking] = await backend.listBookings();
    await change?.(booking!.id);
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    await fireEvent.press(await screen.findByTestId("track"));
    return booking!;
  }

  it("says when tracking starts before the trip has left", async () => {
    await openTracking();
    expect(await screen.findByText("Tracking starts at 07:00")).toBeTruthy();
    expect(
      screen.getByText(
        "You'll see the minibus on the map from when it leaves Wernhil Park at 07:00.",
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("vehicle-marker")).toBeNull();
  });

  it("shows the vehicle on the way, the next stop and the arrival estimate", async () => {
    const booking = await openTracking((id) =>
      backend.adjustBooking(id, {
        departsAt: new Date(Date.now() - 100 * 60_000).toISOString(),
      }),
    );
    const [moved] = await backend.listBookings();
    expect(
      await screen.findByText(
        `Arrive about ${formatTime(moved!.departure.arrivesAt)}`,
      ),
    ).toBeTruthy();
    expect(screen.getByTestId("tracking-detail")).toHaveTextContent(
      "On the way · 15 min stop in Karibib, then Swakopmund",
    );
    await fireEvent(screen.getByTestId("route-map"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 420 } },
    });
    expect(
      await screen.findByLabelText("Your minibus, on the way to Karibib"),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Passed Windhoek, Okahandja; next Karibib"),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Call Petrus" })).toBeTruthy();
    expect(booking.reference).toMatch(/^LG-/);
  });

  it("says when the vehicle has lost signal", async () => {
    await openTracking(async (id) => {
      await backend.adjustBooking(id, {
        departsAt: new Date(Date.now() - 60 * 60_000).toISOString(),
      });
      backend.loseSignal(id, 5);
    });
    expect(await screen.findByTestId("tracking-stale")).toHaveTextContent(
      /^No signal from Petrus since \d\d:\d\d\. The map shows where the minibus was then\.$/,
    );
  });

  it("says when this phone is offline, keeping the last map", async () => {
    const booking = await openTracking((id) =>
      backend.adjustBooking(id, {
        departsAt: new Date(Date.now() - 60 * 60_000).toISOString(),
      }),
    );
    await screen.findByTestId("tracking-title");
    backend.getTracking = async () => {
      throw new ApiError(0, "NETWORK", "No connection.");
    };
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["tracking", booking.id] });
    });
    expect(await screen.findByTestId("tracking-offline")).toHaveTextContent(
      /^You're offline\. The map shows the trip as it was at \d\d:\d\d\.$/,
    );
    expect(screen.getByTestId("tracking-title")).toHaveTextContent(
      /^Arrive about/,
    );
    expect(screen.queryByTestId("tracking-stale")).toBeNull();
  });

  it("isn't offered once the booking is cancelled", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await bookTrip();
    const [booking] = await backend.listBookings();
    await backend.adjustBooking(booking!.id, { status: "cancelled" });
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    await screen.findByText("You cancelled this booking");
    expect(screen.queryByTestId("track")).toBeNull();
  });
});

describe("SOS", () => {
  async function openSos(adjust?: (b: PreviewBackend) => void) {
    await freshApp({ signedInAs: "Ndapewa", adjust });
    await bookTrip();
    const [booking] = await backend.listBookings();
    await backend.adjustBooking(booking!.id, {
      departsAt: new Date(Date.now() - 100 * 60_000).toISOString(),
    });
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    await fireEvent.press(await screen.findByTestId("track"));
    await screen.findByTestId("tracking-title");
    await fireEvent.press(
      screen.getByRole("button", { name: "SOS. Get help in an emergency" }),
    );
    expect(await screen.findByText("Need help?")).toBeTruthy();
    return booking!;
  }

  it("sends an alert with the trip and location, and keeps it on until the rider is safe", async () => {
    const booking = await openSos();
    await fireEvent.press(screen.getByTestId("send-alert"));
    expect(await screen.findByText("Alert sent")).toBeTruthy();
    expect(
      screen.getByText(
        "The LetsGo safety team has your live location and trip details, and will call you on +264 81 234 5678.",
      ),
    ).toBeTruthy();
    expect(backend.sosAlerts()[0]).toMatchObject({
      bookingId: booking.id,
      status: "open",
    });
    // The phone's position follows the alert.
    await waitFor(() =>
      expect(backend.sosAlerts()[0]!.locations.length).toBeGreaterThan(0),
    );

    await fireEvent.press(screen.getByTestId("im-safe"));
    expect(await screen.findByText("End the alert?")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Keep alert" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "End alert" }));
    await waitFor(() =>
      expect(backend.sosAlerts()[0]?.status).toBe("resolved"),
    );
    expect(useSos.getState().alert).toBeNull();
  });

  it("keeps trying when there's no signal, without making a second alert", async () => {
    let failures = 1;
    await openSos((b) => {
      const send = b.sendSos.bind(b);
      b.sendSos = async (...args) => {
        if (failures-- > 0) throw new ApiError(0, "NETWORK", "No connection.");
        return send(...args);
      };
    });
    await fireEvent.press(screen.getByTestId("send-alert"));
    expect(await screen.findByTestId("sos-retrying")).toBeTruthy();
    expect(screen.getByTestId("sos-title")).toHaveTextContent("Sending alert");
    expect(backend.sosAlerts()).toHaveLength(0);

    // The next retry gets through.
    await act(async () => {
      await stepSos();
    });
    expect(await screen.findByText("Alert sent")).toBeTruthy();
    await act(async () => {
      await stepSos();
    });
    expect(backend.sosAlerts()).toHaveLength(1);
  });

  it("shows the end as pending without signal, and can keep the alert instead", async () => {
    await openSos((b) => {
      b.endSos = async () => {
        throw new ApiError(0, "NETWORK", "No connection.");
      };
    });
    await fireEvent.press(screen.getByTestId("send-alert"));
    await screen.findByText("Alert sent");
    await fireEvent.press(screen.getByTestId("im-safe"));
    await fireEvent.press(
      await screen.findByRole("button", { name: "End alert" }),
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: "SOS alert is on. Open it" }),
    );
    expect(await screen.findByText("Ending alert")).toBeTruthy();
    expect(backend.sosAlerts()[0]?.status).toBe("open");
    await fireEvent.press(screen.getByTestId("keep-alert"));
    expect(await screen.findByText("Alert sent")).toBeTruthy();
    expect(useSos.getState().alert?.phase).toBe("sent");
  });

  it("lets go of an alert the server no longer has", async () => {
    await openSos((b) => {
      b.endSos = async () => {
        throw new ApiError(404, "NOT_FOUND", "No such alert.");
      };
    });
    await fireEvent.press(screen.getByTestId("send-alert"));
    await screen.findByText("Alert sent");
    await fireEvent.press(screen.getByTestId("im-safe"));
    await fireEvent.press(
      await screen.findByRole("button", { name: "End alert" }),
    );
    await waitFor(() => expect(useSos.getState().alert).toBeNull());
  });

  it("shows an alert that's on after a restart, and keeps the rider from signing out", async () => {
    await freshApp({
      signedInAs: "Ndapewa",
      adjust: async (b) => {
        const alert = await b.sendSos(
          {
            bookingId: null,
            location: null,
            raisedAt: new Date().toISOString(),
          },
          "11111111-1111-4111-8111-111111111111",
        );
        useSos.setState({
          alert: {
            key: "11111111-1111-4111-8111-111111111111",
            bookingId: null,
            raisedAt: Date.now(),
            location: null,
            phase: "sent",
            serverId: alert.id,
            attempts: 0,
          },
        });
      },
    });
    expect(await screen.findByTestId("sos-banner")).toBeTruthy();
    await fireEvent.press(await screen.findByRole("tab", { name: "Account" }));
    await fireEvent.press(await screen.findByTestId("sign-out"));
    expect(await screen.findByText("Your SOS alert is on")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Open alert" }));
    expect(await screen.findByText("Alert sent")).toBeTruthy();
  });

  it("offers the police line", async () => {
    const canOpen = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await openSos();
    expect(
      screen.getByText("10111 is the Namibian Police emergency line."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Call 10111" }));
    expect(open).toHaveBeenCalledWith("tel:10111");
    canOpen.mockRestore();
    open.mockRestore();
  });
});

describe("Help and reports", () => {
  async function openHelp() {
    await fireEvent.press(await screen.findByRole("tab", { name: "Account" }));
    await fireEvent.press(await screen.findByTestId("row-help"));
    expect(await screen.findByText("Help")).toBeTruthy();
  }

  /** A trip that has happened, so it can be reported on. Made before the app opens. */
  async function pastTrip(b: PreviewBackend) {
    const departureId = `windhoek~swakopmund~${travelDay()}~0700`;
    const hold = await b.holdSeats(departureId, [5], "past-hold");
    const booking = await b.book(
      {
        holdId: hold.id,
        pickup: { type: "point" },
        dropoff: { type: "point" },
        bags: 1,
        parcels: 0,
        passengers: [{ seat: 5, name: "Ndapewa", isRider: true }],
      },
      "past-book",
    );
    await b.adjustBooking(booking.id, { status: "completed" });
    return booking;
  }

  it("shows no reports yet, the common questions and the support line", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await openHelp();
    expect(await screen.findByTestId("reports-empty")).toHaveTextContent(
      /No reports yet/,
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "How does the deposit work?" }),
    );
    expect(
      await screen.findByText(
        /^When you book, you pay 25% of the seat fares by card/,
      ),
    ).toBeTruthy();
    expect(screen.getByTestId("call-letsgo")).toBeTruthy();
  });

  it("reports a lost item on a past trip and lists it", async () => {
    let booking!: Awaited<ReturnType<typeof pastTrip>>;
    await freshApp({
      signedInAs: "Ndapewa",
      adjust: async (b) => {
        booking = await pastTrip(b);
      },
    });
    await openHelp();
    await fireEvent.press(screen.getByTestId("report-problem"));
    expect(
      await screen.findByTestId(`trip-${booking.reference}`),
    ).toBeChecked();
    expect(screen.getByTestId("add-details")).toBeDisabled();
    await fireEvent.press(screen.getByTestId("topic-lost_item"));
    await fireEvent.press(screen.getByTestId("add-details"));

    expect(await screen.findByText("Lost item")).toBeTruthy();
    expect(
      screen.getByText(
        "We'll pass your message to Petrus and call you to arrange getting it back.",
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("send-report"));
    expect(screen.getByText("Tell us what happened")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("report-description"), "bag");
    expect(
      screen.getByText("Add a few more words so we can help"),
    ).toBeTruthy();
    await fireEvent.changeText(
      screen.getByTestId("report-description"),
      "Black backpack. It has a laptop inside.",
    );
    await fireEvent.press(screen.getByTestId("send-report"));

    expect(await screen.findByText("Report sent")).toBeTruthy();
    expect(
      screen.getByText(
        "We've told Petrus and our support team. We'll call you on +264 81 234 5678.",
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("report-done"));
    expect(
      await screen.findByLabelText(
        /^Lost item · Black backpack, Trip to Swakopmund, .+, Open$/,
      ),
    ).toBeTruthy();
    const [ticket] = await backend.listSupportTickets();
    expect(ticket).toMatchObject({
      bookingId: booking.id,
      topic: "lost_item",
      kind: "lost_item",
    });
  });

  it("says when there are no past trips to report on", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await openHelp();
    await fireEvent.press(screen.getByTestId("report-problem"));
    expect(await screen.findByText("No past trips")).toBeTruthy();
  });

  it("points to the police line when the rider felt unsafe", async () => {
    await freshApp({
      signedInAs: "Ndapewa",
      adjust: async (b) => void (await pastTrip(b)),
    });
    await openHelp();
    await fireEvent.press(screen.getByTestId("report-problem"));
    await fireEvent.press(await screen.findByTestId("topic-unsafe"));
    await fireEvent.press(screen.getByTestId("add-details"));
    expect(await screen.findByTestId("unsafe-note")).toHaveTextContent(
      "If you're in danger now, call 10111 (Namibian Police).",
    );
    expect(screen.getByRole("button", { name: "Call 10111" })).toBeTruthy();
  });

  it("keeps a report that didn't send and sends it on Retry", async () => {
    let failures = 1;
    await freshApp({
      signedInAs: "Ndapewa",
      adjust: async (b) => {
        await pastTrip(b);
        const create = b.createSupportTicket.bind(b);
        b.createSupportTicket = async (...args) => {
          if (failures-- > 0)
            throw new ApiError(422, "REJECTED", "Couldn't file that.");
          return create(...args);
        };
      },
    });
    await openHelp();
    await fireEvent.press(screen.getByTestId("report-problem"));
    await fireEvent.press(await screen.findByTestId("topic-payment"));
    await fireEvent.press(screen.getByTestId("add-details"));
    await fireEvent.changeText(
      await screen.findByTestId("report-description"),
      "I was charged the deposit twice for one booking",
    );
    await fireEvent.press(screen.getByTestId("send-report"));
    await fireEvent.press(await screen.findByTestId("report-done"));

    const failed = await screen.findByRole("button", {
      name: /^Deposit or payment · I was charged the deposit…, Trip to Swakopmund, .+, Not sent yet\. Retry$/,
    });
    expect(await backend.listSupportTickets()).toHaveLength(0);
    await fireEvent.press(failed);
    expect(await screen.findByLabelText(/, Open$/)).toBeTruthy();
    expect(await backend.listSupportTickets()).toHaveLength(1);
  });

  it("opens from a booking's Get help", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await bookTrip();
    await fireEvent.press(screen.getByRole("button", { name: "View booking" }));
    await fireEvent.press(
      await screen.findByRole("button", { name: "Get help" }),
    );
    expect(await screen.findByText(/common questions/i)).toBeTruthy();
  });
});

describe("Trips", () => {
  it("shows an empty state that leads back to booking", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await fireEvent.press(await screen.findByRole("tab", { name: "Trips" }));
    expect(await screen.findByText("No trips booked")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Book seat" }));
    expect(await screen.findByTestId("town-search")).toBeTruthy();
  });

  it("lists a booked trip under Upcoming and opens it", async () => {
    let reference = "";
    await freshApp({
      signedInAs: "Ndapewa",
      adjust: async (b) => {
        const departureId = `windhoek~swakopmund~${travelDay()}~0700`;
        const hold = await b.holdSeats(departureId, [5], "test-hold");
        const booking = await b.book(
          {
            holdId: hold.id,
            pickup: { type: "point" },
            dropoff: { type: "point" },
            bags: 1,
            parcels: 0,
            passengers: [{ seat: 5, name: "Ndapewa", isRider: true }],
          },
          "test-book",
        );
        reference = booking.reference;
      },
    });
    expect(await screen.findByTestId("next-trip")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Trips" }));
    await fireEvent.press(await screen.findByTestId(`booking-${reference}`));
    expect(await screen.findByText("Your booking")).toBeTruthy();
    expect(await screen.findByTestId("show-ticket")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Back" }));
    await fireEvent.press(await screen.findByTestId("segment-past"));
    expect(await screen.findByText("No past trips yet")).toBeTruthy();
  });
});

describe("Account", () => {
  it("follows the phone by default, and the whole row flips the switch", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await fireEvent.press(await screen.findByRole("tab", { name: "Account" }));

    const phoneSetting = await screen.findByRole("switch", {
      name: /Use phone setting/,
    });
    expect(phoneSetting.props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.queryByRole("switch", { name: "Dark mode" })).toBeNull();

    await fireEvent.press(phoneSetting);
    await fireEvent.press(
      await screen.findByRole("switch", { name: "Dark mode" }),
    );
    expect(usePreferences.getState().appearance).toBe("dark");
  });

  it("asks before signing out, with buttons that name what they do", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await fireEvent.press(await screen.findByRole("tab", { name: "Account" }));
    await fireEvent.press(await screen.findByTestId("sign-out"));

    expect(await screen.findByText("Sign out of LetsGo?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Yes" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Sign out of LetsGo?")).toBeNull();

    await fireEvent.press(screen.getByTestId("sign-out"));
    const signOutButtons = await screen.findAllByRole("button", {
      name: "Sign out",
    });
    await fireEvent.press(signOutButtons[signOutButtons.length - 1]!);
    expect(await screen.findByText("Your phone number")).toBeTruthy();
    expect(useLocalProfile.getState().firstName).toBeNull();
  });

  it("asks before leaving a name edit unsaved", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await fireEvent.press(await screen.findByRole("tab", { name: "Account" }));
    await fireEvent.press(await screen.findByTestId("row-name"));
    await fireEvent.changeText(
      await screen.findByTestId("last-name"),
      "Shikongo",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Back" }));

    expect(await screen.findByText("Leave without saving?")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Leave" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });
});

describe("saving first, syncing later", () => {
  it("shows a new name at once and sends it when the connection comes back", async () => {
    backend = createPreviewBackend(0);
    await backend.verifyCode(PHONE, "123456");
    await backend.updateMe({ firstName: "Ndapewa" });
    setBackend(backend);

    const update = backend.updateMe.bind(backend);
    let online = false;
    backend.updateMe = async (changes) => {
      if (!online) throw new ApiError(0, "NETWORK", "No connection");
      return update(changes);
    };

    saveName("Ndapewa", "Shikongo");
    expect(useLocalProfile.getState().lastName).toBe("Shikongo");

    await flushNow();
    expect(useOutbox.getState().jobs[0]).toMatchObject({
      state: "pending",
      attempts: 1,
    });
    expect((await backend.getMe())?.lastName).toBeUndefined();

    online = true;
    useOutbox.setState((state) => ({
      jobs: state.jobs.map((job) => ({ ...job, nextAttemptAt: 0 })),
    }));
    await flushNow();
    expect(useOutbox.getState().jobs).toEqual([]);
    expect((await backend.getMe())?.lastName).toBe("Shikongo");
  });
});
