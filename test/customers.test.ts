import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { ulid } from "ulidx";
import * as schema from "../worker/db/schema";
import { nightlyCleanup } from "../worker/cleanup";
import { api, login, newCustomer, seedShops } from "./helpers";
import type { Customer, CustomerProfile, Measurement } from "../shared/schemas";

let a: string;

beforeEach(async () => {
  await seedShops();
  await env.DB.prepare("DELETE FROM measurements").run();
  await env.DB.prepare("DELETE FROM customers").run();
  a = await login("a");
});

const put = (c: ReturnType<typeof newCustomer>) => api("a", "PUT", `/customers/${c.id}`, { body: c.body, cookie: a });
const search = async (q: string) =>
  (await (await api("a", "POST", "/customers/search", { cookie: a, body: { q } })).json()) as Customer[];

describe("customers", () => {
  it("creates, then updates with the same id (idempotent PUT)", async () => {
    const c = newCustomer({ customerNo: 10, name: "Sunita" });
    expect((await put(c)).status).toBe(201);
    expect((await put(c)).status).toBe(200);
    c.body.name = "Sunita Patil";
    const res = await put(c);
    expect(((await res.json()) as Customer).name).toBe("Sunita Patil");
  });

  it("rejects bad ids and bad input", async () => {
    const c = newCustomer();
    expect((await api("a", "PUT", "/customers/not-a-ulid", { body: c.body, cookie: a })).status).toBe(400);
    expect((await api("a", "PUT", `/customers/${c.id}`, { body: { ...c.body, name: " " }, cookie: a })).status).toBe(400);
    expect((await api("a", "PUT", `/customers/${c.id}`, { body: { ...c.body, phone: "12345" }, cookie: a })).status).toBe(400);
  });

  it("customer number is unique per shop and next-no suggests max+1", async () => {
    await put(newCustomer({ customerNo: 250 }));
    const dup = await put(newCustomer({ customerNo: 250 }));
    expect(dup.status).toBe(409);
    expect(((await dup.json()) as { error: string }).error).toBe("customer_no_taken");
    const next = (await (await api("a", "GET", "/customers/next-no", { cookie: a })).json()) as { next: number };
    expect(next.next).toBe(251);
  });

  it("warns about duplicate phones but allows saving (families share phones)", async () => {
    const mom = newCustomer({ customerNo: 1, name: "Mom", phone: "919822012345" });
    await put(mom);
    const check = await api("a", "POST", "/customers/check-phone", { cookie: a, body: { phone: "98220 12345" } });
    expect(((await check.json()) as Customer[]).map((c) => c.id)).toEqual([mom.id]);
    expect((await put(newCustomer({ customerNo: 2, name: "Daughter", phone: "919822012345" }))).status).toBe(201);
    // excluding yourself when editing
    const self = await api("a", "POST", "/customers/check-phone", {
      cookie: a,
      body: { phone: "9822012345", excludeId: mom.id },
    });
    expect(((await self.json()) as Customer[]).map((c) => c.name)).toEqual(["Daughter"]);
  });
});

describe("search", () => {
  beforeEach(async () => {
    await put(newCustomer({ customerNo: 101, name: "सुनीता पाटील", phone: "919822012345" }));
    await put(newCustomer({ customerNo: 102, name: "Priya Deshmukh", phone: "919890101010" }));
    await put(newCustomer({ customerNo: 1101, name: "Kavita Wagh", phone: null }));
  });

  it("finds by name, any case, Devanagari too", async () => {
    expect((await search("priya")).map((c) => c.customerNo)).toEqual([102]);
    expect((await search("DESH")).map((c) => c.customerNo)).toEqual([102]);
    expect((await search("पाटील")).map((c) => c.customerNo)).toEqual([101]);
  });

  it("finds by any 4+ digits of the phone", async () => {
    expect((await search("2012")).map((c) => c.customerNo)).toEqual([101]);
    expect((await search("98901 01010")).map((c) => c.customerNo)).toEqual([102]);
  });

  it("short numbers match customer number only; exact number ranks first", async () => {
    expect((await search("101")).map((c) => c.customerNo)).toEqual([101]);
    // "1101" is a customer number AND appears in Priya's phone (9890101010 doesn't contain 1101; 919822012345 doesn't either)
    expect((await search("1101"))[0].customerNo).toBe(1101);
  });

  it("treats % and _ literally", async () => {
    expect(await search("%")).toEqual([]);
    expect(await search("_")).toEqual([]);
  });

  it("doesn't return deleted customers", async () => {
    const [p] = await search("priya");
    await api("a", "DELETE", `/customers/${p.id}`, { cookie: a });
    expect(await search("priya")).toEqual([]);
  });
});

describe("measurements", () => {
  const save = (customerId: string, values: Record<string, number>, takenAt?: number) =>
    api("a", "PUT", `/measurements/${ulid()}`, {
      cookie: a,
      body: { customerId, garmentTypeId: "gt_blouse_a", values, notes: "", takenAt },
    });

  it("never overwrites: each save is a new row; profile shows the latest", async () => {
    const c = newCustomer({ customerNo: 5 });
    await put(c);
    const now = Date.now();
    await save(c.id, { chest: 34, length: 14 }, now - 1000 * 60 * 60 * 24 * 300);
    await save(c.id, { chest: 35 }, now);

    const profile = (await (await api("a", "GET", `/customers/${c.id}`, { cookie: a })).json()) as CustomerProfile;
    expect(profile.latest).toHaveLength(1);
    expect(profile.latest[0].values).toEqual({ chest: 35 });
    expect(profile.counts.gt_blouse_a).toBe(2);

    const history = (await (
      await api("a", "GET", `/measurements/customer/${c.id}?garment=gt_blouse_a`, { cookie: a })
    ).json()) as Measurement[];
    expect(history.map((m) => m.values.chest)).toEqual([35, 34]);
  });

  it("re-sending the same measurement id doesn't create a duplicate", async () => {
    const c = newCustomer({ customerNo: 6 });
    await put(c);
    const id = ulid();
    const body = { customerId: c.id, garmentTypeId: "gt_blouse_a", values: { chest: 30 }, notes: "" };
    expect((await api("a", "PUT", `/measurements/${id}`, { cookie: a, body })).status).toBe(201);
    expect((await api("a", "PUT", `/measurements/${id}`, { cookie: a, body: { ...body, values: { chest: 99 } } })).status).toBe(200);
    const history = (await (await api("a", "GET", `/measurements/customer/${c.id}`, { cookie: a })).json()) as Measurement[];
    expect(history.map((m) => m.values.chest)).toEqual([30]);
  });

  it("keeps only the garment's fields; allows partial sets; rejects empty sets", async () => {
    const c = newCustomer({ customerNo: 7 });
    await put(c);
    const res = await save(c.id, { chest: 34, bogus: 3 });
    expect(((await res.json()) as Measurement).values).toEqual({ chest: 34 });
    expect((await save(c.id, {})).status).toBe(400);
  });

  it("allows out-of-range values (warning is client-side) but not absurd ones", async () => {
    const c = newCustomer({ customerNo: 8 });
    await put(c);
    expect((await save(c.id, { chest: 95 })).status).toBe(201);
    expect((await save(c.id, { chest: 5000 })).status).toBe(400);
    expect((await save(c.id, { chest: -1 })).status).toBe(400);
  });
});

describe("nightly cleanup", () => {
  it("hard-deletes customers soft-deleted more than 30 days ago, with measurements", async () => {
    const old = newCustomer({ customerNo: 1 });
    const recent = newCustomer({ customerNo: 2 });
    await put(old);
    await put(recent);
    await api("a", "PUT", `/measurements/${ulid()}`, {
      cookie: a,
      body: { customerId: old.id, garmentTypeId: "gt_blouse_a", values: { chest: 1 }, notes: "" },
    });
    await api("a", "DELETE", `/customers/${old.id}`, { cookie: a });
    await api("a", "DELETE", `/customers/${recent.id}`, { cookie: a });
    await env.DB.prepare("UPDATE customers SET deleted_at = deleted_at - 31 * 86400000 WHERE id = ?").bind(old.id).run();

    const r = await nightlyCleanup(drizzle(env.DB, { schema }));
    expect(r.hardDeleted).toBe(1);
    const left = await env.DB.prepare("SELECT id FROM customers").all<{ id: string }>();
    expect(left.results.map((x) => x.id)).toEqual([recent.id]);
    const m = await env.DB.prepare("SELECT COUNT(*) AS n FROM measurements WHERE customer_id = ?").bind(old.id).first<{ n: number }>();
    expect(m!.n).toBe(0);
  });
});
