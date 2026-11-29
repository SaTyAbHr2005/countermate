import { MongoClient, type Db } from 'mongodb';

export const COLLECTIONS = {
  shops: 'shops',
  snapshots: 'snapshots',
  promotions: 'promotions',
} as const;

/**
 * One client per function instance, reused across requests. Serverless
 * functions that open a connection per request quickly exhaust Atlas's
 * connection limit.
 */
let clientPromise: Promise<MongoClient> | undefined;
let indexesReady: Promise<void> | undefined;

export class ConfigError extends Error {}

export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new ConfigError('MONGODB_URI is not set');
  clientPromise ??= new MongoClient(uri, {
    appName: 'countermate',
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 5_000,
  })
    .connect()
    .catch((err: unknown) => {
      clientPromise = undefined; // let the next request retry
      throw err;
    });
  const db = (await clientPromise).db(process.env.MONGODB_DB || 'countermate');
  indexesReady ??= ensureIndexes(db).catch((err: unknown) => {
    indexesReady = undefined;
    throw err;
  });
  await indexesReady;
  return db;
}

/** Indexes double as constraints: one snapshot per shop per day. */
export async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection(COLLECTIONS.snapshots).createIndex({ shopId: 1, date: -1 }, { unique: true }),
    db.collection(COLLECTIONS.promotions).createIndex({ shopId: 1, sentAt: -1 }),
  ]);
}
