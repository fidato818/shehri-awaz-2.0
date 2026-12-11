import seed from './seed.json';
import type {
  AgentConfig,
  AgentName,
  AppNotification,
  AuditLogEntry,
  CitizenPrefs,
  Complaint,
  ManagedUser,
  OfficerLocation,
  PendingApprovalEntry,
  SeverityCode,
  Snapshot,
  UserRole,
} from './types';
import { fuzzGpsLocation } from '../geo';
import {
  enqueueSyncItem,
  getSyncQueue,
  loadApprovalsFromIDB,
  loadAuditLogsFromIDB,
  loadComplaintsFromIDB,
  removeSyncItem,
  saveAllComplaintsToIDB,
  saveApprovalsToIDB,
  saveAuditLogsToIDB,
  saveComplaintToIDB,
} from '../lib/offline/db';
import { migrateLegacyLocalStorageToIDB } from '../lib/offline/migrate-localstorage';
import {
  runDetectionAgent,
  runFollowUpAgent,
  runGovernanceAgent,
  runRoutingAgent,
  runVerificationAgent,
} from '../lib/agents/client';
import {
  syncApprovalToFirestore,
  syncAuditLogToFirestore,
  syncComplaintToFirestore,
  updateApprovalInFirestore,
} from '../lib/firebase/client';

const STORAGE_KEY = 'shehri-awaz-db-v1';
const PREFS_KEY = 'shehri-awaz-citizen-prefs';

export const CATS: [string, string, string][] = [
  ['Garbage', 'کچرا', '#d97706'],
  ['Sewerage', 'سیوریج', '#2563eb'],
  ['Streetlight', 'اسٹریٹ لائٹ', '#8b5cf6'],
  ['Road / pothole', 'سڑک / گڑھا', '#a16207'],
  ['Open manhole', 'کھلا مین ہول', '#e5484d'],
  ['Other', 'دیگر', '#64748b'],
];

const DEPTS: [string, string, 'KMC' | 'KWSB' | 'K-Electric' | 'NHA' | 'Cantonment'][] = [
  ['Solid Waste Management (KMC)', 'سالڈ ویسٹ مینجمنٹ (کے ایم سی)', 'KMC'],
  ['Water & Sewerage Board (KWSB)', 'واٹر اینڈ سیوریج بورڈ', 'KWSB'],
  ['Street Lighting Cell (K-Electric)', 'اسٹریٹ لائٹنگ سیل', 'K-Electric'],
  ['Works & Services (KMC / NHA)', 'ورکس اینڈ سروسز', 'NHA'],
  ['Water & Sewerage Board (KWSB)', 'واٹر اینڈ سیوریج بورڈ', 'KWSB'],
  ['Town Municipal Office (Cantonment)', 'ٹاؤن میونسپل آفس', 'Cantonment'],
];

const URDU_MONTHS = ['جنوری', 'فروری', 'مارچ', 'اپریل', 'مئی', 'جون', 'جولائی', 'اگست', 'ستمبر', 'اکتوبر', 'نومبر', 'دسمبر'];

export function fmtDate(d: Date, ur: boolean, withYear = false): string {
  if (ur) return `${d.getDate()} ${URDU_MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}

type Listener = (s: Snapshot) => void;

const DEFAULT_PREFS: CitizenPrefs = { notif: true, sms: true, anon: false };

const DEFAULT_AGENT_CONFIG: AgentConfig = {
  detectionEnabled: true,
  routingEnabled: true,
  followUpEnabled: true,
  verificationEnabled: true,
  governanceEnabled: true,
  minConfidenceThreshold: 0.7,
  maxAutoApprovePkr: 50000,
  slaHoursP1: 6,
  slaHoursDefault: 72,
};

const INITIAL_OFFICERS: OfficerLocation[] = [
  { id: 'off-1', name: 'Kamran Ali', deptCode: 'KMC', deptName: 'Solid Waste Management', activeCount: 2, lat: 24.9165, lng: 67.088, status: 'En route' },
  { id: 'off-2', name: 'Omar Farooqui', deptCode: 'K-Electric', deptName: 'Street Lighting Cell', activeCount: 1, lat: 24.805, lng: 67.068, status: 'On site' },
  { id: 'off-3', name: 'Tariq Mehmood', deptCode: 'KWSB', deptName: 'Water & Sewerage Board', activeCount: 3, lat: 24.909, lng: 67.079, status: 'En route' },
  { id: 'off-4', name: 'Bilal Raza', deptCode: 'NHA', deptName: 'Works & Services', activeCount: 1, lat: 24.872, lng: 67.058, status: 'Available' },
  { id: 'off-5', name: 'Sadia Iqbal', deptCode: 'Cantonment', deptName: 'Cantonment Board Clifton', activeCount: 1, lat: 24.822, lng: 67.034, status: 'Available' },
];

const INITIAL_USERS: ManagedUser[] = [
  { uid: 'usr-ayesha', displayName: 'Ayesha Khan', email: 'ayesha.khan@karachi.pk', role: 'citizen', department: 'Citizen', zone: 'Gulshan-e-Iqbal' },
  { uid: 'usr-kamran', displayName: 'Kamran Ali', email: 'kamran.ali@kmc.gos.pk', role: 'officer', department: 'KMC Solid Waste', zone: 'Gulshan Block 7' },
  { uid: 'usr-omar', displayName: 'Omar Farooqui', email: 'omar.f@kelectric.pk', role: 'officer', department: 'K-Electric', zone: 'DHA Phase 6' },
  { uid: 'usr-tmo', displayName: 'Zainab Siddiqui', email: 'zainab.tmo@karachi.gos.pk', role: 'supervisor', department: 'KMC Town Municipal', zone: 'East District' },
  { uid: 'usr-admin', displayName: 'Adnan Ahmed', email: 'adnanahmed818@gmail.com', role: 'admin', department: 'Civic OS Command', zone: 'Karachi Metro' },
];

const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'log-seed-1',
    timestamp: new Date(Date.now() - 3600000 * 3).toISOString(),
    agentName: 'VerificationAgent',
    action: 'before_after_vision_check',
    inputSummary: 'KHI-2611-03112 · Solid Waste Management',
    outputSummary: 'Confidence 94% · Site cleared, citizen verification requested',
    userId: 'system',
    issueId: 'KHI-2611-03112',
  },
  {
    id: 'log-seed-2',
    timestamp: new Date(Date.now() - 3600000 * 6).toISOString(),
    agentName: 'RoutingAgent',
    action: 'workload_balanced_dispatch',
    inputSummary: 'KHI-2611-02990 · DHA Phase 6',
    outputSummary: 'Assigned Omar Farooqui (K-Electric · 1 active ticket)',
    userId: 'system',
    issueId: 'KHI-2611-02990',
  },
];

const INITIAL_APPROVALS: PendingApprovalEntry[] = [
  {
    id: 'apr-seed-p1',
    issueId: 'KHI-2611-04731',
    issueTitle: 'Open manhole near school gate',
    area: 'Block 13-D, Gulshan-e-Iqbal',
    action: 'emergency_p1_dispatch',
    reason: 'Severity P1 critical safety hazard · Estimated repair PKR 68,000 exceeds auto-approval limit',
    severityCode: 'P1',
    confidence: 0.92,
    estimatedCostPkr: 68000,
    status: 'pending',
    requestedBy: 'DetectionAgent',
    createdAt: new Date(Date.now() - 1800000).toISOString(),
    updatedAt: new Date(Date.now() - 1800000).toISOString(),
  },
];

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked */
  }
}

function enrichSeed(list: Complaint[]): Complaint[] {
  const byId = new Map((seed as Complaint[]).map((c) => [c.id, c]));
  const stale = (v: string) => !v || v === 'uploaded' || v.startsWith('data:image/svg+xml');
  return list.map((c, idx) => {
    const s = byId.get(c.id);
    const sevCode: SeverityCode = c.severityCode ?? (c.catIdx === 4 ? 'P1' : c.sev === 'Critical' ? 'P1' : c.sev === 'High' ? 'P2' : 'P3');
    const deptMeta = DEPTS[c.catIdx] ?? DEPTS[5];
    const fuzzed = fuzzGpsLocation({ lat: c.lat, lng: c.lng }, 100);
    return {
      ...c,
      beforePhoto: s && stale(c.beforePhoto) ? s.beforePhoto : c.beforePhoto,
      afterPhoto: s && stale(c.afterPhoto) && s.afterPhoto ? s.afterPhoto : c.afterPhoto,
      severityCode: sevCode,
      deptCode: c.deptCode ?? deptMeta[2],
      fuzzedLat: c.fuzzedLat ?? fuzzed.lat,
      fuzzedLng: c.fuzzedLng ?? fuzzed.lng,
      syncStatus: c.syncStatus ?? 'synced',
      updatedAtMs: c.updatedAtMs ?? Date.now() - idx * 60000,
      createdAtMs: c.createdAtMs ?? Date.now() - idx * 3600000,
      aiConfidence: c.aiConfidence ?? 0.89,
    };
  });
}

export class ShehriStore {
  private complaints: Complaint[];
  private prefs: CitizenPrefs;
  private readAlerts: boolean;
  private auditLogs: AuditLogEntry[] = INITIAL_AUDIT_LOGS;
  private pendingApprovals: PendingApprovalEntry[] = INITIAL_APPROVALS;
  private agentConfig: AgentConfig = DEFAULT_AGENT_CONFIG;
  private officers: OfficerLocation[] = INITIAL_OFFICERS;
  private users: ManagedUser[] = INITIAL_USERS;
  private notifications: AppNotification[] = [];
  private pendingSyncCount = 0;
  private isSyncing = false;
  private lastSyncAt: string | null = null;
  private listeners = new Set<Listener>();
  private cached: Snapshot | null = null;

  constructor() {
    const saved = readJson<{ complaints?: Complaint[]; readAlerts?: boolean }>(STORAGE_KEY);
    this.complaints = enrichSeed(saved?.complaints?.length ? saved.complaints : (seed as Complaint[]));
    this.readAlerts = saved?.readAlerts ?? false;
    this.prefs = { ...DEFAULT_PREFS, ...readJson<CitizenPrefs>(PREFS_KEY) };

    if (typeof window !== 'undefined') {
      void this.bootstrapOffline();
      window.addEventListener('online', () => {
        void this.syncPendingQueue();
      });
    }
  }

  private async bootstrapOffline() {
    await migrateLegacyLocalStorageToIDB();
    const idbComplaints = await loadComplaintsFromIDB();
    if (idbComplaints.length > 0) {
      // Last-write-wins merge between seed/localStorage and IndexedDB
      const mergedMap = new Map<string, Complaint>();
      for (const c of this.complaints) mergedMap.set(c.id, c);
      for (const c of idbComplaints) {
        const cur = mergedMap.get(c.id);
        if (!cur || (c.updatedAtMs ?? 0) >= (cur.updatedAtMs ?? 0)) {
          mergedMap.set(c.id, c);
        }
      }
      this.complaints = Array.from(mergedMap.values()).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
    } else {
      await saveAllComplaintsToIDB(this.complaints);
    }

    const [logs, approvals, queue] = await Promise.all([
      loadAuditLogsFromIDB(),
      loadApprovalsFromIDB(),
      getSyncQueue(),
    ]);
    if (logs.length > 0) this.auditLogs = logs;
    if (approvals.length > 0) this.pendingApprovals = approvals;
    this.pendingSyncCount = queue.length;
    this.emit();

    if (navigator.onLine && queue.length > 0) {
      void this.syncPendingQueue();
    }
  }

  snapshot(): Snapshot {
    return (this.cached ??= {
      complaints: this.complaints,
      prefs: this.prefs,
      readAlerts: this.readAlerts,
      auditLogs: this.auditLogs,
      pendingApprovals: this.pendingApprovals,
      agentConfig: this.agentConfig,
      officers: this.officers,
      users: this.users,
      notifications: this.notifications,
      pendingSyncCount: this.pendingSyncCount,
      isSyncing: this.isSyncing,
      lastSyncAt: this.lastSyncAt,
    });
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit() {
    this.cached = null;
    const snap = this.snapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  private persist() {
    const prev = readJson<Record<string, unknown>>(STORAGE_KEY) ?? {};
    writeJson(STORAGE_KEY, { ...prev, complaints: this.complaints, readAlerts: this.readAlerts });
    void saveAllComplaintsToIDB(this.complaints);
    void saveAuditLogsToIDB(this.auditLogs);
    void saveApprovalsToIDB(this.pendingApprovals);
  }

  private appendAudit(agentName: AgentName | 'HumanGovernance', action: string, inputSummary: string, outputSummary: string, issueId: string, userId = 'system') {
    const entry: AuditLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      agentName,
      action,
      inputSummary,
      outputSummary,
      userId,
      issueId,
    };
    this.auditLogs = [entry, ...this.auditLogs].slice(0, 200);
    void syncAuditLogToFirestore(entry);
  }

  private pushNotification(role: UserRole | 'all', issueId: string, title: string, titleUr: string, body: string, bodyUr: string, channel: 'Push' | 'Agent' | 'SMS' = 'Push') {
    const note: AppNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role,
      issueId,
      title,
      titleUr,
      body,
      bodyUr,
      when: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      channel,
      unread: true,
    };
    this.notifications = [note, ...this.notifications].slice(0, 50);
    if (typeof window !== 'undefined' && navigator.onLine) {
      void fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, issueId, title, body }),
      }).catch(() => undefined);
    }
    if (typeof window !== 'undefined' && this.prefs.notif && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, icon: '/pwa-192x192.png' });
      } catch {
        // Ignore if browser blocks background Notification constructor
      }
    }
  }

  private async write(id: string, patch: Partial<Complaint>) {
    const now = Date.now();
    this.complaints = this.complaints.map((c) => (c.id === id ? { ...c, ...patch, updatedAtMs: now } : c));
    const updated = this.complaints.find((c) => c.id === id);
    if (updated) {
      await saveComplaintToIDB(updated);
      void syncComplaintToFirestore(updated);
    }
    this.persist();
    this.emit();
  }

  async uploadPhoto(file: File): Promise<string> {
    return downscale(file);
  }

  async createComplaint(input: {
    catIdx: number;
    anon: boolean;
    photo: File | null;
    lat: number;
    lng: number;
    area: string;
    desc?: string;
    now?: Date;
  }): Promise<Complaint> {
    const now = input.now ?? new Date();
    const yymm = String(now.getFullYear()).slice(2) + String(now.getMonth() + 1).padStart(2, '0');
    const used = new Set(this.complaints.map((c) => c.id));
    let id = '';
    do id = `KHI-${yymm}-${String(Math.floor(10000 + Math.random() * 89999))}`;
    while (used.has(id));

    const eta = new Date(now.getTime() + 3 * 86400000);
    const [cat, catUr] = CATS[input.catIdx] ?? CATS[5];
    const [dept, deptUr, deptCode] = DEPTS[input.catIdx] ?? DEPTS[5];
    const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const beforePhoto = input.photo ? await this.uploadPhoto(input.photo) : '';
    const fuzzed = fuzzGpsLocation({ lat: input.lat, lng: input.lng }, 100);
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

    const record: Complaint = {
      id,
      catIdx: input.catIdx,
      title: cat,
      titleUr: catUr,
      area: input.area,
      areaUr: input.area,
      status: 'Pending',
      sev: input.catIdx === 4 ? 'Critical' : 'High',
      severityCode: input.catIdx === 4 ? 'P1' : 'P2',
      age: 'Just now',
      date: fmtDate(now, false),
      dateUr: fmtDate(now, true),
      eta: `Due ${fmtDate(eta, false)}`,
      etaUr: `${fmtDate(eta, true)} تک`,
      etaDate: fmtDate(eta, false, true),
      dept,
      deptUr,
      deptCode,
      assignee: 'Unassigned',
      supporters: 1,
      anon: input.anon,
      desc: input.desc ?? '',
      lat: input.lat,
      lng: input.lng,
      fuzzedLat: fuzzed.lat,
      fuzzedLng: fuzzed.lng,
      beforePhoto,
      afterPhoto: '',
      k: 2,
      mine: true,
      syncStatus: isOnline ? 'pending_create' : 'pending_create',
      createdAtMs: now.getTime(),
      updatedAtMs: now.getTime(),
      slaDueMs: eta.getTime(),
      ups: [
        [time, ['Photo and GPS verified (100m privacy fuzzing active).', 'تصویر اور جی پی ایس تصدیق شدہ۔']],
        [
          time,
          isOnline
            ? [`Complaint submitted and routed to ${dept}.`, `شکایت جمع ہو کر ${deptUr} کو بھیجی گئی۔`]
            : ['Saved offline in IndexedDB. Will auto-sync & run AI agents when online.', 'آف لائن محفوظ۔ آن لائن ہونے پر خودکار اپ لوڈ ہوگی۔'],
        ],
      ],
    };

    this.complaints = [record, ...this.complaints];
    await saveComplaintToIDB(record);

    if (isOnline) {
      await this.runAgentPipelineForIssue(record.id);
    } else {
      await enqueueSyncItem({
        id: `sync-${record.id}`,
        complaintId: record.id,
        action: 'create',
        payload: { id: record.id },
        createdAtMs: now.getTime(),
        attempts: 0,
      });
      this.pendingSyncCount = (await getSyncQueue()).length;
    }

    this.persist();
    this.emit();
    return this.complaints.find((c) => c.id === record.id) ?? record;
  }

  /** Run Detection -> Governance -> Routing agents on a complaint when online. */
  async runAgentPipelineForIssue(issueId: string): Promise<void> {
    const issue = this.complaints.find((c) => c.id === issueId);
    if (!issue) return;

    const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    let nextSeverity = issue.severityCode ?? (issue.catIdx === 4 ? 'P1' : 'P2');
    let nextConfidence = 0.86;
    let nextCost = issue.catIdx === 4 ? 65000 : 18000;
    let nextDept = issue.dept;
    let nextDeptUr = issue.deptUr;
    let nextDeptCode = issue.deptCode ?? 'KMC';
    let nextSevLabel = issue.sev;
    let nextReasoning = '';
    const ups = [...issue.ups];

    // 1. Detection Agent
    if (this.agentConfig.detectionEnabled) {
      try {
        const det = await runDetectionAgent({
          categoryLabel: issue.title,
          description: issue.desc,
          area: issue.area,
          lat: issue.lat,
          lng: issue.lng,
          photoDataUrl: issue.beforePhoto,
        });
        nextSeverity = det.severityCode;
        nextSevLabel = det.sev;
        nextConfidence = det.confidence;
        nextCost = det.estimatedCostPkr;
        nextDept = det.department;
        nextDeptUr = det.departmentUr;
        nextDeptCode = det.deptCode;
        nextReasoning = det.reasoning;
        ups.unshift([
          nowTime,
          [
            `Detection Agent classified ${det.severityCode} (${Math.round(det.confidence * 100)}% conf) → ${det.deptCode}.`,
            `ڈیٹیکشن ایجنٹ نے ${det.severityCode} درجہ بندی کی اور ${det.deptCode} کو بھیجا۔`,
          ],
        ]);
        this.appendAudit(
          'DetectionAgent',
          'analyze_complaint',
          `${issue.title} · ${issue.area}`,
          `${det.severityCode} (${Math.round(det.confidence * 100)}%) · ${det.deptCode} · PKR ${det.estimatedCostPkr}`,
          issue.id,
        );
      } catch (err) {
        this.appendAudit(
          'DetectionAgent',
          'analyze_error',
          issue.id,
          err instanceof Error ? err.message : 'Agent error',
          issue.id,
        );
      }
    }

    // 2. Governance Agent (HITL Gate)
    let requiresApproval = false;
    let govReason = '';
    if (this.agentConfig.governanceEnabled) {
      try {
        const gov = await runGovernanceAgent({
          severityCode: nextSeverity,
          action: 'auto_dispatch',
          confidence: nextConfidence,
          estimatedCostPkr: nextCost,
          minConfidenceThreshold: this.agentConfig.minConfidenceThreshold,
          maxAutoApprovePkr: this.agentConfig.maxAutoApprovePkr,
        });
        requiresApproval = gov.requiresApproval;
        govReason = gov.reason;
        this.appendAudit(
          'GovernanceAgent',
          requiresApproval ? 'hitl_block_created' : 'autonomous_clearance',
          `${nextSeverity} · conf=${nextConfidence.toFixed(2)} · PKR ${nextCost}`,
          govReason,
          issue.id,
        );
      } catch {
        requiresApproval = nextSeverity === 'P1' || nextConfidence < this.agentConfig.minConfidenceThreshold;
        govReason = requiresApproval ? 'Severity P1 or low confidence requires human review' : 'Cleared';
      }
    }

    if (requiresApproval) {
      const approval: PendingApprovalEntry = {
        id: `apr-${issue.id}-${Date.now()}`,
        issueId: issue.id,
        issueTitle: issue.title,
        area: issue.area,
        action: nextSeverity === 'P1' ? 'emergency_p1_dispatch' : 'low_confidence_dispatch',
        reason: govReason,
        severityCode: nextSeverity,
        confidence: nextConfidence,
        estimatedCostPkr: nextCost,
        status: 'pending',
        requestedBy: 'GovernanceAgent',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      this.pendingApprovals = [approval, ...this.pendingApprovals.filter((a) => a.issueId !== issue.id)];
      void syncApprovalToFirestore(approval);
      ups.unshift([
        nowTime,
        ['Human approval required by Governance Agent before dispatch.', 'گورننس ایجنٹ: ڈسپیچ سے پہلے انسانی منظوری درکار ہے۔'],
      ]);
      this.pushNotification(
        'supervisor',
        issue.id,
        `Approval required: ${issue.title}`,
        `منظوری درکار: ${issue.titleUr}`,
        govReason,
        govReason,
        'Agent',
      );
      await this.write(issue.id, {
        status: 'Awaiting Approval',
        sev: nextSevLabel,
        severityCode: nextSeverity,
        dept: nextDept,
        deptUr: nextDeptUr,
        deptCode: nextDeptCode,
        aiConfidence: nextConfidence,
        aiReasoning: nextReasoning,
        estimatedCostPkr: nextCost,
        requiresApproval: true,
        syncStatus: 'synced',
        ups,
      });
      return;
    }

    // 3. Routing Agent
    let assignedOfficer = this.officers.find((o) => o.deptCode === nextDeptCode)?.name ?? 'Kamran Ali';
    if (this.agentConfig.routingEnabled) {
      try {
        const rt = await runRoutingAgent({
          issueTitle: issue.title,
          area: issue.area,
          deptCode: nextDeptCode,
          severityCode: nextSeverity,
          officers: this.officers,
        });
        assignedOfficer = rt.assignedOfficer || assignedOfficer;
        ups.unshift([
          nowTime,
          [`Routing Agent dispatched to ${assignedOfficer} (${rt.deptCode}).`, `روٹنگ ایجنٹ نے ${assignedOfficer} کو تفویض کیا۔`],
        ]);
        this.appendAudit('RoutingAgent', 'dispatch_officer', `${issue.id} · ${nextDeptCode}`, `Assigned ${assignedOfficer} · ${rt.routeNote}`, issue.id);
      } catch {
        ups.unshift([
          nowTime,
          [`Assigned to ${assignedOfficer} (${nextDeptCode}).`, `${assignedOfficer} کو تفویض کیا گیا۔`],
        ]);
      }
    }

    this.pushNotification(
      'officer',
      issue.id,
      `New ${nextSeverity} assignment: ${issue.title}`,
      `نئی ذمہ داری: ${issue.titleUr}`,
      `${issue.area} · Assigned to ${assignedOfficer}`,
      `${issue.areaUr} · ${assignedOfficer}`,
      'Push',
    );

    await this.write(issue.id, {
      status: 'Assigned',
      sev: nextSevLabel,
      severityCode: nextSeverity,
      dept: nextDept,
      deptUr: nextDeptUr,
      deptCode: nextDeptCode,
      assignee: assignedOfficer,
      aiConfidence: nextConfidence,
      aiReasoning: nextReasoning,
      estimatedCostPkr: nextCost,
      requiresApproval: false,
      syncStatus: 'synced',
      ups,
    });
  }

  /** Approve or reject a Governance HITL item and unblock dispatch. */
  async resolveApproval(approvalId: string, decision: 'approved' | 'rejected', reviewerName = 'Supervisor Zainab'): Promise<void> {
    const item = this.pendingApprovals.find((a) => a.id === approvalId);
    if (!item || item.status !== 'pending') return;

    const nowIso = new Date().toISOString();
    this.pendingApprovals = this.pendingApprovals.map((a) =>
      a.id === approvalId ? { ...a, status: decision, reviewedBy: reviewerName, updatedAt: nowIso } : a,
    );
    void updateApprovalInFirestore(approvalId, decision, reviewerName);
    this.appendAudit('HumanGovernance', `approval_${decision}`, `${item.issueId} · ${item.action}`, `${decision.toUpperCase()} by ${reviewerName}`, item.issueId, reviewerName);

    const issue = this.complaints.find((c) => c.id === item.issueId);
    if (issue) {
      const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      if (decision === 'approved') {
        const officer = this.officers.find((o) => o.deptCode === issue.deptCode)?.name ?? 'Kamran Ali';
        await this.write(issue.id, {
          status: 'Assigned',
          assignee: officer,
          requiresApproval: false,
          ups: [[time, [`Approved by ${reviewerName}. Dispatched to ${officer}.`, `${reviewerName} نے منظوری دی۔ ${officer} روانہ۔`]], ...issue.ups],
        });
        this.pushNotification('officer', issue.id, `P1 Approved: ${issue.title}`, `منظوری مکمل: ${issue.titleUr}`, `Proceed immediately to ${issue.area}`, issue.areaUr, 'Push');
      } else {
        await this.write(issue.id, {
          status: 'Pending',
          requiresApproval: false,
          ups: [[time, [`Escalation rejected by ${reviewerName}. Returned to queue.`, `${reviewerName} نے مسترد کیا۔`]], ...issue.ups],
        });
      }
    }
    this.persist();
    this.emit();
  }

  /** Sync all offline IndexedDB queue items when connectivity returns. */
  async syncPendingQueue(): Promise<number> {
    if (this.isSyncing || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
    const queue = await getSyncQueue();
    if (queue.length === 0) return 0;

    this.isSyncing = true;
    this.emit();

    let synced = 0;
    for (const item of queue) {
      try {
        if (item.action === 'create') {
          await runDetectionAgent({
            categoryLabel: this.complaints.find((c) => c.id === item.complaintId)?.title ?? 'Issue',
            area: this.complaints.find((c) => c.id === item.complaintId)?.area ?? 'Karachi',
            lat: this.complaints.find((c) => c.id === item.complaintId)?.lat ?? 24.92,
            lng: this.complaints.find((c) => c.id === item.complaintId)?.lng ?? 67.09,
          }).catch(() => undefined);
          await this.runAgentPipelineForIssue(item.complaintId);
        } else {
          const target = this.complaints.find((c) => c.id === item.complaintId);
          if (target) await syncComplaintToFirestore(target);
        }
        await removeSyncItem(item.id);
        synced++;
      } catch {
        // Keep in queue for retry
      }
    }

    this.pendingSyncCount = (await getSyncQueue()).length;
    this.isSyncing = false;
    this.lastSyncAt = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    this.persist();
    this.emit();
    return synced;
  }

  /** Officer marks arrival via 50m geofence or uploads after-repair proof photo. */
  async officerUpdateIssue(
    id: string,
    patch: { status?: string; arrivedAtSite?: boolean; afterPhotoFile?: File | null; assignee?: string },
  ): Promise<void> {
    const c = this.complaints.find((x) => x.id === id);
    if (!c) return;
    const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const ups = [...c.ups];
    let afterPhoto = c.afterPhoto;
    let status = patch.status ?? c.status;
    let verificationScore = c.verificationScore;
    let verificationSummary = c.verificationSummary;

    if (patch.arrivedAtSite && !c.arrivedAtSite) {
      ups.unshift([time, ['Geofence (50m): Field officer arrived on site.', 'جیو فینس (50 میٹر): آفیسر موقع پر پہنچ گئے۔']]);
      this.appendAudit('RoutingAgent', 'geofence_arrived', id, `Officer ${c.assignee} arrived within 50m radius`, id);
      status = 'In progress';
    }

    if (patch.afterPhotoFile) {
      afterPhoto = await this.uploadPhoto(patch.afterPhotoFile);
      status = 'Verification';
      if (this.agentConfig.verificationEnabled && typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          const ver = await runVerificationAgent({
            issueTitle: c.title,
            beforePhotoUrl: c.beforePhoto,
            afterPhotoUrl: afterPhoto,
          });
          verificationScore = ver.confidence;
          verificationSummary = ver.summary;
          ups.unshift([
            time,
            [
              `Verification Agent (${Math.round(ver.confidence * 100)}%): ${ver.summary}`,
              `تصدیقی ایجنٹ: ${ver.summaryUr}`,
            ],
          ]);
          this.appendAudit('VerificationAgent', 'verify_after_photo', id, `fixedLikely=${ver.fixedLikely} (${Math.round(ver.confidence * 100)}%)`, id);
        } catch {
          ups.unshift([time, ['Crew uploaded after photo. Awaiting citizen confirmation.', 'عملے نے بعد کی تصویر اپ لوڈ کی۔ شہری کی تصدیق درکار۔']]);
        }
      } else {
        ups.unshift([time, ['Crew uploaded after photo. Awaiting citizen confirmation.', 'عملے نے بعد کی تصویر اپ لوڈ کی۔']]);
      }
      this.pushNotification('citizen', id, `Fix ready to confirm: ${c.title}`, `حل کی تصدیق کریں: ${c.titleUr}`, 'Tap to confirm whether the issue is resolved.', 'تصدیق کے لیے کھولیں۔', 'Push');
    }

    await this.write(id, {
      status,
      arrivedAtSite: patch.arrivedAtSite ?? c.arrivedAtSite,
      afterPhoto,
      assignee: patch.assignee ?? c.assignee,
      verificationScore,
      verificationSummary,
      ups,
    });
  }

  /** Run Follow-Up Agent manually or on schedule. */
  async triggerFollowUpSweep(): Promise<number> {
    const active = this.complaints.filter((c) => c.status !== 'Resolved');
    try {
      const res = await runFollowUpAgent({
        issues: active.map((c) => ({
          id: c.id,
          title: c.title,
          status: c.status,
          severityCode: c.severityCode,
          age: c.age,
          dept: c.dept,
        })),
      });
      for (const rem of res.reminders) {
        this.appendAudit('FollowUpAgent', rem.action, rem.issueId, rem.draftMessage, rem.issueId);
      }
      this.persist();
      this.emit();
      return res.reminders.length;
    } catch (err) {
      this.appendAudit('FollowUpAgent', 'sweep_error', `${active.length} active issues`, err instanceof Error ? err.message : 'Failed', 'system');
      this.persist();
      this.emit();
      return 0;
    }
  }

  async verify(id: string, fixed: boolean, now = new Date()) {
    const c = this.complaints.find((x) => x.id === id);
    if (!c) return Promise.resolve();
    const when = fmtDate(now, false);
    const up: [string, [string, string]] = fixed
      ? [when, ['Resident confirmed the fix. Complaint closed.', 'شہری نے حل کی تصدیق کی۔ شکایت بند۔']]
      : [when, ['Resident says it is not fixed. Reopened and escalated.', 'شہری کے مطابق حل نہیں ہوا۔ دوبارہ کھولی گئی۔']];
    this.appendAudit('HumanGovernance', fixed ? 'citizen_verified_closed' : 'citizen_reopened_escalated', id, up[1][0], id, 'citizen');
    if (!fixed) {
      const approval: PendingApprovalEntry = {
        id: `apr-reopen-${id}-${Date.now()}`,
        issueId: id,
        issueTitle: c.title,
        area: c.area,
        action: 'escalation',
        reason: 'Citizen rejected fix ("No, still a problem") · Auto-escalation to Town Municipal Officer',
        severityCode: c.severityCode ?? 'P2',
        confidence: 1,
        estimatedCostPkr: c.estimatedCostPkr ?? 25000,
        status: 'pending',
        requestedBy: 'CitizenVerdict',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      this.pendingApprovals = [approval, ...this.pendingApprovals];
      this.pushNotification('supervisor', id, `Reopened & escalated: ${c.title}`, `دوبارہ کھولی گئی: ${c.titleUr}`, 'Citizen rejected the repair.', 'شہری نے حل مسترد کیا۔', 'Agent');
    }
    return this.write(id, { verdict: fixed ? 'ok' : 'no', status: fixed ? 'Resolved' : 'Reopened', ups: [up, ...c.ups] });
  }

  addSupport(id: string) {
    const c = this.complaints.find((x) => x.id === id);
    if (!c || c.supportedByMe) return Promise.resolve();
    return this.write(id, { supporters: (c.supporters || 1) + 1, supportedByMe: true });
  }

  markAlertsRead() {
    this.readAlerts = true;
    this.notifications = this.notifications.map((n) => ({ ...n, unread: false }));
    this.persist();
    this.emit();
  }

  togglePref(key: keyof CitizenPrefs) {
    this.prefs = { ...this.prefs, [key]: !this.prefs[key] };
    writeJson(PREFS_KEY, this.prefs);
    this.emit();
  }

  updateAgentConfig(patch: Partial<AgentConfig>) {
    this.agentConfig = { ...this.agentConfig, ...patch };
    this.appendAudit('HumanGovernance', 'agent_config_updated', JSON.stringify(patch), 'Thresholds updated by Admin', 'system', 'admin');
    this.persist();
    this.emit();
  }

  updateUserRole(uid: string, role: UserRole, department?: string) {
    this.users = this.users.map((u) => (u.uid === uid ? { ...u, role, ...(department ? { department } : {}) } : u));
    this.appendAudit('HumanGovernance', 'rbac_role_updated', uid, `Role -> ${role}${department ? ` (${department})` : ''}`, 'system', 'admin');
    this.persist();
    this.emit();
  }

  bulkAssign(issueIds: string[], officerName: string) {
    const now = Date.now();
    const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    this.complaints = this.complaints.map((c) =>
      issueIds.includes(c.id)
        ? {
            ...c,
            assignee: officerName,
            status: c.status === 'Pending' ? 'Assigned' : c.status,
            updatedAtMs: now,
            ups: [[time, [`Bulk assigned to ${officerName} by Admin.`, `ایڈمن نے ${officerName} کو تفویض کیا۔`]], ...c.ups],
          }
        : c,
    );
    this.appendAudit('HumanGovernance', 'bulk_assign', `${issueIds.length} issues`, `Assigned to ${officerName}`, issueIds[0] ?? 'bulk', 'admin');
    this.persist();
    this.emit();
  }
}

function downscale(file: File, max = 960): Promise<string> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const giveUp = window.setTimeout(() => resolve(''), 8000);
    img.onload = () => {
      window.clearTimeout(giveUp);
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      cv.getContext('2d')?.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      resolve(cv.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => {
      window.clearTimeout(giveUp);
      URL.revokeObjectURL(url);
      resolve('');
    };
    img.src = url;
  });
}

export const store = new ShehriStore();
