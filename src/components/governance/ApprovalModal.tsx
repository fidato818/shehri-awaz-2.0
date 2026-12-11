import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldAlert, CheckCircle2, XCircle, X } from 'lucide-react';
import type { PendingApprovalEntry } from '../../data/types';

interface ApprovalModalProps {
  approval: PendingApprovalEntry | null;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onClose: () => void;
}

export const ApprovalModal: React.FC<ApprovalModalProps> = ({ approval, onApprove, onReject, onClose }) => {
  return (
    <AnimatePresence>
      {approval && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="hitl-modal-title"
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#101c1a] text-[#0b1715] dark:text-[#ecf4f2] border border-[#e2e8e6] dark:border-[#1e3330] shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#e2e8e6] dark:border-[#1e3330] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ShieldAlert className="w-5 h-5 text-[#dc2626] shrink-0" />
                <div>
                  <div className="text-xs font-medium text-[#526461] dark:text-[#93aba7]">
                    Governance Gate · Human Review
                  </div>
                  <h3 id="hitl-modal-title" className="font-display font-bold text-base">
                    Approval Required Before Dispatch
                  </h3>
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Close modal"
                className="w-9 h-9 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 grid place-items-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <div className="text-xs font-mono text-[#526461] dark:text-[#93aba7] tabular-nums">
                  {approval.issueId} · {approval.severityCode} · {approval.action.replace(/_/g, ' ')}
                </div>
                <div className="font-display font-bold text-xl mt-1">{approval.issueTitle}</div>
                <div className="text-sm text-[#526461] dark:text-[#93aba7] mt-0.5">{approval.area}</div>
              </div>

              <div className="rounded-xl p-4 bg-[#f7f9f8] dark:bg-[#162623] border border-[#e2e8e6] dark:border-[#1e3330] text-sm">
                <div className="font-semibold text-[#0b1715] dark:text-[#ecf4f2] mb-1">Blocking Reason</div>
                <p className="text-[#526461] dark:text-[#93aba7] text-xs leading-relaxed">{approval.reason}</p>
              </div>

              <div className="grid grid-cols-2 divide-x divide-[#e2e8e6] dark:divide-[#1e3330] border border-[#e2e8e6] dark:border-[#1e3330] rounded-xl">
                <div className="p-3.5">
                  <div className="text-xs text-[#526461] dark:text-[#93aba7]">AI Confidence</div>
                  <div className="font-mono font-bold text-lg tabular-nums mt-0.5">
                    {Math.round(approval.confidence * 100)}%
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-xs text-[#526461] dark:text-[#93aba7]">Estimated Repair</div>
                  <div className="font-mono font-bold text-lg tabular-nums mt-0.5">
                    PKR {approval.estimatedCostPkr.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => onReject(approval.id)}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-[#d5dedb] dark:border-[#253e3a] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
                >
                  <XCircle className="w-4 h-4 text-[#dc2626]" />
                  Reject
                </button>
                <button
                  onClick={() => onApprove(approval.id)}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve Dispatch
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
