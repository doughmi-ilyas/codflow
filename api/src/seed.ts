import bcrypt from "bcryptjs";
import { BCRYPT_ROUNDS } from "./common/crypto";
import { loadConfig } from "./config";
import { Db, PgDb } from "./db/db";
import { migrate } from "./db/migrate";
import { provisionTenant } from "./tenants";

const SHOPS = [
  { slug: "atlas-shop", name: "Atlas Shop" },
  { slug: "souk-express", name: "Souk Express" },
];

/**
 * Demo data: two shops, one team each (owner, manager, agent, courier), all with the password "demo-password".
 * Safe to run again: missing shops and missing team users are created, existing ones are left alone. For demos only, never for real data.
 */
export async function seedDemo(db: Db): Promise<string[]> {
  const created: string[] = [];
  const hash = await bcrypt.hash("demo-password", BCRYPT_ROUNDS);
  for (const shop of SHOPS) {
    const found = await db.tx((tx) => tx.query<{ id: string }>("SELECT id FROM tenants WHERE slug = $1", [shop.slug]));
    let tenantId = found[0]?.id;
    let changed = false;
    if (!tenantId) {
      ({ tenantId } = await provisionTenant(db, {
        slug: shop.slug,
        name: shop.name,
        owner: { email: `owner@${shop.slug}.test`, password: "demo-password", fullName: `${shop.name} owner` },
      }));
      changed = true;
    }
    // Also completes a shop whose first run stopped after the tenant and owner were saved.
    await db.tx(async (tx) => {
      for (const [role, name] of [["manager", "Manager"], ["agent", "Agent"], ["courier", "Courier"]] as const) {
        const added = await tx.query<{ id: string }>(
          "INSERT INTO users (tenant_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (tenant_id, email) DO NOTHING RETURNING id",
          [tenantId, `${role}@${shop.slug}.test`, hash, `${shop.name} ${name}`, role],
        );
        if (added.length) changed = true;
      }
    });
    if (changed) created.push(shop.slug);
  }
  return created;
}

async function main() {
  const db = new PgDb(loadConfig().DATABASE_URL);
  await migrate(db);
  const created = await seedDemo(db);
  console.log(created.length ? `Seeded: ${created.join(", ")} (owner|manager|agent|courier@<shop>.test / demo-password)` : "Demo shops already exist");
  await db.close();
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
