import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import {
  palettes,
  radius,
  space,
  type ColorScheme,
  type Palette,
} from "./tokens";

/** What the rider picked under Account. "system" follows the phone's setting. */
export type AppearancePreference = "system" | "light" | "dark";

export interface Theme {
  scheme: ColorScheme;
  colors: Palette;
  space: typeof space;
  radius: typeof radius;
}

export function themeFor(scheme: ColorScheme): Theme {
  return { scheme, colors: palettes[scheme], space, radius };
}

/** Works out the scheme to show from the rider's choice and the phone's setting. */
export function resolveScheme(
  preference: AppearancePreference,
  phoneScheme: string | null | undefined,
): ColorScheme {
  if (preference === "light" || preference === "dark") return preference;
  return phoneScheme === "dark" ? "dark" : "light";
}

const ThemeContext = createContext<Theme>(themeFor("light"));

export function ThemeProvider({
  preference = "system",
  children,
}: {
  preference?: AppearancePreference;
  children: ReactNode;
}) {
  const phoneScheme = useColorScheme();
  const scheme = resolveScheme(preference, phoneScheme);
  const theme = useMemo(() => themeFor(scheme), [scheme]);
  return (
    <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
