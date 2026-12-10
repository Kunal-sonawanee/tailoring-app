// Deleted photos and logos are not destroyed at once: they move to `trash/` in the same private bucket and stay
// there for TRASH_DAYS (the nightly job in backup.ts empties older ones). A wrong delete can be undone by Kantex.
export const TRASH_PREFIX = "trash/";
export const TRASH_DAYS = 30;

/** Moves one object to the trash. `about` is kept with it (e.g. the photo's order and cloth) to help put it back. */
export async function trashObject(bucket: R2Bucket, key: string, about: Record<string, string | null> = {}): Promise<void> {
  const obj = await bucket.get(key);
  if (obj) {
    const meta = Object.fromEntries(Object.entries(about).filter((e): e is [string, string] => e[1] !== null));
    await bucket.put(TRASH_PREFIX + key, await obj.arrayBuffer(), {
      httpMetadata: obj.httpMetadata,
      customMetadata: { ...meta, deletedAt: new Date().toISOString() },
    });
  }
  await bucket.delete(key);
}
