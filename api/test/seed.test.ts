import { Db } from "../src/db/db";
import { seedDemo } from "../src/seed";
import { freshDb } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

describe("demo seed", () => {
  it("creates the two demo shops with four users each, and can run twice", async () => {
    expect(await seedDemo(db)).toEqual(["atlas-shop", "souk-express"]);
    expect(await seedDemo(db)).toEqual([]);
    const rows = await db.tx((tx) => tx.query<{ slug: string; n: string }>("SELECT t.slug, count(u.id) AS n FROM tenants t JOIN users u ON u.tenant_id = t.id GROUP BY t.slug ORDER BY t.slug"));
    expect(rows.map((r) => [r.slug, Number(r.n)])).toEqual([["atlas-shop", 4], ["souk-express", 4]]);
  });

  it("completes a shop whose team users are missing (interrupted first run)", async () => {
    await db.tx((tx) => tx.query("DELETE FROM users WHERE email = 'agent@atlas-shop.test'"));
    expect(await seedDemo(db)).toEqual(["atlas-shop"]);
    const rows = await db.tx((tx) => tx.query("SELECT 1 FROM users WHERE email = 'agent@atlas-shop.test'"));
    expect(rows).toHaveLength(1);
  });
});
