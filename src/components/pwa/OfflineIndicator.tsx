import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { useOnlineStatus } from '../../lib/offline/useOnlineStatus';

export const OfflineIndicator: React.FC<{ pendingCount: number; isSyncing: boolean; ur?: boolean }> = ({
  pendingCount,
  isSyncing,
  ur = false,
}) => {
  const isOnline = useOnlineStatus();

  if (isOnline && !isSyncing && pendingCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap ${
        !isOnline
          ? 'bg-amber-500 text-white'
          : 'bg-[#0f766e] text-white'
      }`}
    >
      {!isOnline ? (
        <>
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>{ur ? 'آف لائن موڈ · ڈیوائس پر محفوظ' : `Offline · ${pendingCount > 0 ? `${pendingCount} queued` : 'IndexedDB active'}`}</span>
        </>
      ) : (
        <>
          <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>{isSyncing ? (ur ? 'اپ لوڈ ہو رہا ہے…' : 'Syncing offline reports…') : `${pendingCount} pending sync`}</span>
        </>
      )}
    </div>
  );
};
