import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldAlert, Clock, CheckCircle2, RefreshCw } from 'lucide-react';
import type { Complaint, PendingApprovalEntry } from '../../data/types';
import { ShehriStore } from '../../data/store';
import { ApprovalModal } from '../governance/ApprovalModal';
import { toast } from 'sonner';

export const SupervisorDashboard: React.FC<{
  complaints: Complaint[];
  approvals: PendingApprovalEntry[];
  store: ShehriStore;
}> = ({ complaints, approvals, store }) => {
  const [activeApproval, setActiveApproval] = useState<PendingApprovalEntry | null>(null);
  const [sweeping, setSweeping] = useState(false);

  const pendingList = approvals.filter((a) => a.status === 'pending');
  const escalated = complaints.filter((c) => c.status === 'Reopened' || c.status === 'Overdue' || c.severityCode === 'P1');
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;

  const handleSweep = async () => {
    setSweeping(true);
    try {
      const count = await store.triggerFollowUpSweep();
      toast.success(`Follow-Up Agent checked active SLAs (${count} reminder drafts logged)`);
    } finally {
      setSweeping(false);
    }
  };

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
            Town Municipal Supervisor · Human Governance &amp; SLA Control
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Escalations &amp; Approvals</h1>
        </div>
        <button
          onClick={() => void handleSweep()}
          disabled={sweeping}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] text-xs font-semibold min-h-[42px] whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${sweeping ? 'animate-spin' : ''}`} />
          <span>{sweeping ? 'Running Follow-Up Sweep…' : 'Run 6h Follow-Up Sweep'}</span>
        </button>
      </div>

      {/* Unified hairline KPI strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] rounded-2xl divide-y md:divide-y-0 md:divide-x divide-[#e2e8e6] dark:divide-[#1e3330]">
        <div className="p-5">
          <div className="text-xs text-[#526461] dark:text-[#93aba7]">Blocking Human Approvals</div>
          <div className="text-3xl font-display font-bold font-mono tabular-nums mt-1 text-[#dc2626] dark:text-[#f87171]">
            {pendingList.length}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#526461] dark:text-[#93aba7]">P1 / Reopened Escalations</div>
          <div className="text-3xl font-display font-bold font-mono tabular-nums mt-1">{escalated.length}</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#526461] dark:text-[#93aba7]">Citizen-Verified Resolved</div>
          <div className="text-3xl font-display font-bold font-mono tabular-nums mt-1 text-[#16a34a]">
            {resolvedCount}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="rounded-2xl p-6 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#e2e8e6] dark:border-[#1e3330]">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#dc2626]" />
              <span>Pending Governance Approvals</span>
            </h2>
            <span className="text-xs font-mono text-[#526461] dark:text-[#93aba7] tabular-nums">
              {pendingList.length} waiting
            </span>
          </div>

          {pendingList.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#526461] dark:text-[#93aba7]">
              <CheckCircle2 className="w-8 h-8 text-[#16a34a] mx-auto mb-2" />
              All critical actions reviewed. No workflow blocks.
            </div>
          ) : (
            <div className="divide-y divide-[#e2e8e6] dark:divide-[#1e3330]">
              {pendingList.map((ap) => (
                <div key={ap.id} className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="font-mono text-xs text-[#d97706] dark:text-[#fbbf24] tabular-nums">
                      {ap.issueId} · {ap.severityCode} · PKR {ap.estimatedCostPkr.toLocaleString()}
                    </div>
                    <div className="font-semibold text-base mt-0.5">{ap.issueTitle}</div>
                    <div className="text-xs text-[#526461] dark:text-[#93aba7] mt-1">{ap.reason}</div>
                  </div>
                  <button
                    onClick={() => setActiveApproval(ap)}
                    className="px-4 py-2 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    Review &amp; Decide
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl p-6 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#e2e8e6] dark:border-[#1e3330]">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#d97706]" />
              <span>Escalated &amp; P1 Watchlist</span>
            </h2>
            <span className="text-xs font-mono text-[#526461] dark:text-[#93aba7] tabular-nums">
              {escalated.length} active
            </span>
          </div>
          <div className="divide-y divide-[#e2e8e6] dark:divide-[#1e3330]">
            {escalated.map((c) => (
              <div key={c.id} className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4">
                <div>
                  <div className="font-mono text-xs text-[#526461] dark:text-[#93aba7] tabular-nums">
                    {c.id} · {c.severityCode ?? 'P1'} · {c.status}
                  </div>
                  <div className="font-semibold text-sm mt-0.5">{c.title}</div>
                  <div className="text-xs text-[#526461] dark:text-[#93aba7] mt-0.5">
                    {c.area} · {c.assignee}
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-[#0f766e] dark:text-[#5eead4] shrink-0">
                  {c.deptCode ?? 'KMC'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ApprovalModal
        approval={activeApproval}
        onApprove={(id) => {
          void store.resolveApproval(id, 'approved');
          setActiveApproval(null);
          toast.success('Approved and dispatched to field unit');
        }}
        onReject={(id) => {
          void store.resolveApproval(id, 'rejected');
          setActiveApproval(null);
          toast.info('Escalation rejected and returned to queue');
        }}
        onClose={() => setActiveApproval(null)}
      />
    </motion.div>
  );
};
