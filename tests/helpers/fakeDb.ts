import { ObjectId, type Db } from 'mongodb';

/**
 * In-memory stand-in for the handful of MongoDB calls the store makes
 * (findOne, find/sort/limit, insertOne, updateOne with $set/$setOnInsert and
 * upsert, createIndex), so tests run without a database server.
 */
type Doc = Record<string, unknown>;

const same = (a: unknown, b: unknown) =>
  a instanceof ObjectId || b instanceof ObjectId ? String(a) === String(b) : a === b;

function matches(doc: Doc, filter: Doc): boolean {
  return Object.entries(filter).every(([key, cond]) => {
    const value = doc[key];
    if (
      cond &&
      typeof cond === 'object' &&
      !(cond instanceof ObjectId) &&
      !(cond instanceof Date)
    ) {
      const ops = cond as Record<string, unknown>;
      if ('$gte' in ops && !((value as number) >= (ops.$gte as number))) return false;
      if ('$lte' in ops && !((value as number) <= (ops.$lte as number))) return false;
      return true;
    }
    return same(value, cond);
  });
}

export function fakeDb(): Db & { docs: Record<string, Doc[]> } {
  const docs: Record<string, Doc[]> = {};
  const collection = (name: string) => {
    const rows = (docs[name] ??= []);
    return {
      async findOne(filter: Doc) {
        return rows.find((d) => matches(d, filter)) ?? null;
      },
      async insertOne(doc: Doc) {
        const _id = new ObjectId();
        rows.push({ ...doc, _id });
        return { insertedId: _id };
      },
      async updateOne(
        filter: Doc,
        update: { $set?: Doc; $setOnInsert?: Doc },
        options?: { upsert?: boolean },
      ) {
        const existing = rows.find((d) => matches(d, filter));
        if (existing) {
          Object.assign(existing, update.$set);
          return { matchedCount: 1 };
        }
        if (!options?.upsert) return { matchedCount: 0 };
        const equalities = Object.fromEntries(
          Object.entries(filter).filter(([, v]) => typeof v !== 'object' || v instanceof ObjectId),
        );
        rows.push({ _id: new ObjectId(), ...equalities, ...update.$setOnInsert, ...update.$set });
        return { matchedCount: 0, upsertedCount: 1 };
      },
      find(filter: Doc) {
        let result = rows.filter((d) => matches(d, filter));
        const cursor = {
          sort(spec: Record<string, 1 | -1>) {
            const [key, dir] = Object.entries(spec)[0]!;
            result = [...result].sort((a, b) =>
              (a[key] as never) > (b[key] as never) ? dir : -dir,
            );
            return cursor;
          },
          limit(n: number) {
            result = result.slice(0, n);
            return cursor;
          },
          async toArray() {
            return result.map((d) => ({ ...d }));
          },
        };
        return cursor;
      },
      async deleteOne(filter: Doc) {
        const i = rows.findIndex((d) => matches(d, filter));
        if (i >= 0) rows.splice(i, 1);
        return { deletedCount: i >= 0 ? 1 : 0 };
      },
      async deleteMany(filter: Doc) {
        const keep = rows.filter((d) => !matches(d, filter));
        const deletedCount = rows.length - keep.length;
        rows.splice(0, rows.length, ...keep);
        return { deletedCount };
      },
      async countDocuments(filter: Doc) {
        return rows.filter((d) => matches(d, filter)).length;
      },
      async createIndex() {
        return 'ok';
      },
    };
  };
  return { collection, docs } as unknown as Db & { docs: Record<string, Doc[]> };
}
