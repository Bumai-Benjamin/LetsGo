import { fireEvent, render, screen } from "@testing-library/react-native";
import { Inbox } from "lucide-react-native";
import { StyleSheet } from "react-native";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  SkeletonGroup,
  SkeletonText,
  TextField,
  ThemeProvider,
  minTouch,
} from "../index";

function sizeOf(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style);
}

describe("Button", () => {
  it("says what it does and runs the action", async () => {
    const onPress = jest.fn();
    await render(<Button label="Request" onPress={onPress} testID="request" />);
    await fireEvent.press(screen.getByRole("button", { name: "Request" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("shows a spinner inside the button and ignores taps while it works", async () => {
    const onPress = jest.fn();
    await render(
      <Button label="Request" onPress={onPress} loading testID="request" />,
    );
    expect(screen.getByTestId("request-spinner")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Request" }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it("is at least 44 points tall", async () => {
    await render(
      <Button
        label="Delete"
        onPress={() => undefined}
        size="medium"
        testID="delete"
      />,
    );
    expect(sizeOf("delete").minHeight).toBeGreaterThanOrEqual(minTouch);
  });

  it("warns in development when a label is vague or too long", async () => {
    const warn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    await render(<Button label="Yes" onPress={() => undefined} />);
    await render(
      <Button
        label="Report a problem with this trip"
        onPress={() => undefined}
      />,
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("name the action"),
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("one or two"));
    warn.mockRestore();
  });
});

describe("IconButton", () => {
  it("is a 44 by 44 point target with a spoken label", async () => {
    await render(
      <IconButton
        icon={Inbox}
        accessibilityLabel="Back"
        onPress={() => undefined}
        testID="back"
      />,
    );
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(sizeOf("back")).toMatchObject({ width: minTouch, height: minTouch });
  });
});

describe("ListRow", () => {
  it("flips the switch when any part of the row is tapped", async () => {
    const onValueChange = jest.fn();
    await render(
      <ListRow
        kind="switch"
        title="Dark mode"
        value={false}
        onValueChange={onValueChange}
        testID="row"
      />,
    );
    const row = screen.getByRole("switch", { name: "Dark mode" });
    expect(row.props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(row);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it("is at least 44 points tall", async () => {
    await render(
      <ListRow title="Help" onPress={() => undefined} testID="row" />,
    );
    expect(sizeOf("row").minHeight).toBeGreaterThanOrEqual(minTouch);
  });
});

describe("ConfirmDialog", () => {
  it("names both outcomes instead of Yes and No", async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await render(
      <ConfirmDialog
        visible
        title="Leave without saving?"
        confirmLabel="Leave"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByText("Leave without saving?")).toBeTruthy();
    expect(screen.queryByText("Yes")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Leave" }));
    expect(onConfirm).toHaveBeenCalled();
    await fireEvent.press(
      screen.getAllByRole("button", { name: "Cancel" })[0]!,
    );
    expect(onCancel).toHaveBeenCalled();
  });
});

describe("Loading, empty and error states", () => {
  it("reads loading skeletons out once as Loading", async () => {
    await render(
      <SkeletonGroup testID="loading">
        <SkeletonText lines={3} />
      </SkeletonGroup>,
    );
    expect(screen.getByLabelText("Loading")).toBeTruthy();
  });

  it("gives an empty list a message and a next step", async () => {
    const onPress = jest.fn();
    await render(
      <EmptyState
        icon={Inbox}
        title="No trips yet"
        message="Your rides will show here."
        action={{ label: "Book ride", onPress }}
      />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Book ride" }));
    expect(onPress).toHaveBeenCalled();
  });

  it("offers Retry when something fails", async () => {
    const onRetry = jest.fn();
    await render(
      <ErrorState message="Check your connection." onRetry={onRetry} />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe("TextField", () => {
  it("shows the problem right under the field", async () => {
    await render(
      <TextField
        label="First name"
        error="Enter your first name"
        testID="first"
      />,
    );
    expect(screen.getByTestId("first-error")).toHaveTextContent(
      "Enter your first name",
    );
  });
});

describe("ThemeProvider", () => {
  it("uses the dark palette when dark is picked", async () => {
    await render(
      <ThemeProvider preference="dark">
        <Button
          label="Request"
          onPress={() => undefined}
          variant="secondary"
          testID="b"
        />
      </ThemeProvider>,
    );
    expect(sizeOf("b").backgroundColor).toBe("#18202D");
  });
});
