import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import * as schema from './schema';
import { currentProductId } from './product';

export const sql = postgres(process.env.DATABASE_URL!);
export const db = drizzle(sql, { schema });

let productDatabaseReady: Promise<void> | undefined;

/**
 * Bind this physical database to one product. An unmarked database that already
 * has identity or client rows is refused so an old shared database cannot be
 * silently adopted by the wrong product process.
 */
export function ensureProductDatabase(): Promise<void> {
  if (productDatabaseReady) return productDatabaseReady;
  productDatabaseReady = (async () => {
    const productId = currentProductId();
    const [marker] = await db.select().from(schema.authInstance).where(eq(schema.authInstance.id, 'instance'));
    if (marker) {
      if (marker.productId !== productId) {
        throw new Error(`Database belongs to product ${marker.productId}, not ${productId}`);
      }
      return;
    }

    const [counts] = await sql<{ users: string; clients: string }[]>`
      select
        (select count(*) from "user")::text as users,
        (select count(*) from "oauth_client")::text as clients
    `;
    if (Number(counts?.users ?? 0) > 0 || Number(counts?.clients ?? 0) > 0) {
      throw new Error('Database has existing identity data but no product marker. Run the product adoption preview before assigning PRODUCT_ID.');
    }

    await db.insert(schema.authInstance).values({ id: 'instance', productId }).onConflictDoNothing();
    const [written] = await db.select().from(schema.authInstance).where(eq(schema.authInstance.id, 'instance'));
    if (!written || written.productId !== productId) {
      throw new Error(`Database belongs to product ${written?.productId ?? 'an unknown product'}, not ${productId}`);
    }
  })().catch((error) => {
    productDatabaseReady = undefined;
    throw error;
  });
  return productDatabaseReady;
}
