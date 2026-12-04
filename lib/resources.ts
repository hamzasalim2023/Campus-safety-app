/**
 * Emergency resources (Req 3.1.3, HCI-04) and the offline cache (TC 2.17).
 * The cache logic takes its storage and fetcher as arguments so it can be unit tested.
 */

export interface Resource {
  id: string;
  label: string;
  detail: string;
  /** Phone number for a tel: link, or undefined for info-only items. */
  phone?: string;
  kind: "call" | "info";
  critical?: boolean;
}

/** Verify numbers with IIT Public Safety before any real use. */
export const RESOURCES: Resource[] = [
  { id: "iit-ps", label: "Call IIT Public Safety", detail: "24/7 emergency line", phone: "312-808-6363", kind: "call", critical: true },
  { id: "911", label: "Call 911", detail: "Police, fire, ambulance", phone: "911", kind: "call", critical: true },
  { id: "iit-ps-non", label: "Public Safety (non-emergency)", detail: "Reports, lost items, questions", phone: "312-808-6300", kind: "call" },
  {
    id: "escort",
    label: "Campus escort / transit info",
    detail: "Ask Public Safety for a walking escort on and near campus after dark. Nearest trains: Green Line 35th-Bronzeville-IIT, Red Line 35th St.",
    phone: "312-808-6363",
    kind: "call",
  },
  {
    id: "guidelines",
    label: "Safety guidelines",
    detail:
      "Walk in lit areas with others. Keep your phone charged. Share your route with a friend. If you feel unsafe, call Public Safety. You do not need to be sure it is an emergency.",
    kind: "info",
  },
];

export const RESOURCES_CACHE_KEY = "csa.resources.v1";

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface LoadedResources {
  resources: Resource[];
  source: "network" | "cache" | "bundled";
  offline: boolean;
}

/**
 * Load resources: network first, cache the result; if the network fails, use the cache;
 * if there is no cache yet, use the copy bundled with the app (core numbers always available).
 */
export async function loadResources(
  fetcher: () => Promise<Resource[]>,
  storage: KeyValueStorage,
): Promise<LoadedResources> {
  try {
    const resources = await fetcher();
    storage.setItem(RESOURCES_CACHE_KEY, JSON.stringify(resources));
    return { resources, source: "network", offline: false };
  } catch {
    const cached = storage.getItem(RESOURCES_CACHE_KEY);
    if (cached) {
      try {
        return { resources: JSON.parse(cached) as Resource[], source: "cache", offline: true };
      } catch {
        /* fall through */
      }
    }
    return { resources: RESOURCES, source: "bundled", offline: true };
  }
}
