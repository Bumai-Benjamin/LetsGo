import type { Place } from "./types";

/**
 * Places most riders head to, shown on Home until enough trips exist to rank them
 * (the API will serve this list later).
 */
export const popularPlaces: Place[] = [
  { id: "maerua-mall", name: "Maerua Mall" },
  { id: "wernhil-park", name: "Wernhil Park" },
  { id: "grove-mall", name: "Grove Mall" },
];
