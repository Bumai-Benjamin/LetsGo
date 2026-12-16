/// <reference types="expo/types" />

declare namespace NodeJS {
  interface ProcessEnv {
    /** Supabase project URL, e.g. https://xyz.supabase.co */
    EXPO_PUBLIC_SUPABASE_URL?: string;
    /** Supabase publishable (anon) key. Safe to ship in the app. */
    EXPO_PUBLIC_SUPABASE_KEY?: string;
    /** LetsGo API base URL, e.g. https://api.letsgo.na */
    EXPO_PUBLIC_API_URL?: string;
  }
}
