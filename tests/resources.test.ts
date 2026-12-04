import { describe, expect, it } from "vitest";
import { loadResources, RESOURCES, RESOURCES_CACHE_KEY, type KeyValueStorage, type Resource } from "@/lib/resources";

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}
const offline = () => Promise.reject(new Error("No network connection"));

describe("Emergency resources (Req 3.1.3)", () => {
  it("TC 2.17: online load returns the list and saves it to the cache", async () => {
    const storage = memoryStorage();
    const r = await loadResources(() => Promise.resolve(RESOURCES), storage);
    expect(r.source).toBe("network");
    expect(r.offline).toBe(false);
    expect(storage.data.has(RESOURCES_CACHE_KEY)).toBe(true);
  });

  it("TC 2.17: offline load uses the cached list", async () => {
    const storage = memoryStorage();
    const custom: Resource[] = [{ id: "x", label: "Cached line", detail: "", phone: "555", kind: "call" }];
    storage.setItem(RESOURCES_CACHE_KEY, JSON.stringify(custom));
    const r = await loadResources(offline, storage);
    expect(r.source).toBe("cache");
    expect(r.offline).toBe(true);
    expect(r.resources[0].label).toBe("Cached line");
  });

  it("TC 2.17: offline with no cache still has core numbers built in", async () => {
    const r = await loadResources(offline, memoryStorage());
    expect(r.source).toBe("bundled");
    const phones = r.resources.map((x) => x.phone);
    expect(phones).toContain("911");
    expect(r.resources.some((x) => x.id === "iit-ps" && x.phone)).toBe(true);
  });

  it("TC 2.17: a corrupted cache falls back to the built-in list", async () => {
    const storage = memoryStorage();
    storage.setItem(RESOURCES_CACHE_KEY, "{not json");
    const r = await loadResources(offline, storage);
    expect(r.source).toBe("bundled");
  });
});
