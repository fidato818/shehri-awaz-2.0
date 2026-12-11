import { openDB, type IDBPDatabase } from 'idb';
import type { Complaint } from '../../data/types';

export const DB_NAME = 'shehri-awaz-idb';
export const DB_VERSION = 2;
const LEGACY_STORAGE_KEY = 'shehri-awaz-db-v1';
const MIGRATION_FLAG_KEY = 'shehri-awaz-idb-migrated-v1';

export interface SyncQueueItem {
  id: string;
  complaintId: string;
  action: 'create' | 'verify' | 'support' | 'status_update';
  payload: Record<string, unknown>;
  createdAtMs: number;
  attempts: number;
}

export async function getOfflineDb(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('complaints')) {
        const store = db.createObjectStore('complaints', { keyPath: 'id' });
        store.createIndex('by_sync', 'syncStatus');
        store.createIndex('by_updated', 'updatedAtMs');
      }
      if (!db.objectStoreNames.contains('sync_queue')) {
        db.createObjectStore('sync_queue', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('audit_logs')) {
        db.createObjectStore('audit_logs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('pending_approvals')) {
        db.createObjectStore('pending_approvals', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    },
  });
}

/** One-time migration from v1.0 localStorage ("shehri-awaz-db-v1") to IndexedDB. */
export async function migrateLegacyLocalStorageToIDB(): Promise<{
  migratedCount: number;
  alreadyDone: boolean;
}> {
  if (typeof window === 'undefined') {
    return { migratedCount: 0, alreadyDone: true };
  }
  if (localStorage.getItem(MIGRATION_FLAG_KEY) === 'true') {
    return { migratedCount: 0, alreadyDone: true };
  }

  const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) {
    localStorage.setItem(MIGRATION_FLAG_KEY, 'true');
    return { migratedCount: 0, alreadyDone: false };
  }

  try {
    const parsed = JSON.parse(raw) as { complaints?: Complaint[]; readAlerts?: boolean };
    const complaints = Array.isArray(parsed?.complaints) ? parsed.complaints : [];
    const db = await getOfflineDb();
    const tx = db.transaction(['complaints', 'meta'], 'readwrite');
    const now = Date.now();

    for (const c of complaints) {
      const existing = await tx.objectStore('complaints').get(c.id);
      if (!existing) {
        await tx.objectStore('complaints').put({
          ...c,
          syncStatus: c.mine ? 'pending_create' : 'synced',
          updatedAtMs: c.updatedAtMs ?? now,
        });
      }
    }

    await tx.objectStore('meta').put({
      key: 'legacy_read_alerts',
      value: Boolean(parsed?.readAlerts),
      migratedAtMs: now,
    });

    await tx.done;
    localStorage.setItem(MIGRATION_FLAG_KEY, 'true');
    return { migratedCount: complaints.length, alreadyDone: false };
  } catch {
    return { migratedCount: 0, alreadyDone: false };
  }
}
