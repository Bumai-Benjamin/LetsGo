import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AppearancePreference } from "@letsgo/ui";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface PreferencesState {
  /** "system" follows the phone's light or dark setting (the default). */
  appearance: AppearancePreference;
  setAppearance: (appearance: AppearancePreference) => void;
}

export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      appearance: "system",
      setAppearance: (appearance) => set({ appearance }),
    }),
    {
      name: "letsgo.preferences",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ appearance: state.appearance }),
    },
  ),
);
