import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  act,
  cleanup,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { AppProviders } from "../components/app-providers";
import { RootNavigator } from "../components/root-navigator";
import { createPreviewBackend, setBackend, type Backend } from "../lib/backend";
import { useOutbox } from "../lib/outbox";
import { usePreferences } from "../lib/preferences";
import { saveName, useLocalProfile } from "../lib/profile";
import { queryClient } from "../lib/query";
import { resetSessionForTests, startSession } from "../lib/session";
import { flushNow } from "../lib/sync";
import { ApiError } from "../lib/types";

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

let backend: Backend;

/** Starts the app on Home's URL. Signed out unless a name is given; `adjust` can change the backend first. */
async function freshApp({
  signedInAs,
  adjust,
}: { signedInAs?: string; adjust?: (backend: Backend) => void } = {}) {
  backend = createPreviewBackend(0);
  if (signedInAs) {
    await backend.verifyCode(PHONE, "123456");
    await backend.updateMe({ firstName: signedInAs });
  }
  adjust?.(backend);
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
    expect(await screen.findByText("Where to?")).toBeTruthy();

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
    expect(await screen.findByText("Where to?")).toBeTruthy();
    expect(useLocalProfile.getState().firstName).toBe("Ndapewa");
  });
});

describe("Home", () => {
  it("shows skeletons while places load, then the places", async () => {
    let finish: (places: { id: string; name: string }[]) => void = () =>
      undefined;
    await freshApp({
      signedInAs: "Ndapewa",
      adjust: (b) => {
        b.listPopularPlaces = () =>
          new Promise((resolve) => (finish = resolve));
      },
    });
    expect(await screen.findByLabelText("Loading popular places")).toBeTruthy();
    await act(async () => finish([{ id: "maerua-mall", name: "Maerua Mall" }]));
    expect(await screen.findByText("Maerua Mall")).toBeTruthy();
    expect(screen.queryByLabelText("Loading popular places")).toBeNull();
  });

  it("shows something when there are no saved places yet", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    expect(await screen.findByTestId("saved-empty")).toHaveTextContent(
      "Save Home and Work to book them in one tap.",
    );
    expect(screen.getByRole("button", { name: "Add place" })).toBeTruthy();
  });

  it("offers Retry when popular places can't load", async () => {
    let fail = true;
    await freshApp({
      signedInAs: "Ndapewa",
      adjust: (b) => {
        const list = b.listPopularPlaces.bind(b);
        b.listPopularPlaces = async () => {
          if (fail) throw new ApiError(0, "NETWORK", "No connection");
          return list();
        };
      },
    });
    expect(
      await screen.findByText("Couldn't load popular places"),
    ).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Maerua Mall")).toBeTruthy();
  });
});

describe("Trips", () => {
  it("shows an empty state that leads back to booking", async () => {
    await freshApp({ signedInAs: "Ndapewa" });
    await fireEvent.press(await screen.findByRole("tab", { name: "Trips" }));
    expect(await screen.findByText("No trips yet")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Book ride" }));
    expect(await screen.findByText("Where to?")).toBeTruthy();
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
