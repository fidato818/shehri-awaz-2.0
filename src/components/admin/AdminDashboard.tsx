import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';
import { Download, Search, Bot, Users, Map as MapIcon, BarChart3, ListFilter, FileSpreadsheet, ShieldAlert } from 'lucide-react';
import type { AgentConfig, AuditLogEntry, Complaint, ManagedUser, OfficerLocation, PendingApprovalEntry, UserRole } from '../../data/types';
import { ShehriStore } from '../../data/store';
import { FALLBACK_POS } from '../../geo';
import { LiveCivicMap } from '../map/LiveCivicMap';
import { ApprovalModal } from '../governance/ApprovalModal';
import { toast } from 'sonner';

type AdminTab = 'analytics' | 'map' | 'issues' | 'agents' | 'users' | 'audit';

const PIE_COLORS = ['#dc2626', '#d97706', '#14b8a6', '#2563eb', '#64748b'];

export const AdminDashboard: React.FC<{
  complaints: Complaint[];
  auditLogs: AuditLogEntry[];
  approvals: PendingApprovalEntry[];
  agentConfig: AgentConfig;
  officers: OfficerLocation[];
  users: ManagedUser[];
  store: ShehriStore;
  mapsBlocked?: boolean;
}> = ({ complaints, auditLogs, approvals, agentConfig, officers, users, store, mapsBlocked = false }) => {
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkOfficer, setBulkOfficer] = useState(officers[0]?.name ?? 'Kamran Ali');
  const [auditFilter, setAuditFilter] = useState('All');
  const [activeApproval, setActiveApproval] = useState<PendingApprovalEntry | null>(null);

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');

  const kpis = useMemo(() => {
    const total = complaints.length;
    const resolved = complaints.filter((c) => c.status === 'Resolved' || c.status === 'Verification').length;
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;
    const onSla = complaints.filter((c) => c.status !== 'Overdue' && c.status !== 'Reopened').length;
    const slaPct = total > 0 ? Math.round((onSla / total) * 100) : 100;
    return { total, resolutionRate, avgTimeHrs: '34h', slaPct };
  }, [complaints]);

  const deptChartData = useMemo(() => {
    const counts: Record<string, number> = { KMC: 0, KWSB: 0, 'K-Electric': 0, NHA: 0, Cantonment: 0 };
    for (const c of complaints) {
      const k = c.deptCode ?? 'KMC';
      counts[k] = (counts[k] ?? 0) + 1;
    }
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [complaints]);

  const sevChartData = useMemo(() => {
    const counts: Record<string, number> = { P1: 0, P2: 0, P3: 0, P4: 0, P5: 0 };
    for (const c of complaints) {
      const k = c.severityCode ?? 'P2';
      counts[k] = (counts[k] ?? 0) + 1;
    }
    return Object.entries(counts)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value }));
  }, [complaints]);

  const trendData = [
    { day: 'Mon', reported: 4, resolved: 3 },
    { day: 'Tue', reported: 6, resolved: 5 },
    { day: 'Wed', reported: 5, resolved: 4 },
    { day: 'Thu', reported: 8, resolved: 6 },
    { day: 'Fri', reported: 7, resolved: 7 },
    { day: 'Sat', reported: 9, resolved: 7 },
    { day: 'Sun', reported: kpis.total, resolved: Math.round((kpis.total * kpis.resolutionRate) / 100) },
  ];

  const filteredIssues = useMemo(() => {
    return complaints.filter((c) => {
      const matchesStatus = statusFilter === 'All' || c.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.area.toLowerCase().includes(q) ||
        c.assignee.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [complaints, search, statusFilter]);

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((l) => auditFilter === 'All' || l.agentName === auditFilter);
  }, [auditLogs, auditFilter]);

  const exportAuditCsv = () => {
    const headers = ['Timestamp', 'Agent', 'Action', 'IssueId', 'UserId', 'Input', 'Output'];
    const rows = filteredLogs.map((l) => [
      l.timestamp,
      l.agentName,
      l.action,
      l.issueId,
      l.userId,
      `"${l.inputSummary.replace(/"/g, '""')}"`,
      `"${l.outputSummary.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shehri-awaz-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Audit trail CSV exported');
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'map', label: 'Live Map', icon: <MapIcon className="w-4 h-4" /> },
    { id: 'issues', label: 'Issues', icon: <ListFilter className="w-4 h-4" /> },
    { id: 'agents', label: 'Agents', icon: <Bot className="w-4 h-4" /> },
    { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
    { id: 'audit', label: 'Audit Trail', icon: <FileSpreadsheet className="w-4 h-4" /> },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#e2e8e6] dark:border-[#1e3330]">
        <div>
          <p className="text-xs font-medium text-[#0f766e] dark:text-[#5eead4]">
            Karachi Civic Command · Multi-Agency Control
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Admin Operations Console</h1>
        </div>

        {pendingApprovals.length > 0 && (
          <button
            onClick={() => setActiveApproval(pendingApprovals[0])}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#dc2626] text-white text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>{pendingApprovals.length} Approval Pending</span>
          </button>
        )}
      </div>

      {/* Segmented control bar */}
      <div className="flex items-center gap-1 p-1 bg-[#eef2f1] dark:bg-[#162623] rounded-xl w-fit max-w-full overflow-x-auto">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-colors ${
              tab === item.id
                ? 'bg-white dark:bg-[#101c1a] text-[#0b1715] dark:text-[#ecf4f2] shadow-sm'
                : 'text-[#526461] dark:text-[#93aba7] hover:text-[#0b1715] dark:hover:text-white'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#e2e8e6] dark:divide-[#1e3330]">
            <div className="p-5">
              <div className="text-xs text-[#526461] dark:text-[#93aba7]">Total Reports</div>
              <div className="text-3xl font-display font-bold font-mono tabular-nums mt-1">{kpis.total}</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#526461] dark:text-[#93aba7]">Resolution Rate</div>
              <div className="text-3xl font-display font-bold font-mono tabular-nums mt-1 text-[#16a34a]">{kpis.resolutionRate}%</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#526461] dark:text-[#93aba7]">Avg Resolution Time</div>
              <div className="text-3xl font-display font-bold font-mono tabular-nums mt-1">{kpis.avgTimeHrs}</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-[#526461] dark:text-[#93aba7]">SLA Compliance</div>
              <div className="text-3xl font-display font-bold font-mono tabular-nums mt-1 text-[#0f766e] dark:text-[#5eead4]">{kpis.slaPct}%</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl p-5 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330]">
              <h2 className="font-display font-bold text-base mb-4">Karachi Agency Load</h2>
              <div className="h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330]">
              <h2 className="font-display font-bold text-base mb-4">Severity Distribution (P1–P5)</h2>
              <div className="h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={sevChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={78} paddingAngle={3}>
                      {sevChartData.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330]">
              <h2 className="font-display font-bold text-base mb-4">7-Day Intake vs Resolution</h2>
              <div className="h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="reported" stroke="#d97706" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="resolved" stroke="#14b8a6" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'map' && (
        <div className="rounded-2xl p-6 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-xl">Live Karachi Operations Map</h2>
              <p className="text-xs text-[#526461] dark:text-[#93aba7] mt-0.5">
                Pins colored by AI severity (P1 Critical through P5 Minor) with active field crew positions
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-mono text-[#526461] dark:text-[#93aba7] tabular-nums">
              <span className="text-[#dc2626] font-semibold">P1 Critical</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#d97706] font-semibold">P2 High</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#0f766e] dark:text-[#5eead4] font-semibold">P3 Medium</span>
              <span aria-hidden="true">·</span>
              <span>{officers.length} Units Active</span>
            </div>
          </div>
          <LiveCivicMap
            issues={complaints}
            officers={officers}
            center={FALLBACK_POS}
            heightClass="h-[460px]"
            colorBySeverity
            mapsBlocked={mapsBlocked}
          />
        </div>
      )}

      {tab === 'issues' && (
        <div className="rounded-2xl p-6 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#526461]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, neighborhood, officer…"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#f7f9f8] dark:bg-[#162623] text-sm border border-[#e2e8e6] dark:border-[#1e3330]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#f7f9f8] dark:bg-[#162623] text-xs font-semibold border border-[#e2e8e6] dark:border-[#1e3330] min-h-[38px]"
            >
              {['All', 'Pending', 'Awaiting Approval', 'Assigned', 'In progress', 'Verification', 'Resolved', 'Reopened'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  value={bulkOfficer}
                  onChange={(e) => setBulkOfficer(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#f7f9f8] dark:bg-[#162623] text-xs font-semibold border border-[#e2e8e6] dark:border-[#1e3330]"
                >
                  {officers.map((o) => (
                    <option key={o.id} value={o.name}>{o.name} ({o.deptCode})</option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    store.bulkAssign(selectedIds, bulkOfficer);
                    toast.success(`Assigned ${selectedIds.length} issues to ${bulkOfficer}`);
                    setSelectedIds([]);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0f766e] text-white text-xs font-semibold whitespace-nowrap"
                >
                  Assign ({selectedIds.length})
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e2e8e6] dark:border-[#1e3330] text-[#526461] dark:text-[#93aba7]">
                  <th className="py-3 pr-3 font-medium">Sel</th>
                  <th className="py-3 pr-3 font-medium">ID</th>
                  <th className="py-3 pr-3 font-medium">Issue</th>
                  <th className="py-3 pr-3 font-medium">Area</th>
                  <th className="py-3 pr-3 font-medium">Severity</th>
                  <th className="py-3 pr-3 font-medium">Agency</th>
                  <th className="py-3 pr-3 font-medium">Assignee</th>
                  <th className="py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredIssues.map((c) => {
                  const checked = selectedIds.includes(c.id);
                  return (
                    <tr key={c.id} className="border-b border-[#e2e8e6]/60 dark:border-[#1e3330]/60 hover:bg-black/5 dark:hover:bg-white/5">
                      <td className="py-3 pr-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) => (checked ? prev.filter((x) => x !== c.id) : [...prev, c.id]))
                          }
                        />
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums">{c.id}</td>
                      <td className="py-3 pr-3 font-semibold">{c.title}</td>
                      <td className="py-3 pr-3 text-[#526461] dark:text-[#93aba7]">{c.area}</td>
                      <td className="py-3 pr-3 font-mono font-semibold">{c.severityCode ?? 'P2'}</td>
                      <td className="py-3 pr-3">{c.deptCode ?? 'KMC'}</td>
                      <td className="py-3 pr-3">{c.assignee}</td>
                      <td className="py-3 font-medium">{c.status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'agents' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl p-6 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] divide-y divide-[#e2e8e6] dark:divide-[#1e3330]">
            <h2 className="font-display font-bold text-lg pb-3">Multi-Agent Controls</h2>
            {(
              [
                ['detectionEnabled', 'Detection Agent (Gemini Vision)', 'Photo and GPS triage into severity P1–P5 and agency'],
                ['routingEnabled', 'Routing Agent', 'Workload-balanced dispatch across Karachi utilities'],
                ['followUpEnabled', 'Follow-Up Agent (6h SLA)', 'SLA warning and automatic breach escalation'],
                ['verificationEnabled', 'Verification Agent', 'Before and after repair visual verification'],
                ['governanceEnabled', 'Governance Agent (HITL)', 'Blocks P1, escalations, low confidence, or high cost'],
              ] as const
            ).map(([key, title, desc]) => (
              <button
                key={key}
                onClick={() => store.updateAgentConfig({ [key]: !agentConfig[key] })}
                className="w-full text-start py-4 flex items-center justify-between gap-4"
              >
                <div>
                  <div className="font-semibold text-sm">{title}</div>
                  <div className="text-xs text-[#526461] dark:text-[#93aba7] mt-0.5">{desc}</div>
                </div>
                <span className={`sw ${agentConfig[key] ? 'on' : ''}`}>
                  <span className="kn" />
                </span>
              </button>
            ))}
          </div>

          <div className="rounded-2xl p-6 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] space-y-5">
            <h2 className="font-display font-bold text-lg pb-3 border-b border-[#e2e8e6] dark:border-[#1e3330]">
              HITL Governance Thresholds
            </h2>
            <div>
              <div className="flex justify-between text-xs font-semibold mb-2">
                <span>Minimum AI Confidence for Auto-Dispatch</span>
                <span className="font-mono tabular-nums">{Math.round(agentConfig.minConfidenceThreshold * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={0.95}
                step={0.05}
                value={agentConfig.minConfidenceThreshold}
                onChange={(e) => store.updateAgentConfig({ minConfidenceThreshold: Number(e.target.value) })}
                className="w-full accent-[#0f766e]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-2">
                <span>Max Auto-Approval Repair Cost (PKR)</span>
                <span className="font-mono tabular-nums">PKR {agentConfig.maxAutoApprovePkr.toLocaleString()}</span>
              </div>
              <input
                type="range"
                min={10000}
                max={150000}
                step={5000}
                value={agentConfig.maxAutoApprovePkr}
                onChange={(e) => store.updateAgentConfig({ maxAutoApprovePkr: Number(e.target.value) })}
                className="w-full accent-[#0f766e]"
              />
            </div>

            <button
              onClick={() => void store.triggerFollowUpSweep().then((n) => toast.success(`Follow-Up Agent completed (${n} items logged)`))}
              className="w-full py-3 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] font-semibold text-sm min-h-[44px]"
            >
              Execute Scheduled Follow-Up Sweep Now
            </button>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-2xl p-6 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330]">
          <h2 className="font-display font-bold text-lg mb-4">Role-Based Access &amp; Department Mapping</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e2e8e6] dark:border-[#1e3330] text-[#526461] dark:text-[#93aba7]">
                  <th className="py-3 pr-3 font-medium">Name</th>
                  <th className="py-3 pr-3 font-medium">Email</th>
                  <th className="py-3 pr-3 font-medium">Zone</th>
                  <th className="py-3 pr-3 font-medium">Department</th>
                  <th className="py-3 font-medium">Role</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.uid} className="border-b border-[#e2e8e6]/60 dark:border-[#1e3330]/60">
                    <td className="py-3 pr-3 font-semibold">{u.displayName}</td>
                    <td className="py-3 pr-3 font-mono">{u.email}</td>
                    <td className="py-3 pr-3">{u.zone}</td>
                    <td className="py-3 pr-3">{u.department}</td>
                    <td className="py-3">
                      <select
                        value={u.role}
                        onChange={(e) => {
                          store.updateUserRole(u.uid, e.target.value as UserRole);
                          toast.success(`Updated ${u.displayName} to ${e.target.value}`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#f7f9f8] dark:bg-[#162623] border border-[#e2e8e6] dark:border-[#1e3330] font-semibold"
                      >
                        <option value="citizen">citizen</option>
                        <option value="officer">officer</option>
                        <option value="supervisor">supervisor</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-2xl p-6 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e2e8e6] dark:border-[#1e3330]">
            <div className="flex items-center gap-3">
              <h2 className="font-display font-bold text-lg">Agent &amp; Governance Audit Trail</h2>
              <select
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#f7f9f8] dark:bg-[#162623] text-xs font-semibold border border-[#e2e8e6] dark:border-[#1e3330]"
              >
                {['All', 'DetectionAgent', 'RoutingAgent', 'FollowUpAgent', 'VerificationAgent', 'GovernanceAgent', 'HumanGovernance'].map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <button
              onClick={exportAuditCsv}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] text-xs font-semibold min-h-[40px] whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          </div>

          <div className="divide-y divide-[#e2e8e6] dark:divide-[#1e3330]">
            {filteredLogs.map((l) => (
              <div key={l.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-mono font-semibold text-[#0f766e] dark:text-[#5eead4] tabular-nums">
                    {l.agentName} · {l.action} · {l.issueId}
                  </div>
                  <div className="font-semibold mt-0.5">{l.outputSummary}</div>
                  <div className="text-[#526461] dark:text-[#93aba7] mt-0.5">{l.inputSummary}</div>
                </div>
                <div className="font-mono text-[11px] text-[#526461] dark:text-[#93aba7] whitespace-nowrap tabular-nums">
                  {new Date(l.timestamp).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ApprovalModal
        approval={activeApproval}
        onApprove={(id) => {
          void store.resolveApproval(id, 'approved', 'Admin Adnan');
          setActiveApproval(null);
          toast.success('P1 Action Approved & Dispatched');
        }}
        onReject={(id) => {
          void store.resolveApproval(id, 'rejected', 'Admin Adnan');
          setActiveApproval(null);
          toast.info('Action Rejected');
        }}
        onClose={() => setActiveApproval(null)}
      />
    </motion.div>
  );
};
