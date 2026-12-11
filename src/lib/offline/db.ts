import type { AuditLogEntry, Complaint, PendingApprovalEntry } from '../../data/types';
import { getOfflineDb, type SyncQueueItem } from './migrate-localstorage';

export async function loadComplaintsFromIDB(): Promise<Complaint[]> {
  try {
    const db = await getOfflineDb();
    const items = (await db.getAll('complaints')) as Complaint[];
    return items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch {
    return [];
  }
}

/** Last-write-wins merge into IndexedDB by updatedAtMs. */
export async function saveComplaintToIDB(complaint: Complaint): Promise<void> {
  try {
    const db = await getOfflineDb();
    const existing = (await db.get('complaints', complaint.id)) as Complaint | undefined;
    const incomingTs = complaint.updatedAtMs ?? Date.now();
    if (!existing || incomingTs >= (existing.updatedAtMs ?? 0)) {
      await db.put('complaints', { ...complaint, updatedAtMs: incomingTs });
    }
  } catch {
    // Graceful degradation if IndexedDB is restricted
  }
}

export async function saveAllComplaintsToIDB(list: Complaint[]): Promise<void> {
  try {
    const db = await getOfflineDb();
    const tx = db.transaction('complaints', 'readwrite');
    for (const item of list) {
      const existing = (await tx.store.get(item.id)) as Complaint | undefined;
      const incomingTs = item.updatedAtMs ?? 0;
      if (!existing || incomingTs >= (existing.updatedAtMs ?? 0)) {
        await tx.store.put(item);
      }
    }
    await tx.done;
  } catch {
    // Ignore storage quota errors
  }
}

export async function enqueueSyncItem(item: SyncQueueItem): Promise<void> {
  try {
    const db = await getOfflineDb();
    await db.put('sync_queue', item);
  } catch {
    // Ignore
  }
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  try {
    const db = await getOfflineDb();
    return (await db.getAll('sync_queue')) as SyncQueueItem[];
  } catch {
    return [];
  }
}

export async function removeSyncItem(id: string): Promise<void> {
  try {
    const db = await getOfflineDb();
    await db.delete('sync_queue', id);
  } catch {
    // Ignore
  }
}

export async function saveAuditLogsToIDB(logs: AuditLogEntry[]): Promise<void> {
  try {
    const db = await getOfflineDb();
    const tx = db.transaction('audit_logs', 'readwrite');
    for (const l of logs.slice(0, 200)) {
      await tx.store.put(l);
    }
    await tx.done;
  } catch {
    // Ignore
  }
}

export async function loadAuditLogsFromIDB(): Promise<AuditLogEntry[]> {
  try {
    const db = await getOfflineDb();
    const items = (await db.getAll('audit_logs')) as AuditLogEntry[];
    return items.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch {
    return [];
  }
}

export async function saveApprovalsToIDB(approvals: PendingApprovalEntry[]): Promise<void> {
  try {
    const db = await getOfflineDb();
    const tx = db.transaction('pending_approvals', 'readwrite');
    for (const a of approvals) {
      await tx.store.put(a);
    }
    await tx.done;
  } catch {
    // Ignore
  }
}

export async function loadApprovalsFromIDB(): Promise<PendingApprovalEntry[]> {
  try {
    const db = await getOfflineDb();
    const items = (await db.getAll('pending_approvals')) as PendingApprovalEntry[];
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}
