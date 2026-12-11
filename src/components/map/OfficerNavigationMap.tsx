import React, { useEffect, useRef, useState } from 'react';
import { AdvancedMarker, Map, Pin, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type { Complaint } from '../../data/types';
import type { LatLng } from '../../geo';
import { MAP_BG, distanceM } from '../../geo';
import { useOnlineStatus } from '../../lib/offline/useOnlineStatus';

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  steps: string[];
}

interface PolylineLike {
  setOptions: (opts: { strokeColor?: string; strokeWeight?: number }) => void;
  setMap: (map: unknown) => void;
}

interface ComputedRouteLike {
  distanceMeters?: number;
  durationMillis?: number;
  viewport?: unknown;
  legs?: Array<{ steps?: Array<{ instructions?: string }> }>;
  createPolylines: () => PolylineLike[];
}

interface RoutesLibraryLike {
  Route: {
    computeRoutes: (req: {
      origin: LatLng;
      destination: LatLng;
      intermediates?: Array<{ location: LatLng }>;
      travelMode: 'DRIVING';
      fields: string[];
    }) => Promise<{ routes?: ComputedRouteLike[] }>;
  };
}

function serializePt(p: LatLng): string {
  return `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
}

function RouteOverlay({
  origin,
  destination,
  intermediates,
  onSummary,
}: {
  origin: LatLng;
  destination: LatLng;
  intermediates: LatLng[];
  onSummary: (summary: RouteSummary | null, error: string | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as unknown as RoutesLibraryLike | null;
  const polylinesRef = useRef<PolylineLike[]>([]);
  const lastKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<{ routes?: ComputedRouteLike[] }> } | null>(null);
  const onSummaryRef = useRef(onSummary);

  useEffect(() => {
    onSummaryRef.current = onSummary;
  });

  const originKey = serializePt(origin);
  const destKey = serializePt(destination);
  const interKey = intermediates.map(serializePt).join('|');

  useEffect(() => {
    if (!routesLib || !map) return;

    const requestKey = `${originKey}->${interKey}->${destKey}`;
    if (lastKeyRef.current === requestKey) return;

    let cancelled = false;
    let activePromise: Promise<{ routes?: ComputedRouteLike[] }>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      const request = {
        origin,
        destination,
        ...(intermediates.length > 0 ? { intermediates: intermediates.map((location) => ({ location })) } : {}),
        travelMode: 'DRIVING' as const,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastKeyRef.current = requestKey;
        const primary = routes?.[0];
        if (!primary) {
          onSummaryRef.current(null, 'No route returned');
          return;
        }
        const created = primary.createPolylines();
        created.forEach((pl) => {
          pl.setOptions({ strokeColor: '#14b8a6', strokeWeight: 5 });
          pl.setMap(map);
        });
        polylinesRef.current = created;
        if (primary.viewport) {
          (map as unknown as { fitBounds: (b: unknown) => void }).fitBounds(primary.viewport);
        }

        const steps: string[] = [];
        const legs = primary.legs ?? [];
        for (const leg of legs) {
          for (const st of leg.steps ?? []) {
            if (st.instructions) steps.push(st.instructions);
          }
        }
        onSummaryRef.current(
          {
            distanceMeters: primary.distanceMeters ?? Math.round(distanceM(origin, destination)),
            durationMillis: primary.durationMillis ?? 600000,
            steps: steps.slice(0, 6),
          },
          null,
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastKeyRef.current = requestKey;
        const msg = err instanceof Error ? err.message : 'Unable to compute route';
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onSummaryRef.current(null, msg);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destKey, interKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

export const OfficerNavigationMap: React.FC<{
  officerPos: LatLng;
  targetIssue: Complaint;
  waypoints: Complaint[];
  mapsBlocked?: boolean;
}> = ({ officerPos, targetIssue, waypoints, mapsBlocked = false }) => {
  const isOnline = useOnlineStatus();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [summary, setSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  const straightDist = Math.round(distanceM(officerPos, { lat: targetIssue.lat, lng: targetIssue.lng }));
  const intermediates = waypoints
    .filter((w) => w.id !== targetIssue.id)
    .slice(0, 3)
    .map((w) => ({ lat: w.lat, lng: w.lng }));

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden h-[260px] border border-[#dce4e2] dark:border-[#1e3d39]">
        {!isOnline || !apiKey || mapsBlocked ? (
          <div className="w-full h-full relative" style={{ background: MAP_BG }}>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="bg-white/95 dark:bg-[#0f201e]/95 px-4 py-3 rounded-2xl border border-[#dce4e2] dark:border-[#1e3d39] text-center shadow">
                <div className="text-xs font-bold">Offline Turn-by-Turn Vector</div>
                <div className="font-mono text-sm font-bold text-[#0f766e] dark:text-[#5eead4] mt-1">
                  {(straightDist / 1000).toFixed(2)} km · {targetIssue.area}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <Map
            defaultCenter={officerPos}
            defaultZoom={13}
            mapId="DEMO_MAP_ID"
            gestureHandling="greedy"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <AdvancedMarker position={officerPos} title="Your Unit">
              <Pin background="#0d1b1a" borderColor="#5eead4" glyphColor="#5eead4" />
            </AdvancedMarker>
            <AdvancedMarker position={{ lat: targetIssue.lat, lng: targetIssue.lng }} title={targetIssue.title}>
              <Pin background="#e5484d" borderColor="#ffffff" glyphColor="#ffffff" scale={1.2} />
            </AdvancedMarker>
            {intermediates.map((wp, idx) => (
              <AdvancedMarker key={idx} position={wp} title={`Stop ${idx + 2}`}>
                <Pin background="#d97706" borderColor="#ffffff" glyphColor="#ffffff" scale={0.85} />
              </AdvancedMarker>
            ))}
            <RouteOverlay
              origin={officerPos}
              destination={{ lat: targetIssue.lat, lng: targetIssue.lng }}
              intermediates={intermediates}
              onSummary={(s, e) => {
                setSummary(s);
                setRouteError(e);
              }}
            />
          </Map>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-xl p-3 bg-white dark:bg-[#0f201e] border border-[#eef2f1] dark:border-[#1b3633]">
          <div className="text-[10px] font-mono uppercase text-[#5b6e6b] dark:text-[#93aba7]">Distance</div>
          <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
            {summary ? `${(summary.distanceMeters / 1000).toFixed(1)} km` : `${(straightDist / 1000).toFixed(1)} km`}
          </div>
        </div>
        <div className="rounded-xl p-3 bg-white dark:bg-[#0f201e] border border-[#eef2f1] dark:border-[#1b3633]">
          <div className="text-[10px] font-mono uppercase text-[#5b6e6b] dark:text-[#93aba7]">ETA</div>
          <div className="font-mono font-bold text-sm mt-0.5 tabular-nums">
            {summary ? `${Math.max(2, Math.round(summary.durationMillis / 60000))} min` : `${Math.max(4, Math.round(straightDist / 350))} min`}
          </div>
        </div>
        <div className="rounded-xl p-3 bg-white dark:bg-[#0f201e] border border-[#eef2f1] dark:border-[#1b3633]">
          <div className="text-[10px] font-mono uppercase text-[#5b6e6b] dark:text-[#93aba7]">Geofence</div>
          <div className={`font-bold text-sm mt-0.5 tabular-nums ${straightDist <= 50 ? 'text-[#16a34a]' : 'text-[#0f766e] dark:text-[#5eead4]'}`}>
            {straightDist <= 50 ? 'Arrived (<50m)' : `${straightDist} m`}
          </div>
        </div>
      </div>

      {summary && summary.steps.length > 0 && (
        <div className="rounded-2xl p-3 bg-white dark:bg-[#0f201e] border border-[#eef2f1] dark:border-[#1b3633] space-y-1.5">
          <div className="text-[10px] font-mono uppercase text-[#5b6e6b] dark:text-[#93aba7]">Turn-by-Turn Directions</div>
          {summary.steps.map((s, idx) => (
            <div key={idx} className="text-xs flex gap-2">
              <span className="font-mono text-[#0f766e] dark:text-[#5eead4] font-bold">{idx + 1}.</span>
              <span>{s}</span>
            </div>
          ))}
        </div>
      )}

      {routeError && (
        <div className="text-xs text-[#5b6e6b] dark:text-[#93aba7]">
          Using local distance vector ({routeError}).
        </div>
      )}
    </div>
  );
};
