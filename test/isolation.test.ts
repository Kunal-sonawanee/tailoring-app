import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulidx";
import { api, login, newCustomer, seedShops } from "./helpers";
import type { Customer, CustomerProfile, Measurement } from "../shared/schemas";

// Proves one shop can never read or change another shop's data, on every Phase 1 route.
describe("shop isolation", () => {
  let a: string;
  let b: string;
  let secret: ReturnType<typeof newCustomer>;
  let measurementId: string;

  beforeEach(async () => {
    await seedShops();
    await env.DB.prepare("DELETE FROM measurements").run();
    await env.DB.prepare("DELETE FROM customers").run();
    a = await login("a");
    b = await login("b");
    secret = newCustomer({ customerNo: 7001, name: "Secret Sunita", phone: "919822099999", area: "Panchavati" });
    expect((await api("a", "PUT", `/customers/${secret.id}`, { body: secret.body, cookie: a })).status).toBe(201);
    measurementId = ulid();
    const m = await api("a", "PUT", `/measurements/${measurementId}`, {
      cookie: a,
      body: { customerId: secret.id, garmentTypeId: "gt_blouse_a", values: { chest: 34 }, notes: "" },
    });
    expect(m.status).toBe(201);
  });

  it("B cannot open A's customer", async () => {
    expect((await api("b", "GET", `/customers/${secret.id}`, { cookie: b })).status).toBe(404);
  });

  it("B's search never returns A's customers (name, phone, number)", async () => {
    for (const q of ["secret", "9822099999", "7001"]) {
      const res = await api("b", "POST", "/customers/search", { cookie: b, body: { q } });
      expect((await res.json()) as Customer[]).toEqual([]);
    }
  });

  it("B's recent list and areas don't include A's data", async () => {
    const recent = (await (await api("b", "GET", "/customers/recent", { cookie: b })).json()) as Customer[];
    expect(recent.find((c) => c.id === secret.id)).toBeUndefined();
    const areas = (await (await api("b", "GET", "/customers/areas", { cookie: b })).json()) as string[];
    expect(areas).not.toContain("Panchavati");
  });

  it("B's duplicate-phone check doesn't reveal A's customer", async () => {
    const res = await api("b", "POST", "/customers/check-phone", { cookie: b, body: { phone: "9822099999" } });
    expect((await res.json()) as Customer[]).toEqual([]);
  });

  it("B cannot overwrite A's customer by reusing its id", async () => {
    const res = await api("b", "PUT", `/customers/${secret.id}`, {
      cookie: b,
      body: { ...secret.body, name: "Hacked" },
    });
    expect(res.status).toBe(404);
    const still = (await (await api("a", "GET", `/customers/${secret.id}`, { cookie: a })).json()) as CustomerProfile;
    expect(still.customer.name).toBe("Secret Sunita");
  });

  it("B cannot delete A's customer", async () => {
    expect((await api("b", "DELETE", `/customers/${secret.id}`, { cookie: b })).status).toBe(404);
    expect((await api("a", "GET", `/customers/${secret.id}`, { cookie: a })).status).toBe(200);
  });

  it("B cannot read A's measurement history", async () => {
    const res = await api("b", "GET", `/measurements/customer/${secret.id}`, { cookie: b });
    expect((await res.json()) as Measurement[]).toEqual([]);
  });

  it("B cannot add a measurement to A's customer, nor use A's garment type", async () => {
    const toA = await api("b", "PUT", `/measurements/${ulid()}`, {
      cookie: b,
      body: { customerId: secret.id, garmentTypeId: "gt_blouse_b", values: { chest: 1 }, notes: "" },
    });
    expect(toA.status).toBe(404);

    const mine = newCustomer({ customerNo: 1 });
    await api("b", "PUT", `/customers/${mine.id}`, { body: mine.body, cookie: b });
    const withAGarment = await api("b", "PUT", `/measurements/${ulid()}`, {
      cookie: b,
      body: { customerId: mine.id, garmentTypeId: "gt_blouse_a", values: { chest: 1 }, notes: "" },
    });
    expect(withAGarment.status).toBe(404);
  });

  it("B cannot read A's measurement by re-sending its id", async () => {
    const res = await api("b", "PUT", `/measurements/${measurementId}`, {
      cookie: b,
      body: { customerId: secret.id, garmentTypeId: "gt_blouse_b", values: { chest: 1 }, notes: "" },
    });
    expect(res.status).toBe(404);
  });

  it("garment types and customer numbers are per shop", async () => {
    const g = (await (await api("b", "GET", "/garment-types", { cookie: b })).json()) as { id: string }[];
    expect(g.map((x) => x.id)).toEqual(["gt_blouse_b"]);
    // B can use the same customer number A uses
    const same = newCustomer({ customerNo: 7001 });
    expect((await api("b", "PUT", `/customers/${same.id}`, { body: same.body, cookie: b })).status).toBe(201);
  });

  it("data scope comes from the session's shop, not from SHOP_ID", async () => {
    // SHOP_ID only picks which shop's login screen to show. A's session always sees only A.
    const res = await api("b", "GET", `/customers/${secret.id}`, { cookie: a });
    expect(res.status).toBe(200); // still A's data, because the session belongs to shop A
    const profile = (await res.json()) as CustomerProfile;
    expect(profile.customer.id).toBe(secret.id);
  });
});
