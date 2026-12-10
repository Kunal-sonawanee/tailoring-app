// The routes the PC backup script uses: only with the admin secret, and only backups/photos/trash.
import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { app } from "../worker/index";
import { api, newCustomer, newOrder, newShop } from "./helpers";

const auth = { authorization: `Bearer ${env.ADMIN_SECRET}` };
const get = (path: string, headers: Record<string, string> = auth) => app.request(`http://localhost/api/admin${path}`, { headers }, env);
const post = (path: string) => app.request(`http://localhost/api/admin${path}`, { method: "POST", headers: auth }, env);

describe("admin backup routes", () => {
  it("are hidden without the secret", async () => {
    for (const p of ["/backup-status", "/objects?prefix=backups/", "/object?key=backups/x"]) {
      expect((await get(p, {})).status).toBe(404);
      expect((await get(p, { authorization: "Bearer wrong-wrong-wrong-wrong-wrong" })).status).toBe(404);
    }
    expect((await api("POST", "/admin/backup-now?shop=x")).status).toBe(404);
  });

  it("status, fresh backup, list and download", async () => {
    const { cookie } = await newShop("Backup Test Shop");
    const { id: cid } = await newCustomer(cookie);
    const order = await newOrder(cookie, cid);
    const shopId = (await env.DB.prepare("SELECT shop_id FROM orders WHERE id = ?").bind(order.id).first<{ shop_id: string }>())!.shop_id;

    let status = (await (await get("/backup-status")).json()) as { shops: { id: string; late: boolean; lastBackupAt: string | null }[] };
    expect(status.shops.find((s) => s.id === shopId)).toMatchObject({ late: true, lastBackupAt: null });

    const made = (await (await post(`/backup-now?shop=${shopId}`)).json()) as { key: string };
    expect(made.key.startsWith(`backups/${shopId}/`)).toBe(true);
    expect(made.key.endsWith(".json.gz")).toBe(true);
    expect((await post("/backup-now?shop=nope")).status).toBe(404);
    status = (await (await get("/backup-status")).json()) as typeof status;
    expect(status.shops.find((s) => s.id === shopId)?.late).toBe(false);

    const list = (await (await get(`/objects?prefix=backups/${shopId}/`)).json()) as { objects: { key: string; size: number }[] };
    expect(list.objects.map((o) => o.key)).toEqual([made.key]);
    const file = await get(`/object?key=${encodeURIComponent(made.key)}`);
    expect(file.status).toBe(200);
    expect((await file.arrayBuffer()).byteLength).toBe(list.objects[0].size);
  });

  it("can't read outside backups, photos and trash", async () => {
    for (const p of ["", "sessions/", "../", "backups/../x"]) {
      expect((await get(`/objects?prefix=${encodeURIComponent(p)}`)).status).toBe(400);
      expect((await get(`/object?key=${encodeURIComponent(p + "x")}`)).status).toBe(400);
    }
  });

  it("the app tells the shop when it was last backed up", async () => {
    const { cookie } = await newShop();
    const me = (await (await api("GET", "/me", { cookie })).json()) as { shop: { id: string; lastBackupAt: string | null } };
    expect(me.shop.lastBackupAt).toBeNull();
    await post(`/backup-now?shop=${me.shop.id}`);
    const after = (await (await api("GET", "/me", { cookie })).json()) as typeof me;
    expect(after.shop.lastBackupAt).not.toBeNull();
  });
});
