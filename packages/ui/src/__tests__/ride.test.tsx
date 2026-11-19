import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import {
  RideOption,
  ThemeProvider,
  VehicleImage,
  minTouch,
  rideTypes,
  vehicleImages,
} from "../index";

describe("vehicle pictures", () => {
  it("has a picture for every ride type", () => {
    for (const type of rideTypes) {
      expect(vehicleImages[type]).toBeDefined();
    }
  });

  it("is decorative, so screen readers skip it", async () => {
    await render(<VehicleImage type="xl" testID="van" />);
    const image = screen.getByTestId("van");
    expect(image.props.accessible).toBe(false);
    expect(image.props.source).toBe(vehicleImages.xl);
  });
});

describe("RideOption", () => {
  const props = {
    type: "go" as const,
    name: "Go",
    detail: "4 seats · pickup in 3 min",
    price: "N$ 45",
    testID: "go",
  };

  it("reads out as one choice with its name, detail and price", async () => {
    await render(<RideOption {...props} selected onPress={() => undefined} />);
    const card = screen.getByRole("radio", {
      name: "Go, 4 seats · pickup in 3 min, N$ 45",
    });
    expect(card.props.accessibilityState).toMatchObject({ checked: true });
  });

  it("selects when any part of the card is tapped", async () => {
    const onPress = jest.fn();
    await render(<RideOption {...props} selected={false} onPress={onPress} />);
    await fireEvent.press(screen.getByText("N$ 45"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("shows the vehicle picture for its ride type", async () => {
    await render(
      <RideOption
        {...props}
        type="comfort"
        selected={false}
        onPress={() => undefined}
      />,
    );
    expect(screen.getByTestId("go-vehicle").props.source).toBe(
      vehicleImages.comfort,
    );
  });

  it("is a large tap target with the selected edge colour", async () => {
    await render(
      <ThemeProvider preference="dark">
        <RideOption {...props} selected onPress={() => undefined} />
      </ThemeProvider>,
    );
    const style = StyleSheet.flatten(screen.getByTestId("go").props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(minTouch);
    expect(style.borderColor).toBe("#FFC21C");
  });
});
