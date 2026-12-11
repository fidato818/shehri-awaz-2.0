import React, { useCallback, useState } from 'react';
import { AdvancedMarker, InfoWindow, Map, Pin } from '@vis.gl/react-google-maps';
import type { Complaint, OfficerLocation } from '../../data/types';
import { bucketOf } from '../../data/types';
import { CATS } from '../../data/store';
import { MAP_BG, project, type LatLng } from '../../geo';
import { useOnlineStatus } from '../../lib/offline/useOnlineStatus';

const SEV_PIN_COLORS: Record<string, string> = {
  P1: '#e5484d',
  P2: '#d97706',
  P3: '#14b8a6',
  P4: '#2563eb',
  P5: '#64748b',
};

interface LiveCivicMapProps {
  issues: Complaint[];
  officers?: OfficerLocation[];
  center: LatLng;
  selectedId?: string;
  onSelectIssue?: (id: string) => void;
  heightClass?: string;
  colorBySeverity?: boolean;
  mapsBlocked?: boolean;
}

export const LiveCivicMap: React.FC<LiveCivicMapProps> = ({
  issues,
  officers = [],
  center,
  selectedId,
  onSelectIssue,
  heightClass = 'h-[300px]',
  colorBySeverity = false,
  mapsBlocked = false,
}) => {
  const isOnline = useOnlineStatus();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [infoIssue, setInfoIssue] = useState<Complaint | null>(null);

  const handleSelect = useCallback(
    (c: Complaint) => {
      setInfoIssue(c);
      onSelectIssue?.(c.id);
    },
    [onSelectIssue],
  );

  // Offline or unprovisioned/quota-fallback renders v1.0 crisp vector map
  if (!isOnline || !apiKey || mapsBlocked) {
    return (
      <div className={`relative rounded-[22px] overflow-hidden w-full ${heightClass}`} style={{ background: MAP_BG }}>
        {issues.map((c) => {
          const p = project({ lat: c.lat, lng: c.lng }, center);
          if (!p) return null;
          const color = colorBySeverity
            ? SEV_PIN_COLORS[c.severityCode ?? 'P2'] ?? '#14b8a6'
            : bucketOf(c) === 'resolved'
              ? '#16a34a'
              : CATS[c.catIdx]?.[2] ?? '#64748b';
          const size = selectedId === c.id ? 28 : 20;
          return (
            <button
              key={c.id}
              type="button"
              className="pin"
              style={{ left: `${p.x}%`, top: `${p.y}%`, width: size, height: size, margin: -size / 2, background: color }}
              aria-label={`${c.title} ${c.area}`}
              onClick={() => handleSelect(c)}
            />
          );
        })}
        {officers.map((off) => {
          const p = project({ lat: off.lat, lng: off.lng }, center);
          if (!p) return null;
          return (
            <div
              key={off.id}
              title={`${off.name} (${off.deptCode})`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, margin: -10 }}
              className="absolute w-5 h-5 rounded-md bg-[#0d1b1a] border-2 border-[#5eead4] text-[#5eead4] text-[9px] font-bold grid place-items-center shadow"
            >
              O
            </div>
          );
        })}
        <div className="me" />
      </div>
    );
  }

  return (
    <div className={`relative rounded-[22px] overflow-hidden w-full ${heightClass}`}>
      <Map
        defaultCenter={center}
        defaultZoom={12}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        disableDefaultUI={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        {issues.map((c) => {
          const pinBg = colorBySeverity
            ? SEV_PIN_COLORS[c.severityCode ?? 'P2'] ?? '#14b8a6'
            : bucketOf(c) === 'resolved'
              ? '#16a34a'
              : CATS[c.catIdx]?.[2] ?? '#64748b';
          return (
            <AdvancedMarker
              key={c.id}
              position={{ lat: c.lat, lng: c.lng }}
              onClick={() => handleSelect(c)}
              title={`${c.id} · ${c.title}`}
            >
              <Pin background={pinBg} borderColor="#ffffff" glyphColor="#ffffff" scale={selectedId === c.id ? 1.25 : 1} />
            </AdvancedMarker>
          );
        })}

        {officers.map((off) => (
          <AdvancedMarker key={off.id} position={{ lat: off.lat, lng: off.lng }} title={`${off.name} · ${off.deptCode}`}>
            <div className="px-2 py-1 rounded-lg bg-[#0d1b1a] text-[#5eead4] border border-[#14b8a6] text-[10px] font-bold shadow-md whitespace-nowrap">
              {off.name.split(' ')[0]} · {off.deptCode}
            </div>
          </AdvancedMarker>
        ))}

        {infoIssue && (
          <InfoWindow position={{ lat: infoIssue.lat, lng: infoIssue.lng }} onCloseClick={() => setInfoIssue(null)}>
            <div className="text-[#0f1f1d] p-1 max-w-[200px]">
              <div className="font-mono text-[10px] text-[#5b6e6b]">{infoIssue.id} · {infoIssue.severityCode ?? 'P2'}</div>
              <div className="font-bold text-xs mt-0.5">{infoIssue.title}</div>
              <div className="text-[11px] text-[#5b6e6b]">{infoIssue.area}</div>
              <div className="text-[11px] font-semibold text-[#0f766e] mt-1">{infoIssue.status} · {infoIssue.deptCode ?? 'KMC'}</div>
            </div>
          </InfoWindow>
        )}
      </Map>
    </div>
  );
};
