/** One complaint, preserving v1.0 shape and extending cleanly for 2.0 Agentic Civic OS. */
export type SeverityCode = 'P1' | 'P2' | 'P3' | 'P4' | 'P5';
export type UserRole = 'citizen' | 'officer' | 'supervisor' | 'admin';
export type AgentName = 'DetectionAgent' | 'RoutingAgent' | 'FollowUpAgent' | 'VerificationAgent' | 'GovernanceAgent';

export interface Complaint {
  id: string;
  catIdx: number;
  title: string;
  titleUr: string;
  area: string;
  areaUr: string;
  /** Pending | Assigned | In progress | Overdue | Verification | Resolved | Reopened | Awaiting Approval */
  status: string;
  sev: string;
  severityCode?: SeverityCode;
  age: string;
  date: string;
  dateUr: string;
  eta: string;
  etaUr: string;
  etaDate: string;
  dept: string;
  deptUr: string;
  deptCode?: 'KMC' | 'KWSB' | 'K-Electric' | 'NHA' | 'Cantonment';
  assignee: string;
  supporters: number;
  anon: boolean;
  desc: string;
  lat: number;
  lng: number;
  fuzzedLat?: number;
  fuzzedLng?: number;
  beforePhoto: string;
  afterPhoto: string;
  k: number;
  mine: boolean;
  /** Newest first: [when, [english, urdu]] */
  ups: [string, [string, string]][];
  /** Citizen's answer to "Is it actually fixed?" */
  verdict?: 'ok' | 'no';
  supportedByMe?: boolean;
  /** 2.0 fields */
  syncStatus?: 'synced' | 'pending_create' | 'pending_update';
  updatedAtMs?: number;
  createdAtMs?: number;
  slaDueMs?: number;
  aiConfidence?: number;
  aiReasoning?: string;
  verificationScore?: number;
  verificationSummary?: string;
  estimatedCostPkr?: number;
  requiresApproval?: boolean;
  arrivedAtSite?: boolean;
  reporterUid?: string;
}

export interface CitizenPrefs {
  notif: boolean;
  sms: boolean;
  anon: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  agentName: AgentName | 'HumanGovernance';
  action: string;
  inputSummary: string;
  outputSummary: string;
  userId: string;
  issueId: string;
}

export interface PendingApprovalEntry {
  id: string;
  issueId: string;
  issueTitle: string;
  area: string;
  action: string;
  reason: string;
  severityCode: SeverityCode;
  confidence: number;
  estimatedCostPkr: number;
  status: 'pending' | 'approved' | 'rejected';
  requestedBy: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentConfig {
  detectionEnabled: boolean;
  routingEnabled: boolean;
  followUpEnabled: boolean;
  verificationEnabled: boolean;
  governanceEnabled: boolean;
  minConfidenceThreshold: number;
  maxAutoApprovePkr: number;
  slaHoursP1: number;
  slaHoursDefault: number;
}

export interface OfficerLocation {
  id: string;
  name: string;
  deptCode: 'KMC' | 'KWSB' | 'K-Electric' | 'NHA' | 'Cantonment';
  deptName: string;
  activeCount: number;
  lat: number;
  lng: number;
  status: 'En route' | 'On site' | 'Available';
}

export interface ManagedUser {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  department: string;
  zone: string;
}

export interface AppNotification {
  id: string;
  role: UserRole | 'all';
  issueId: string;
  title: string;
  titleUr: string;
  body: string;
  bodyUr: string;
  when: string;
  channel: 'Push' | 'Agent' | 'SMS';
  unread: boolean;
}

export interface Snapshot {
  complaints: Complaint[];
  prefs: CitizenPrefs;
  readAlerts: boolean;
  auditLogs: AuditLogEntry[];
  pendingApprovals: PendingApprovalEntry[];
  agentConfig: AgentConfig;
  officers: OfficerLocation[];
  users: ManagedUser[];
  notifications: AppNotification[];
  pendingSyncCount: number;
  isSyncing: boolean;
  lastSyncAt: string | null;
}

/** Citizen-facing status buckets used for chips, stats and filters. */
export type Bucket = 'pending' | 'progress' | 'resolved' | 'reopened';

export function bucketOf(c: Complaint): Bucket {
  if (c.verdict === 'no' || c.status === 'Reopened') return 'reopened';
  if (c.status === 'Pending' || c.status === 'Awaiting Approval') return 'pending';
  if (c.status === 'Verification' || c.status === 'Resolved') return 'resolved';
  return 'progress';
}

/** A fix is waiting on the citizen when the department marked it done and they have not answered. */
export function needsVerdict(c: Complaint): boolean {
  return c.mine && c.status === 'Verification' && !c.verdict;
}
