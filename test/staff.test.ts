import { describe, expect, it } from "vitest";
import { api, item, newCustomer, newOrder, newShop } from "./helpers";
import type { OrderDetail, OrderListItem, Staff } from "../shared/schemas";

async function addStaff(cookie: string, name: string) {
  const res = await api("POST", "/staff", { cookie, body: { name } });
  expect(res.status).toBe(201);
  return (await res.json()) as Staff;
}

describe("staff", () => {
  it("adds, lists by name, renames and removes (kept, inactive)", async () => {
    const { cookie } = await newShop();
    const s = await addStaff(cookie, "  Suresh ");
    await addStaff(cookie, "Anita");
    expect(s).toMatchObject({ name: "Suresh", active: true });
    expect(((await (await api("GET", "/staff", { cookie })).json()) as Staff[]).map((x) => x.name)).toEqual(["Anita", "Suresh"]);

    const renamed = await api("PATCH", `/staff/${s.id}`, { cookie, body: { name: "Suresh K" } });
    expect(await renamed.json()).toMatchObject({ name: "Suresh K", active: true });
    const gone = await api("PATCH", `/staff/${s.id}`, { cookie, body: { active: false } });
    expect(await gone.json()).toMatchObject({ active: false });
  });

  it("needs a name", async () => {
    const { cookie } = await newShop();
    expect((await api("POST", "/staff", { cookie, body: { name: " " } })).status).toBe(400);
    expect((await api("POST", "/staff", { cookie, body: {} })).status).toBe(400);
  });

  it("tags each garment with who stitches it; lists show the name and filter by person", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const ramesh = await addStaff(cookie, "Ramesh");
    const anita = await addStaff(cookie, "Anita");

    const res = await api("POST", "/orders", {
      cookie,
      body: {
        customerId: id,
        dueDate: "2026-12-20",
        items: [item({ staffId: ramesh.id }), item({ garment: "kurti", staffId: anita.id }), item({ garment: "salwar" })],
      },
    });
    expect(res.status).toBe(201);
    const o = (await res.json()) as OrderDetail;
    expect(o.items.map((i) => [i.staffId, i.staffName])).toEqual([
      [ramesh.id, "Ramesh"],
      [anita.id, "Anita"],
      [null, null],
    ]);
    const other = await newOrder(cookie, id);

    const list = async (q = "") => (await (await api("GET", `/orders${q}`, { cookie })).json()) as OrderListItem[];
    expect((await list()).find((x) => x.id === o.id)!.items.map((i) => i.staffName)).toEqual(["Ramesh", "Anita", null]);
    expect((await list(`?staff=${anita.id}`)).map((x) => x.id)).toEqual([o.id]);
    expect((await list(`?staff=${anita.id}&status=ready`)).map((x) => x.id)).toEqual([]);
    expect((await list("?staff=nobody")).map((x) => x.id)).toEqual([]);
    expect((await list()).map((x) => x.id)).toContain(other.id);

    // A renamed or removed person still shows on old orders.
    await api("PATCH", `/staff/${ramesh.id}`, { cookie, body: { name: "Ramesh K", active: false } });
    const again = (await (await api("GET", `/orders/${o.id}`, { cookie })).json()) as OrderDetail;
    expect(again.items[0].staffName).toBe("Ramesh K");

    // Re-tag on edit.
    const patched = await api("PATCH", `/orders/${o.id}`, {
      cookie,
      body: { items: o.items.map((i) => ({ ...i, staffId: anita.id, staffName: undefined })) },
    });
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as OrderDetail).items.map((i) => i.staffName)).toEqual(["Anita", "Anita", "Anita"]);
  });

  it("rejects a staff id that doesn't exist", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const res = await api("POST", "/orders", { cookie, body: { customerId: id, items: [item({ staffId: "nope" })], dueDate: "2026-12-20" } });
    expect(res.status).toBe(404);
  });
});
