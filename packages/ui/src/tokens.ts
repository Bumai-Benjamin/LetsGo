/**
 * Design tokens for the Solar Yellow & Slate Blue look (SDD decision D10).
 * Every colour, space and size in the apps comes from here, so light and dark mode
 * always match and no screen invents its own values.
 */

export type ColorScheme = "light" | "dark";

export interface Palette {
  /** App background behind everything. */
  background: string;
  /** Sheets, cards and dialogs. */
  surface: string;
  /** Inputs, chips and raised controls on a surface. */
  raised: string;
  /** Soft slate tint for chips and info backgrounds. */
  mist: string;
  /** Borders and dividers. */
  line: string;
  /** Headings and body text. */
  text: string;
  /** Secondary text. */
  textMuted: string;
  /** Solar yellow: main buttons, selected states, the active tab. */
  accent: string;
  /** Text and icons on solar yellow. Light text never sits on yellow. */
  onAccent: string;
  /** Tint behind a selected option. */
  accentSoft: string;
  /** Edge of yellow marks (stars) so they hold up on light backgrounds. */
  accentEdge: string;
  /** Slate blue: route line, map pins and links. */
  link: string;
  /** Border of the field that has focus. */
  focus: string;
  /** Border of the selected option card (slate blue in light, yellow in dark). */
  selectedEdge: string;
  /** Inactive icons and tabs. */
  inactive: string;
  /** Floating dock. */
  dock: string;
  dockBorder: string;
  dockActive: string;
  dockText: string;
  /** SOS button and other red fills. */
  danger: string;
  /** Error messages and error borders; lighter in dark mode so it stays readable. */
  dangerText: string;
  onDanger: string;
  /** Map ground under the streets. */
  mapGround: string;
  /** Skeleton placeholders. */
  skeleton: string;
  /** Dim layer behind dialogs. */
  scrim: string;
  shadow: string;
}

export const palettes: Record<ColorScheme, Palette> = {
  light: {
    background: "#F7F8FA",
    surface: "#FFFFFF",
    raised: "#F7F8FA",
    mist: "#E4EAF2",
    line: "#E2E7EE",
    text: "#1E2B3C",
    textMuted: "#5A6779",
    accent: "#FFC21C",
    onAccent: "#1E2B3C",
    accentSoft: "#FFF3CC",
    accentEdge: "#8A5A00",
    link: "#46607F",
    focus: "#1E2B3C",
    selectedEdge: "#46607F",
    inactive: "#9AA7B8",
    dock: "#1E2B3C",
    dockBorder: "#1E2B3C",
    dockActive: "#33445C",
    dockText: "#FFFFFF",
    danger: "#C62828",
    dangerText: "#C62828",
    onDanger: "#FFFFFF",
    mapGround: "#EEF0F3",
    skeleton: "#E4EAF2",
    scrim: "rgba(30,43,60,0.45)",
    shadow: "#1E2B3C",
  },
  dark: {
    background: "#0F1520",
    surface: "#18202D",
    raised: "#212B3A",
    mist: "#243149",
    line: "#2C3747",
    text: "#F2F5F9",
    textMuted: "#A5B0C0",
    accent: "#FFC21C",
    onAccent: "#1E2B3C",
    accentSoft: "#3A3012",
    accentEdge: "#8A5A00",
    link: "#8DA9D4",
    focus: "#FFC21C",
    selectedEdge: "#FFC21C",
    inactive: "#8794A8",
    dock: "#212B3A",
    dockBorder: "#33415A",
    dockActive: "#33415A",
    dockText: "#F2F5F9",
    danger: "#C62828",
    dangerText: "#FF8A80",
    onDanger: "#FFFFFF",
    mapGround: "#131A26",
    skeleton: "#243149",
    scrim: "rgba(0,0,0,0.6)",
    shadow: "#000000",
  },
};

/** One spacing scale for every gap and padding, so spacing is even on every device. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;
export type Space = keyof typeof space;

export const radius = {
  sm: 8,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

/** Smallest tap target on iOS and Android. Everything you can tap is at least this big. */
export const minTouch = 44;

/**
 * Inter for text and Inter Tight for headings, one family name per weight (loaded by
 * each app). Weights follow the polished designs: 700 for headings and buttons, 600 for
 * labels, 500 for body and muted text.
 */
export const fonts = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  display: "InterTight_700Bold",
  displayMedium: "InterTight_600SemiBold",
} as const;

export const typeScale = {
  display: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: fonts.display,
    letterSpacing: -0.7,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontFamily: fonts.display,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fonts.bold,
    letterSpacing: -0.16,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: fonts.medium,
    letterSpacing: -0.16,
  },
  label: { fontSize: 14, lineHeight: 20, fontFamily: fonts.semibold },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: fonts.medium },
  overline: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fonts.bold,
    letterSpacing: 0.8,
  },
} as const;
/** The solar yellow gradient on main buttons and highlights, top to bottom. */
export const accentGradient = ["#FFCD3C", "#FFB905"] as const;

export type TextVariant = keyof typeof typeScale;
