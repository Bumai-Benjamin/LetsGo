/**
 * App settings from EXPO_PUBLIC_* variables (see .env.example). They must be read as
 * `process.env.EXPO_PUBLIC_…` so Expo can inline them at build time.
 */
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "";
const apiUrl = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
const previewAllowed = __DEV__ || process.env.EXPO_PUBLIC_PREVIEW === "1";
const configured = Boolean(supabaseUrl && supabaseKey && apiUrl);

/** LetsGo's support line. The real number isn't decided yet; the placeholder is in no one's use. */
const supportPhone = process.env.EXPO_PUBLIC_SUPPORT_PHONE || "+26461000000";

export const config = {
  supportPhone,
  supabaseUrl,
  supabaseKey,
  apiUrl,
  /**
   * Preview mode runs the app against a pretend backend on the phone (any Namibian
   * number, code 123456). Only in development builds, or review builds made with
   * EXPO_PUBLIC_PREVIEW=1, and only when the real settings are missing.
   */
  preview: !configured && previewAllowed,
  /** A release build with no settings can't work; the root layout says so. */
  missingSettings: !configured && !previewAllowed,
} as const;
