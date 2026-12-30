/**
 * Products are physical identity boundaries. A process serves exactly one of
 * these products, with its own issuer, database and signing secret.
 */
export const PRODUCT_IDS = [
  'stemina-play',
  'stemina-classes-student',
  'stemina-classes-teacher',
  'stemina-classes-parent',
  'macey-patient',
  'macey-clinic',
  'noop',
  'vertile-flags',
] as const;

export type ProductId = (typeof PRODUCT_IDS)[number];

export function currentProductId(): ProductId {
  const raw = process.env.PRODUCT_ID;
  if (!raw) {
    throw new Error('PRODUCT_ID is required at build and runtime. Set it to one of: ' + PRODUCT_IDS.join(', '));
  }
  if (!(PRODUCT_IDS as readonly string[]).includes(raw)) throw new Error(`Unknown PRODUCT_ID: ${raw}`);
  return raw as ProductId;
}

/** Client ids allowed to exist in one product database. Local test clients are available for HTTP tests only. */
export const PRODUCT_CLIENTS: Record<ProductId, readonly string[]> = {
  'stemina-play': ['stemina-web', 'stemina-mobile', 'local-test', 'local-test-closed'],
  'stemina-classes-student': ['stemina-classes-student', 'local-test', 'local-test-closed'],
  'stemina-classes-teacher': ['stemina-classes-teacher', 'local-test', 'local-test-closed'],
  'stemina-classes-parent': ['stemina-classes-parent', 'local-test', 'local-test-closed'],
  'macey-patient': ['macey-patient', 'macey-api', 'local-test', 'local-test-closed'],
  'macey-clinic': ['macey-clinic', 'local-test', 'local-test-closed'],
  'vertile-flags': ['vertile-flags'],
  noop: ['noop-web', 'local-test', 'local-test-closed'],
};

/** The first registered client owns the hosted account settings policy for this product. */
export function productAccountClientId(): string {
  return PRODUCT_CLIENTS[currentProductId()][0]!;
}

export function productAllowsClient(productId: ProductId, clientId: string): boolean {
  return PRODUCT_CLIENTS[productId].includes(clientId);
}
