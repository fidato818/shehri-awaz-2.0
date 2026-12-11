import type { OfficerLocation, SeverityCode } from '../../data/types';

export interface DetectionResult {
  issueType: string;
  issueTypeUr: string;
  severityCode: SeverityCode;
  sev: 'Critical' | 'High' | 'Medium' | 'Low';
  deptCode: 'KMC' | 'KWSB' | 'K-Electric' | 'NHA' | 'Cantonment';
  department: string;
  departmentUr: string;
  confidence: number;
  estimatedCostPkr: number;
  reasoning: string;
}

export interface RoutingResult {
  assignedOfficer: string;
  deptCode: 'KMC' | 'KWSB' | 'K-Electric' | 'NHA' | 'Cantonment';
  slaHours: number;
  routeNote: string;
}

export interface VerificationResult {
  fixedLikely: boolean;
  confidence: number;
  summary: string;
  summaryUr: string;
}

export interface FollowUpResult {
  checkedCount: number;
  reminders: Array<{
    issueId: string;
    action: string;
    draftMessage: string;
  }>;
}

export interface GovernanceResult {
  requiresApproval: boolean;
  reason: string;
}

async function postAgent<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Agent request failed (${res.status})`);
  }
  return data;
}

export function runDetectionAgent(payload: {
  categoryLabel: string;
  description?: string;
  area: string;
  lat: number;
  lng: number;
  photoDataUrl?: string;
}): Promise<DetectionResult> {
  return postAgent<DetectionResult>('/api/agents/detect', payload);
}

export function runRoutingAgent(payload: {
  issueTitle: string;
  area: string;
  deptCode: string;
  severityCode: string;
  officers: OfficerLocation[];
}): Promise<RoutingResult> {
  return postAgent<RoutingResult>('/api/agents/route', payload);
}

export function runVerificationAgent(payload: {
  issueTitle: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
}): Promise<VerificationResult> {
  return postAgent<VerificationResult>('/api/agents/verify', payload);
}

export function runFollowUpAgent(payload: {
  issues: Array<{ id: string; title: string; status: string; severityCode?: string; age: string; dept: string }>;
}): Promise<FollowUpResult> {
  return postAgent<FollowUpResult>('/api/agents/follow-up', payload);
}

export function runGovernanceAgent(payload: {
  severityCode: string;
  action: string;
  confidence: number;
  estimatedCostPkr: number;
  minConfidenceThreshold: number;
  maxAutoApprovePkr: number;
}): Promise<GovernanceResult> {
  return postAgent<GovernanceResult>('/api/agents/governance', payload);
}
