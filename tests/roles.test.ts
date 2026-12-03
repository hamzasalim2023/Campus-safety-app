import { beforeEach, describe, expect, it } from "vitest";
import { GET as officerAlerts } from "@/app/api/officer/alerts/route";
import { POST as ack } from "@/app/api/officer/alerts/[id]/ack/route";
import { POST as resolve } from "@/app/api/officer/alerts/[id]/resolve/route";
import { POST as broadcast } from "@/app/api/officer/notices/route";
import { SESSION_HEADER } from "@/lib/server/http";
import { resetStoreForTests, type Store } from "@/lib/server/store";
import { officerAlertView } from "@/lib/server/views";

let store: Store;
const req = (path: string, token: string | null, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(token ? { [SESSION_HEADER]: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  store = resetStoreForTests();
});

function panicFor(userId: string) {
  return store.createAlert({
    userId,
    role: "ON_CAMPUS_STUDENT",
    type: "PANIC",
    lat: 41.8355,
    lng: -87.6262,
    accuracy: 8,
    locationAt: store.now(),
    deliveryStatus: "DELIVERED",
    channel: "APP",
  });
}

describe("Role-based access (Req 3.1.4, CCI-07)", () => {
  const students = ["u-oncampus", "u-offcampus", "u-commuter", "u-faculty"];

  it.each(students)("TC 2.18: %s gets 403 on every /api/officer/* endpoint", async (userId) => {
    const token = store.signIn(userId)!;
    const a = panicFor("u-oncampus");
    const responses = [
      await officerAlerts(req("/api/officer/alerts", token)),
      await ack(req(`/api/officer/alerts/${a.id}/ack`, token, {}), params(a.id)),
      await resolve(req(`/api/officer/alerts/${a.id}/resolve`, token, {}), params(a.id)),
      await broadcast(req("/api/officer/notices", token, { title: "x", body: "y", severity: "CRITICAL" })),
    ];
    for (const r of responses) expect(r.status).toBe(403);
    // Nothing changed.
    expect(a.status).toBe("NEW");
    expect(store.notices.find((n) => n.title === "x")).toBeUndefined();
    expect(store.log.some((l) => l.kind === "SECURITY")).toBe(true);
  });

  it("TC 2.18: no session at all gets 401", async () => {
    expect((await officerAlerts(req("/api/officer/alerts", null))).status).toBe(401);
  });

  it("TC 2.18: an officer can list, acknowledge, resolve and broadcast", async () => {
    const token = store.signIn("u-officer")!;
    const a = panicFor("u-oncampus");
    const list = await officerAlerts(req("/api/officer/alerts", token));
    expect(list.status).toBe(200);
    expect((await list.json()).alerts).toHaveLength(1);
    expect((await ack(req("", token, {}), params(a.id))).status).toBe(200);
    expect(a.status).toBe("ACKNOWLEDGED");
    expect(a.ackAt).toBeDefined();
    expect((await resolve(req("", token, {}), params(a.id))).status).toBe(200);
    expect(a.status).toBe("RESOLVED");
    const b = await broadcast(req("", token, { title: "Test", body: "Body", severity: "CRITICAL" }));
    expect(b.status).toBe(201);
    expect(store.notices[0].severity).toBe("CRITICAL");
  });

  it("TC 2.19: contact details are shown only while an alert is active (data minimization)", () => {
    const a = panicFor("u-oncampus");
    expect(officerAlertView(store, a).contact).not.toBeNull();
    store.resolve(a.id, "test");
    const v = officerAlertView(store, a);
    expect(v.contact).toBeNull();
    expect(v.userName).not.toContain("Aisha");
  });
});
