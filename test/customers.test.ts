import { describe, expect, it } from "vitest";
import { api, newCustomer, newOrder, newPhone, newShop } from "./helpers";
import type { CustomerDetail, CustomerListItem } from "../shared/schemas";

describe("customers", () => {
  it("creates, reads and edits a customer", async () => {
    const { cookie } = await newShop();
    const phone = newPhone();
    const res = await api("POST", "/customers", { cookie, body: { name: " Meena ", phone: `+91${phone}`, notes: "VIP" } });
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as CustomerListItem;

    const patch = await api("PATCH", `/customers/${id}`, { cookie, body: { name: "Meena Patil", notes: "" } });
    expect(patch.status).toBe(200);

    const detail = (await (await api("GET", `/customers/${id}`, { cookie })).json()) as CustomerDetail;
    expect(detail).toMatchObject({ name: "Meena Patil", phone, notes: null, measurements: {}, orders: [] });
  });

  it("phone is optional; if given it must be valid and unique within the shop (not across shops)", async () => {
    const a = await newShop();
    const b = await newShop();
    const { phone } = await newCustomer(a.cookie);
    expect((await api("POST", "/customers", { cookie: a.cookie, body: { phone } })).status).toBe(400); // name still needed
    expect((await api("POST", "/customers", { cookie: a.cookie, body: { name: "X", phone: "123" } })).status).toBe(400);
    expect((await api("POST", "/customers", { cookie: a.cookie, body: { name: "X", phone } })).status).toBe(409);
    expect((await api("POST", "/customers", { cookie: b.cookie, body: { name: "X", phone } })).status).toBe(201);

    const other = await newCustomer(a.cookie, "Other");
    const clash = await api("PATCH", `/customers/${other.id}`, { cookie: a.cookie, body: { phone } });
    expect(clash.status).toBe(409);
  });

  it("many customers can have no phone, and a phone can be removed", async () => {
    const { cookie } = await newShop();
    for (const body of [{ name: "A" }, { name: "B", phone: "" }, { name: "C", phone: null }, { name: "D", phone: "  " }]) {
      const res = await api("POST", "/customers", { cookie, body });
      expect(res.status).toBe(201);
      expect(((await res.json()) as CustomerListItem).phone).toBe("");
    }
    const { id } = await newCustomer(cookie, "E");
    const res = await api("PATCH", `/customers/${id}`, { cookie, body: { phone: "" } });
    expect(res.status).toBe(200);
    expect(((await res.json()) as CustomerListItem).phone).toBe("");
  });

  it("searches by name (any case, any part) or phone digits, A–Z", async () => {
    const { cookie } = await newShop();
    await newCustomer(cookie, "Sunita Jadhav");
    const { phone } = await newCustomer(cookie, "anita more");
    await newCustomer(cookie, "Rekha 100%");

    const byName = (await (await api("GET", "/customers?q=NITA", { cookie })).json()) as CustomerListItem[];
    expect(byName.map((c) => c.name)).toEqual(["anita more", "Sunita Jadhav"]);

    const byPhone = (await (await api("GET", `/customers?q=${phone.slice(-5)}`, { cookie })).json()) as CustomerListItem[];
    expect(byPhone.map((c) => c.name)).toEqual(["anita more"]);

    // % is literal, not a wildcard.
    const pct = (await (await api("GET", "/customers?q=%25", { cookie })).json()) as CustomerListItem[];
    expect(pct.map((c) => c.name)).toEqual(["Rekha 100%"]);
  });

  it("replaces master measurements and stamps the date", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const put = await api("PUT", `/customers/${id}/measurements`, {
      cookie,
      body: { measurements: { length: 14.5, chest: 34.25, ankle: 6 } },
    });
    expect(put.status).toBe(200);
    await api("PUT", `/customers/${id}/measurements`, { cookie, body: { measurements: { length: 15 } } });
    const d = (await (await api("GET", `/customers/${id}`, { cookie })).json()) as CustomerDetail;
    expect(d.measurements).toEqual({ length: 15 });
    expect(d.measurementsUpdatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("rejects unknown fields and values off the 0.25 step", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    for (const measurements of [{ elbow: 10 }, { length: 14.3 }, { length: -1 }]) {
      expect((await api("PUT", `/customers/${id}/measurements`, { cookie, body: { measurements } })).status).toBe(400);
    }
  });

  it("lists the customer's orders newest first", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    await newOrder(cookie, id);
    await newOrder(cookie, id, { garment: "kurti" });
    const d = (await (await api("GET", `/customers/${id}`, { cookie })).json()) as CustomerDetail;
    expect(d.orders.map((o) => [o.orderNo, o.items[0].garment])).toEqual([
      [1002, "kurti"],
      [1001, "blouse"],
    ]);
  });
});
