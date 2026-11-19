import { useQuery } from "@tanstack/react-query";
import { getBackend } from "./backend";

export function useSavedPlaces() {
  return useQuery({
    queryKey: ["places", "saved"],
    queryFn: () => getBackend().listSavedPlaces(),
  });
}

export function usePopularPlaces() {
  return useQuery({
    queryKey: ["places", "popular"],
    queryFn: () => getBackend().listPopularPlaces(),
    staleTime: 60 * 60_000,
  });
}

export function useTrips() {
  return useQuery({
    queryKey: ["trips"],
    queryFn: () => getBackend().listTrips(),
  });
}
