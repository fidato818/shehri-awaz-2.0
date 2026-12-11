import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Navigation, MapPinCheck, Camera, Share2, CheckCircle2, Copy } from 'lucide-react';
import type { Complaint } from '../../data/types';
import { ShehriStore } from '../../data/store';
import { FALLBACK_POS, distanceM, isWithinGeofence, type LatLng } from '../../geo';
import { OfficerNavigationMap } from '../map/OfficerNavigationMap';
import { toast } from 'sonner';

const SEV_WEIGHT: Record<string, number> = { P1: 1, P2: 2, P3: 3, P4: 4, P5: 5 };

export const OfficerDashboard: React.FC<{
  complaints: Complaint[];
  store: ShehriStore;
  mapsBlocked?: boolean;
}> = ({ complaints, store, mapsBlocked = false }) => {
  const activeQueue = useMemo(() => {
    return complaints
      .filter((c) => c.status !== 'Resolved' && c.status !== 'Awaiting Approval')
      .sort((a, b) => (SEV_WEIGHT[a.severityCode ?? 'P3'] ?? 3) - (SEV_WEIGHT[b.severityCode ?? 'P3'] ?? 3));
  }, [complaints]);

  const [selectedId, setSelectedId] = useState<string>(() => activeQueue[0]?.id ?? '');
  const [officerPos, setOfficerPos] = useState<LatLng>(FALLBACK_POS);
  const [busy, setBusy] = useState(false);

  const selected = activeQueue.find((c) => c.id === selectedId) ?? activeQueue[0];
  const distM = selected ? Math.round(distanceM(officerPos, { lat: selected.lat, lng: selected.lng })) : 0;
  const arrived = selected ? isWithinGeofence(officerPos, { lat: selected.lat, lng: selected.lng }, 50) || !!selected.arrivedAtSite : false;

  const handleSimulateArrival = async () => {
    if (!selected) return;
    setOfficerPos({ lat: selected.lat + 0.0001, lng: selected.lng + 0.0001 });
    await store.officerUpdateIssue(selected.id, { arrivedAtSite: true, status: 'In progress' });
    toast.success(`Geofence triggered (<50m): Marked Arrived on ${selected.id}`);
  };

  const handleUploadProof = async (file: File | undefined) => {
    if (!file || !selected) return;
    setBusy(true);
    try {
      await store.officerUpdateIssue(selected.id, { afterPhotoFile: file, status: 'Verification' });
      toast.success('After-photo analyzed by Verification Agent · Citizen notified');
    } finally {
      setBusy(false);
    }
  };

  const handleShareTracking = async () => {
    if (!selected) return;
    const shareUrl = `${window.location.origin}/?track=${encodeURIComponent(selected.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Citizen live tracking link copied');
    } catch {
      toast.info(`Tracking link: ?track=${selected.id}`);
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
            Field Operations · Severity-Weighted Route
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Assigned Dispatch Queue</h1>
        </div>
        {selected && (
          <button
            onClick={() => void handleShareTracking()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] text-xs font-semibold hover:border-[#14b8a6] transition-colors min-h-[42px] whitespace-nowrap shrink-0"
          >
            <Share2 className="w-4 h-4 text-[#0f766e] dark:text-[#5eead4]" />
            <span>Share Tracking Link</span>
            <Copy className="w-3.5 h-3.5 opacity-60" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] rounded-2xl divide-y divide-[#e2e8e6] dark:divide-[#1e3330] overflow-hidden">
          {activeQueue.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#526461] dark:text-[#93aba7]">
              All assigned Karachi tickets are cleared.
            </div>
          ) : (
            activeQueue.map((c, idx) => {
              const isSel = selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-start p-4 transition-colors ${
                    isSel
                      ? 'bg-[#0d1b1a] text-white dark:bg-[#162623]'
                      : 'hover:bg-[#f7f9f8] dark:hover:bg-[#162623]/60'
                  }`}
                >
                  <div className={`flex items-center gap-2 text-xs font-mono tabular-nums ${isSel ? 'text-[#5eead4]' : 'text-[#526461] dark:text-[#93aba7]'}`}>
                    <span>Stop #{idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span className={c.severityCode === 'P1' ? 'text-[#ef4444] font-semibold' : ''}>{c.severityCode ?? 'P2'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{c.id}</span>
                  </div>
                  <div className="font-semibold text-base mt-1">{c.title}</div>
                  <div className={`text-xs mt-1 ${isSel ? 'text-[#b7c9c6]' : 'text-[#526461] dark:text-[#93aba7]'}`}>
                    {c.area} · {c.deptCode ?? 'KMC'} · {c.status}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7">
          {selected && (
            <div className="rounded-2xl p-6 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-mono text-[#0f766e] dark:text-[#5eead4] tabular-nums">
                    {selected.id} · {selected.dept}
                  </div>
                  <h2 className="font-display text-2xl font-bold mt-1">{selected.title}</h2>
                  <p className="text-sm text-[#526461] dark:text-[#93aba7] mt-0.5">{selected.area}</p>
                </div>
                <div className="text-end">
                  <div className="text-xs text-[#526461] dark:text-[#93aba7]">Distance</div>
                  <div className="font-mono font-bold text-xl tabular-nums mt-0.5">{distM.toLocaleString()} m</div>
                </div>
              </div>

              <OfficerNavigationMap
                officerPos={officerPos}
                targetIssue={selected}
                waypoints={activeQueue}
                mapsBlocked={mapsBlocked}
              />

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  onClick={() => void handleSimulateArrival()}
                  disabled={arrived}
                  className={`flex-1 min-w-[200px] min-h-[46px] px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                    arrived
                      ? 'bg-[#e2f5e9] text-[#15803d] dark:bg-[#123326] dark:text-[#86efac]'
                      : 'bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321]'
                  }`}
                >
                  {arrived ? <CheckCircle2 className="w-4 h-4" /> : <MapPinCheck className="w-4 h-4" />}
                  <span>{arrived ? 'Arrived on Site (50m Geofence)' : 'Arrive on Site (50m Geofence)'}</span>
                </button>

                <label className="flex-1 min-w-[200px] min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap">
                  <Camera className="w-4 h-4" />
                  <span>{busy ? 'Verifying Photo…' : 'Upload Repair Proof Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => void handleUploadProof(e.target.files?.[0])}
                  />
                </label>
              </div>

              {selected.verificationSummary && (
                <div className="pt-4 border-t border-[#e2e8e6] dark:border-[#1e3330] text-sm">
                  <div className="font-semibold text-[#0f766e] dark:text-[#5eead4] flex items-center gap-1.5">
                    <Navigation className="w-4 h-4" />
                    Verification Agent Result ({Math.round((selected.verificationScore ?? 0.9) * 100)}%)
                  </div>
                  <p className="mt-1 text-xs text-[#526461] dark:text-[#93aba7]">{selected.verificationSummary}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
