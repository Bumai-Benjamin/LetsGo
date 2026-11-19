import { useTheme } from "@letsgo/ui";
import { StyleSheet, View } from "react-native";
import Svg, { G, Path, Rect } from "react-native-svg";

/**
 * A stand-in street map, drawn to match the designs, until the real map arrives with
 * pickup and drop-off (LG-28). It stretches to fill whatever space it's given.
 */
const streets = {
  light: {
    ground: "#EEF0F3",
    park: "#E3E8E4",
    river: "#E2E0EA",
    edge: "#D9DCE2",
    street: "#FFFFFF",
    roadEdge: "#D2D5DC",
    road: "#FFFFFF",
  },
  dark: {
    ground: "#131A26",
    park: "#152320",
    river: "#1A2234",
    edge: "#0D121A",
    street: "#263142",
    roadEdge: "#0D121A",
    road: "#34425A",
  },
};

const GRID = [
  "M -10 110 H 400",
  "M -10 200 H 400",
  "M -10 290 H 400",
  "M -10 380 H 400",
  "M -10 470 H 400",
  "M -10 560 H 400",
  "M -10 650 H 400",
  "M -10 740 H 400",
  "M 40 -10 V 854",
  "M 130 -10 V 854",
  "M 220 -10 V 854",
  "M 310 -10 V 854",
];
const ROADS = [
  "M -20 152 C 100 168 180 250 252 326 S 360 466 410 492",
  "M 178 -20 C 170 120 196 230 176 338 S 150 610 204 864",
  "M -20 604 C 120 566 250 626 410 586",
];

export function MapBackdrop() {
  const { scheme, colors } = useTheme();
  const c = streets[scheme];
  return (
    <View
      style={StyleSheet.absoluteFill}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 390 844"
        preserveAspectRatio="xMidYMid slice"
      >
        <Rect width={390} height={844} fill={c.ground} />
        <Rect x={232} y={122} width={66} height={66} rx={14} fill={c.park} />
        <Rect x={12} y={392} width={106} height={66} rx={16} fill={c.park} />
        <Rect x={232} y={482} width={140} height={66} rx={16} fill={c.park} />
        <Path
          d="M -20 520 C 80 500 140 430 230 445 S 360 520 410 470"
          fill="none"
          stroke={c.river}
          strokeWidth={16}
          strokeLinecap="round"
        />
        <G fill="none" stroke={c.edge} strokeWidth={7}>
          {GRID.map((d) => (
            <Path key={d} d={d} />
          ))}
        </G>
        <G fill="none" stroke={c.street} strokeWidth={5}>
          {GRID.map((d) => (
            <Path key={d} d={d} />
          ))}
        </G>
        <G
          fill="none"
          stroke={c.roadEdge}
          strokeWidth={15}
          strokeLinecap="round"
        >
          {ROADS.map((d) => (
            <Path key={d} d={d} />
          ))}
        </G>
        <G fill="none" stroke={c.road} strokeWidth={10} strokeLinecap="round">
          {ROADS.map((d) => (
            <Path key={d} d={d} />
          ))}
        </G>
      </Svg>
      {/* You are here */}
      <View
        style={{
          position: "absolute",
          left: "50%",
          top: "30%",
          width: 22,
          height: 22,
          marginLeft: -11,
          borderRadius: 11,
          backgroundColor: colors.link,
          borderWidth: 4,
          borderColor: colors.surface,
          shadowColor: colors.shadow,
          shadowOpacity: 0.3,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 2 },
          elevation: 4,
        }}
      />
    </View>
  );
}
