import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  updateDoc,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';
import type { AuditLogEntry, Complaint, PendingApprovalEntry, UserRole } from '../../data/types';
import { fuzzGpsLocation } from '../../geo';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;

try {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  auth = getAuth(app);
} catch (err) {
  console.error('Firebase initialization warning:', err);
}

export { app, db, auth, onAuthStateChanged };
export type { User };

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  if (!auth) return null;
  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(auth, provider);
  if (res.user && db) {
    try {
      const userRef = doc(db, 'users', res.user.uid);
      const snap = await getDocFromServer(userRef).catch(() => null);
      if (!snap || !snap.exists()) {
        await setDoc(userRef, {
          uid: res.user.uid,
          displayName: res.user.displayName || 'Karachi Citizen',
          role: 'citizen' as UserRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Rule may deny if unverified or offline; non-blocking for local demo
    }
  }
  return res.user;
}

export async function signOutFirebase(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export async function syncComplaintToFirestore(c: Complaint): Promise<boolean> {
  if (!db || !auth?.currentUser) return false;
  const uid = auth.currentUser.uid;
  const fuzzed = fuzzGpsLocation({ lat: c.lat, lng: c.lng }, 100);
  const path = `issues/${c.id}`;
  try {
    await setDoc(
      doc(db, 'issues', c.id),
      {
        id: c.id,
        catIdx: c.catIdx,
        title: c.title.slice(0, 200),
        titleUr: c.titleUr.slice(0, 200),
        area: c.area.slice(0, 160),
        areaUr: c.areaUr.slice(0, 160),
        status: c.status,
        sev: c.sev,
        severityCode: c.severityCode ?? 'P2',
        dept: c.dept.slice(0, 120),
        deptUr: c.deptUr.slice(0, 120),
        assignee: (c.assignee || 'Unassigned').slice(0, 120),
        supporters: c.supporters,
        anon: c.anon,
        desc: (c.desc || '').slice(0, 1000),
        lat: c.lat,
        lng: c.lng,
        fuzzedLat: c.fuzzedLat ?? fuzzed.lat,
        fuzzedLng: c.fuzzedLng ?? fuzzed.lng,
        reporterUid: uid,
        ...(c.verdict ? { verdict: c.verdict } : {}),
        ...(typeof c.aiConfidence === 'number' ? { aiConfidence: c.aiConfidence } : {}),
        ...(c.aiReasoning ? { aiReasoning: c.aiReasoning.slice(0, 600) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      return false;
    }
  }
}

export async function syncAuditLogToFirestore(log: AuditLogEntry): Promise<void> {
  if (!db || !auth?.currentUser) return;
  const path = `audit_logs/${log.id}`;
  try {
    await setDoc(doc(db, 'audit_logs', log.id), {
      id: log.id,
      agentName: log.agentName.slice(0, 80),
      action: log.action.slice(0, 120),
      inputSummary: log.inputSummary.slice(0, 500),
      outputSummary: log.outputSummary.slice(0, 500),
      userId: auth.currentUser.uid,
      issueId: log.issueId.slice(0, 128),
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, path);
    } catch {
      // Keep local audit log intact when offline/unverified
    }
  }
}

export async function syncApprovalToFirestore(approval: PendingApprovalEntry): Promise<void> {
  if (!db || !auth?.currentUser) return;
  const path = `pending_approvals/${approval.id}`;
  try {
    await setDoc(doc(db, 'pending_approvals', approval.id), {
      id: approval.id,
      issueId: approval.issueId.slice(0, 128),
      action: approval.action.slice(0, 120),
      reason: approval.reason.slice(0, 400),
      severityCode: approval.severityCode,
      confidence: approval.confidence,
      estimatedCostPkr: approval.estimatedCostPkr,
      status: approval.status,
      requestedBy: auth.currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, path);
    } catch {
      // Non-fatal fallback
    }
  }
}

export async function updateApprovalInFirestore(approvalId: string, status: 'approved' | 'rejected', reviewerUid: string): Promise<void> {
  if (!db || !auth?.currentUser) return;
  const path = `pending_approvals/${approvalId}`;
  try {
    await updateDoc(doc(db, 'pending_approvals', approvalId), {
      status,
      reviewedBy: reviewerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } catch {
      // Non-fatal fallback
    }
  }
}
