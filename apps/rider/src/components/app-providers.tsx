import { ThemeProvider, ToastProvider, useTheme } from "@letsgo/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  type Theme as NavigationTheme,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useMemo, type ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { usePreferences } from "../lib/preferences";
import { queryClient } from "../lib/query";

/** Matches screen backgrounds, the status bar and the phone's root view to the theme. */
function NavigationColors({ children }: { children: ReactNode }) {
  const { scheme, colors } = useTheme();
  const theme = useMemo<NavigationTheme>(() => {
    const base = scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.link,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.line,
      },
    };
  }, [scheme, colors]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
  }, [colors.background]);

  return (
    <NavigationThemeProvider value={theme}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      {children}
    </NavigationThemeProvider>
  );
}

export function AppProviders({ children }: { children: ReactNode }) {
  const appearance = usePreferences((state) => state.appearance);
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider preference={appearance}>
          <NavigationColors>
            <ToastProvider>{children}</ToastProvider>
          </NavigationColors>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
