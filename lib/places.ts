import type { LatLng, SafeZone } from "./types";

/**
 * IIT Mies campus safe zone. Approximate block boundary: 30th St (north), 35th St (south),
 * Federal St (west) and Michigan Ave (east). Ring is [lng, lat], closed.
 */
export const IIT_SAFE_ZONE: SafeZone = {
  id: "zone-mies",
  name: "IIT Mies Campus",
  polygon: [
    [-87.6292, 41.8402],
    [-87.6236, 41.8402],
    [-87.6236, 41.8312],
    [-87.6292, 41.8312],
    [-87.6292, 41.8402],
  ],
};

export interface Place extends LatLng {
  id: string;
  label: string;
}

/** Preset destinations shown as chips on the Map tab. */
export const DESTINATIONS: Place[] = [
  { id: "red-35", label: "35th St Red Line", lat: 41.8312, lng: -87.6298 },
  { id: "green-35", label: "Green Line 35th-Bronzeville", lat: 41.8317, lng: -87.6258 },
  { id: "mtcc", label: "McCormick Tribune Campus Center", lat: 41.8355, lng: -87.6262 },
  { id: "apartment", label: "Off-campus apartment", lat: 41.8445, lng: -87.619 },
];

/** Preset simulated GPS locations for the Demo Control Panel. */
export const SIM_LOCATIONS: Place[] = [
  { id: "campus", label: "Inside campus (MTCC)", lat: 41.8355, lng: -87.6262 },
  { id: "red-35", label: "35th St Red Line", lat: 41.8312, lng: -87.6298 },
  { id: "apartment", label: "Off-campus apartment", lat: 41.8445, lng: -87.619 },
  { id: "bronzeville", label: "Bronzeville (39th & King)", lat: 41.8241, lng: -87.6168 },
];

/** Safety cards shown to commuters. */
export const COMMUTER_CARDS = [
  {
    id: "red-35",
    title: "35th St Red Line",
    detail: "Use the lit 35th St bridge entrance. Stand near the CTA customer assistance area at night.",
  },
  {
    id: "green-35",
    title: "Green Line 35th-Bronzeville-IIT",
    detail: "Closest station to campus. Wait in the lit area by the stairs.",
  },
  {
    id: "parking",
    title: "Campus parking lots",
    detail: "Park near lights and walk with others. Call for an escort after dark.",
  },
];
