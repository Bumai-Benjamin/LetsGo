import { Text, useTheme } from "@letsgo/ui";
import { Navigation } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Polyline, Rect } from "react-native-svg";
import type { Tracking } from "../../lib/booking-types";
import { drivenPart, fitToBox, nextStop } from "../../lib/tracking";

const MARKER = 40;

/**
 * The route between towns with the vehicle on it. Drawn from the stop positions rather than
 * map tiles, so it works offline and in preview; the tile map (MapLibre, SDD 4.4) can take
 * its place without changing the screen around it.
 */
export function RouteMap({
  tracking,
  vehicleLabel,
}: {
  tracking: Tracking;
  vehicleLabel: string;
}) {
  const { colors } = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height)
      setSize({ width, height });
  };

  const route = tracking.stops.map((stop) => stop.position);
  const project = useMemo(
    () => fitToBox(route, size.width, size.height, 56),
    // The stops don't move; only the box size changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [size.width, size.height, tracking.bookingId, route.length],
  );
  const toPoints = (points: typeof route) =>
    points
      .map(project)
      .map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)
      .join(" ");

  const vehicle = tracking.vehicle;
  const at = vehicle ? project(vehicle.position) : null;
  const driven = vehicle ? drivenPart(route, vehicle.position) : null;

  // The marker glides to each new position instead of jumping (SDD 4.4).
  const glide = useRef(
    new Animated.ValueXY({ x: at?.x ?? 0, y: at?.y ?? 0 }),
  ).current;
  const placed = useRef(false);
  useEffect(() => {
    // Wait for the real size, or the first glide would start from a point in a 0×0 box.
    if (!at || size.width === 0) return;
    const target = { x: at.x - MARKER / 2, y: at.y - MARKER / 2 };
    if (!placed.current) {
      glide.setValue(target);
      placed.current = true;
      return;
    }
    Animated.timing(glide, {
      toValue: target,
      duration: 900,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [at?.x, at?.y, glide, size.width]); // eslint-disable-line react-hooks/exhaustive-deps

  const upcoming = nextStop(tracking);
  const near =
    tracking.state === "arrived"
      ? `in ${tracking.stops[tracking.stops.length - 1]?.name}`
      : upcoming
        ? `on the way to ${upcoming.name}`
        : "";

  return (
    <View
      onLayout={onLayout}
      style={{ flex: 1, backgroundColor: colors.mapGround }}
      accessibilityRole="image"
      accessibilityLabel={`Map of the route from ${tracking.stops[0]?.name} to ${tracking.stops[tracking.stops.length - 1]?.name}`}
      testID="route-map"
    >
      {size.width > 0 ? (
        <>
          <Svg
            width={size.width}
            height={size.height}
            style={{ position: "absolute", left: 0, top: 0 }}
          >
            <Rect
              x={0}
              y={0}
              width={size.width}
              height={size.height}
              fill={colors.mapGround}
            />
            <Polyline
              points={toPoints(route)}
              fill="none"
              stroke={colors.surface}
              strokeWidth={12}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Polyline
              points={toPoints(route)}
              fill="none"
              stroke={colors.link}
              strokeWidth={5}
              strokeDasharray="2 9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {driven ? (
              <Polyline
                points={toPoints(driven)}
                fill="none"
                stroke={colors.link}
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
            {tracking.stops.map((stop, i) => {
              const p = project(stop.position);
              const end = i === 0 || i === tracking.stops.length - 1;
              return (
                <Circle
                  key={stop.name}
                  cx={p.x}
                  cy={p.y}
                  r={end ? 8 : 5}
                  fill={end ? colors.accent : colors.surface}
                  stroke={end ? colors.onAccent : colors.link}
                  strokeWidth={end ? 3 : 2.5}
                />
              );
            })}
          </Svg>
          {tracking.stops.map((stop) => {
            const p = project(stop.position);
            const left = p.x > size.width - 110;
            return (
              <View
                key={stop.name}
                pointerEvents="none"
                importantForAccessibility="no-hide-descendants"
                style={{
                  position: "absolute",
                  top: p.y - 30,
                  ...(left
                    ? { right: size.width - p.x - 10 }
                    : { left: Math.max(4, p.x - 10) }),
                  backgroundColor: colors.surface,
                  borderRadius: 8,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                }}
              >
                <Text variant="caption">{stop.name}</Text>
              </View>
            );
          })}
          {at ? (
            <Animated.View
              accessible
              accessibilityRole="image"
              accessibilityLabel={`${vehicleLabel}, ${near}`}
              testID="vehicle-marker"
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: MARKER,
                height: MARKER,
                borderRadius: MARKER / 2,
                backgroundColor: colors.accent,
                borderWidth: 3,
                borderColor: colors.surface,
                alignItems: "center",
                justifyContent: "center",
                transform: glide.getTranslateTransform(),
              }}
            >
              <View
                style={{
                  transform: [{ rotate: `${(vehicle?.heading ?? 0) - 45}deg` }],
                }}
              >
                <Navigation
                  color={colors.onAccent}
                  fill={colors.onAccent}
                  size={18}
                />
              </View>
            </Animated.View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
