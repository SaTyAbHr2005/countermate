import { ObjectId, type Db } from 'mongodb';
import type { Item, Shop } from '../shared/core/schema.js';
import { COLLECTIONS } from './db.js';

/**
 * Data access for one shop at a time. Every query filters on shopId, so one
 * shop can never read or change another shop's records.
 */

export interface Snapshot {
  date: string;
  items: Item[];
}

export interface PromotionRecord {
  id: string;
  offerId: string;
  kind: 'clearance' | 'bundle';
  itemName: string;
  unitPrice: number;
  unitsOffered: number;
  soldUnits: number;
  sentAt: string;
}

export type NewPromotion = Omit<PromotionRecord, 'id' | 'soldUnits' | 'sentAt'>;

interface ShopDoc {
  _id: string;
  profile: Shop;
  createdAt: Date;
  updatedAt: Date;
}

export const defaultProfile = (name?: string): Shop => ({
  name: name?.trim() ? `${name.trim().slice(0, 50)}'s shop` : 'My shop',
  locality: '',
  language: 'en',
  defaultLeadDays: 2,
});

export async function getShop(db: Db, shopId: string): Promise<Shop | null> {
  const doc = await db.collection<ShopDoc>(COLLECTIONS.shops).findOne({ _id: shopId });
  return doc?.profile ?? null;
}

/** Creates the shop on first sign-in; later sign-ins leave the profile alone. */
export async function ensureShop(db: Db, shopId: string, fallback: Shop): Promise<Shop> {
  const now = new Date();
  await db
    .collection<ShopDoc>(COLLECTIONS.shops)
    .updateOne(
      { _id: shopId },
      { $setOnInsert: { profile: fallback, createdAt: now, updatedAt: now } },
      { upsert: true },
    );
  return (await getShop(db, shopId)) ?? fallback;
}

export async function saveShop(db: Db, shopId: string, profile: Shop): Promise<void> {
  await db
    .collection<ShopDoc>(COLLECTIONS.shops)
    .updateOne(
      { _id: shopId },
      { $set: { profile, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true },
    );
}

/** One snapshot per shop per day; saving again the same day replaces it. */
/** Erases a shop's profile, history and offers. Only ever matches this shop's id. */
export async function deleteShopData(db: Db, shopId: string): Promise<void> {
  await Promise.all([
    db.collection<ShopDoc>(COLLECTIONS.shops).deleteOne({ _id: shopId }),
    db.collection(COLLECTIONS.snapshots).deleteMany({ shopId }),
    db.collection(COLLECTIONS.promotions).deleteMany({ shopId }),
  ]);
}

export async function saveSnapshot(db: Db, shopId: string, snapshot: Snapshot): Promise<void> {
  await db
    .collection(COLLECTIONS.snapshots)
    .updateOne(
      { shopId, date: snapshot.date },
      { $set: { items: snapshot.items, savedAt: new Date() } },
      { upsert: true },
    );
}

/**
 * Snapshots from `since` on, oldest first. `slim` reads only the fields the
 * sales summary needs, so a year of history stays a small read.
 */
export async function listSnapshots(
  db: Db,
  shopId: string,
  since: string,
  { limit = 100, slim = false }: { limit?: number; slim?: boolean } = {},
): Promise<Snapshot[]> {
  const docs = await db
    .collection(COLLECTIONS.snapshots)
    .find(
      { shopId, date: { $gte: since } },
      slim
        ? { projection: { date: 1, 'items.name': 1, 'items.qty': 1, 'items.sellPrice': 1 } }
        : {},
    )
    .sort({ date: 1 })
    .limit(limit)
    .toArray();
  return docs.map((d) => ({ date: String(d.date), items: d.items as Item[] }));
}

export async function countPromotionsSince(db: Db, shopId: string, since: Date): Promise<number> {
  return db.collection(COLLECTIONS.promotions).countDocuments({ shopId, sentAt: { $gte: since } });
}

export async function addPromotion(db: Db, shopId: string, promo: NewPromotion): Promise<string> {
  const res = await db
    .collection(COLLECTIONS.promotions)
    .insertOne({ ...promo, shopId, soldUnits: 0, sentAt: new Date() });
  return res.insertedId.toString();
}

/**
 * Records how many units a promotion sold. The filter includes shopId, so a
 * shop cannot update another shop's promotion even with a guessed id.
 */
export async function recordSold(
  db: Db,
  shopId: string,
  id: string,
  soldUnits: number,
): Promise<boolean> {
  const res = await db
    .collection(COLLECTIONS.promotions)
    .updateOne(
      { _id: new ObjectId(id), shopId, unitsOffered: { $gte: soldUnits } },
      { $set: { soldUnits } },
    );
  return res.matchedCount === 1;
}

export async function listPromotions(
  db: Db,
  shopId: string,
  since: Date,
): Promise<PromotionRecord[]> {
  const docs = await db
    .collection(COLLECTIONS.promotions)
    .find({ shopId, sentAt: { $gte: since } })
    .sort({ sentAt: -1 })
    .limit(500)
    .toArray();
  return docs.map((d) => ({
    id: d._id.toString(),
    offerId: String(d.offerId),
    kind: d.kind as PromotionRecord['kind'],
    itemName: String(d.itemName),
    unitPrice: Number(d.unitPrice),
    unitsOffered: Number(d.unitsOffered),
    soldUnits: Number(d.soldUnits),
    sentAt: (d.sentAt as Date).toISOString(),
  }));
}
