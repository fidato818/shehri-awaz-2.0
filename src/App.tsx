import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AnimatePresence, motion } from 'motion/react';
import { Toaster, toast as sonnerToast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Globe,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  Plus,
  Share2,
  ShieldAlert,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { CATS, store as defaultStore, type ShehriStore } from './data/store';
import { bucketOf, needsVerdict, type Bucket, type Complaint, type PendingApprovalEntry, type Snapshot, type UserRole } from './data/types';
import { FALLBACK_POS, MAP_BG, distanceM, fmtCoords, getPosition, type LatLng } from './geo';
import { FAQS, makeT, type Key, type Tr } from './i18n';
import { LogoMark, TAB_ICONS } from './brand';
import { auth, onAuthStateChanged, signInWithGoogle, signOutFirebase, type User } from './lib/firebase/client';
import { useOnlineStatus } from './lib/offline/useOnlineStatus';
import { PWAInstallButton } from './components/pwa/PWAInstallButton';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { LiveCivicMap } from './components/map/LiveCivicMap';
import { OfficerDashboard } from './components/officer/OfficerDashboard';
import { SupervisorDashboard } from './components/supervisor/SupervisorDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ApprovalModal } from './components/governance/ApprovalModal';

type View = 'home' | 'complaints' | 'detail' | 'nearby' | 'alerts' | 'profile';
type Filter = 'all' | 'pending' | 'progress' | 'resolved';

const HERO_IMAGE = '/src/assets/images/hero_karachi_civic_1796996075231.jpg';
const ROAD_REPAIR_IMAGE = '/src/assets/images/issue_road_repair_1796996073819.jpg';
const STREETLIGHT_IMAGE = '/src/assets/images/issue_streetlight_grid_1796996075487.jpg';
const AYESHA_AVATAR = '/src/assets/images/citizen_avatar_ayesha_1796996074256.jpg';

const BUCKET_KEY: Record<Bucket, Key> = {
  pending: 'pending',
  progress: 'progress',
  resolved: 'resolved',
  reopened: 'reopenedSt',
};

const BUCKET_TEXT_COLOR: Record<Bucket, string> = {
  pending: 'text-[#b45309] dark:text-[#fbbf24]',
  progress: 'text-[#0f766e] dark:text-[#5eead4]',
  resolved: 'text-[#15803d] dark:text-[#4ade80]',
  reopened: 'text-[#dc2626] dark:text-[#f87171]',
};

function inFilter(c: Complaint, f: Filter) {
  const b = bucketOf(c);
  if (f === 'all') return true;
  if (f === 'progress') return b === 'progress' || b === 'reopened';
  return b === f;
}

function useStore(s: ShehriStore): Snapshot {
  const subscribe = useCallback((cb: () => void) => s.subscribe(cb), [s]);
  return useSyncExternalStore(subscribe, () => s.snapshot());
}

function StatusText({ c, t }: { c: Complaint; t: Tr }) {
  const b = bucketOf(c);
  return <span className={`font-semibold ${BUCKET_TEXT_COLOR[b]}`}>{t(BUCKET_KEY[b])}</span>;
}

function SafeImage({
  src,
  alt,
  fallbackLabel,
  className = '',
  dim = false,
}: {
  src?: string;
  alt: string;
  fallbackLabel: string;
  className?: string;
  dim?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`object-cover bg-[#eef2f1] dark:bg-[#162623] ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#eef2f1] to-[#e2e8e6] dark:from-[#162623] dark:to-[#101c1a] text-[#526461] dark:text-[#93aba7] text-xs font-mono text-center p-3 ${className}`}
      style={dim ? { opacity: 0.65 } : undefined}
    >
      <MapPin className="w-4 h-4 mb-1 opacity-60" />
      <span>{fallbackLabel}</span>
    </div>
  );
}

function ComplaintRow({ c, ur, t, onOpen }: { c: Complaint; ur: boolean; t: Tr; onOpen: (id: string) => void }) {
  return (
    <button
      onClick={() => onOpen(c.id)}
      className="w-full text-start p-4 sm:p-5 flex items-start gap-4 hover:bg-[#f7f9f8] dark:hover:bg-[#162623]/60 transition-colors"
    >
      <SafeImage
        src={c.beforePhoto}
        alt={ur ? c.titleUr : c.title}
        fallbackLabel={c.deptCode ?? 'KMC'}
        className="w-20 h-20 rounded-xl shrink-0 border border-[#e2e8e6] dark:border-[#1e3330]"
      />
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#526461] dark:text-[#93aba7]">
          <span className="font-mono tabular-nums">{c.id}</span>
          {c.severityCode && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[#0b1715] dark:text-[#ecf4f2]">{c.severityCode}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <StatusText c={c} t={t} />
          <span aria-hidden="true">·</span>
          <span>{ur ? c.dateUr : c.date}</span>
        </div>
        <h3 className="font-semibold text-base text-[#0b1715] dark:text-[#ecf4f2] mt-1 truncate">
          {ur ? c.titleUr : c.title}
        </h3>
        <div className="text-xs text-[#526461] dark:text-[#93aba7] mt-1 truncate">
          {CATS[c.catIdx]?.[ur ? 1 : 0]} · {ur ? c.areaUr : c.area} · {ur ? c.etaUr : c.eta}
        </div>
      </div>
    </button>
  );
}

interface ReportState {
  step: 0 | 1 | 2 | 3 | 4;
  photo: File | null;
  photoUrl: string;
  pos: LatLng | null;
  accuracy: number | null;
  cat: number;
  desc: string;
  dupOk: boolean;
  anon: boolean;
  busy: boolean;
  created: Complaint | null;
}

const CLOSED_REPORT: ReportState = {
  step: 0,
  photo: null,
  photoUrl: '',
  pos: null,
  accuracy: null,
  cat: -1,
  desc: '',
  dupOk: false,
  anon: false,
  busy: false,
  created: null,
};

export default function App({ store = defaultStore, now = new Date() }: { store?: ShehriStore; now?: Date }) {
  const snap = useStore(store);
  const isOnline = useOnlineStatus();
  const [ur, setUr] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('shehri-awaz-theme') === 'dark';
  });
  const [role, setRole] = useState<UserRole>('citizen');
  const [view, setView] = useState<View>('home');
  const [sel, setSel] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [pinId, setPinId] = useState('');
  const [faq, setFaq] = useState(-1);
  const [rep, setRep] = useState<ReportState>(CLOSED_REPORT);
  const [here, setHere] = useState<LatLng>(FALLBACK_POS);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [quickApproval, setQuickApproval] = useState<PendingApprovalEntry | null>(null);
  const [trackId, setTrackId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('track') ?? '';
  });

  const t = useMemo(() => makeT(ur), [ur]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('shehri-awaz-theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      setAuthUser(u);
    });
  }, []);

  useEffect(() => {
    let live = true;
    getPosition(4000).then(({ pos }) => live && setHere(pos));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view, sel, role]);

  const handleGoogleAuth = async () => {
    if (authUser) {
      await signOutFirebase();
      sonnerToast.info('Signed out');
      return;
    }
    try {
      const u = await signInWithGoogle();
      if (u) sonnerToast.success(`Signed in as ${u.displayName ?? u.email}`);
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : 'Google Sign-In cancelled or blocked');
    }
  };

  const mine = snap.complaints.filter((c) => c.mine);
  const others = snap.complaints.filter((c) => !c.mine);
  const verifyFirst = mine.find(needsVerdict);
  const nearbyCount = others.filter((c) => distanceM(c, here) <= 2000).length;
  const nearbySorted = [...others].sort((a, b) => distanceM(a, here) - distanceM(b, here));
  const pin = others.find((c) => c.id === pinId) ?? nearbySorted[0];
  const cur = snap.complaints.find((c) => c.id === sel);
  const trackedComplaint = trackId ? snap.complaints.find((c) => c.id === trackId) : undefined;
  const pendingApprovals = snap.pendingApprovals.filter((a) => a.status === 'pending');

  const notes = [
    ...snap.notifications.map((n) => ({
      key: n.id,
      id: n.issueId,
      title: ur ? n.titleUr : n.title,
      body: ur ? n.bodyUr : n.body,
      when: n.when,
      ch: n.channel,
      prio: 0,
    })),
    ...mine.flatMap((c) =>
      c.ups.slice(0, 2).map((u, j) => ({
        key: `${c.id}-${j}`,
        id: c.id,
        title: j === 0 && needsVerdict(c) ? t('isFixed') : ur ? c.titleUr : c.title,
        body: u[1][ur ? 1 : 0],
        when: u[0],
        ch: j % 2 ? 'App' : 'SMS',
        prio: (needsVerdict(c) ? 0 : 1) + j,
      })),
    ),
  ].sort((a, b) => a.prio - b.prio);

  const unread = snap.readAlerts ? 0 : Math.min(3, notes.length);

  const open = (id: string) => {
    setSel(id);
    setView('detail');
    setRole('citizen');
  };

  const startReport = () => setRep({ ...CLOSED_REPORT, step: 1, anon: snap.prefs.anon });

  const onPhoto = (file: File | undefined) => {
    if (!file) return;
    setRep((r) => ({ ...r, step: 2, photo: file, photoUrl: URL.createObjectURL(file), pos: null }));
    getPosition().then(({ pos, accuracy }) => setRep((r) => (r.step === 2 ? { ...r, pos, accuracy } : r)));
  };

  const dup =
    rep.step === 3 && rep.cat >= 0 && rep.pos
      ? others.find((c) => c.catIdx === rep.cat && bucketOf(c) !== 'resolved' && distanceM(c, rep.pos!) <= 300)
      : undefined;
  const showDup = !!dup && !rep.dupOk;
  const canSubmit = rep.cat >= 0 && !showDup && !rep.busy;

  const nearestArea = (p: LatLng) => {
    const best = [...snap.complaints].sort((a, b) => distanceM(a, p) - distanceM(b, p))[0];
    return best && distanceM(best, p) < 1500 ? best.area : fmtCoords(p);
  };

  const submit = async () => {
    if (!canSubmit || !rep.pos) return;
    setRep((r) => ({ ...r, busy: true }));
    try {
      const created = await store.createComplaint({
        catIdx: rep.cat,
        anon: rep.anon,
        photo: rep.photo,
        lat: rep.pos.lat,
        lng: rep.pos.lng,
        area: nearestArea(rep.pos),
        desc: rep.desc.trim(),
      });
      setRep((r) => ({ ...r, step: 4, busy: false, created }));
      if (!isOnline) {
        sonnerToast.info(t('savedOffline'));
      } else if (created.requiresApproval) {
        sonnerToast.warning(`${created.id}: P1 flagged for Supervisor approval`);
      } else {
        sonnerToast.success(`${created.id} routed to ${created.deptCode ?? created.dept}`);
      }
    } catch {
      setRep((r) => ({ ...r, busy: false }));
      sonnerToast.error(ur ? 'جمع نہیں ہو سکی۔ دوبارہ کوشش کریں۔' : 'Could not submit. Please try again.');
    }
  };

  const support = async (id: string) => {
    await store.addSupport(id);
    setRep(CLOSED_REPORT);
    sonnerToast.success(t('supportAdded'));
  };

  const shareTrackingLink = async (id: string) => {
    const url = `${window.location.origin}/?track=${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(url);
      sonnerToast.success(ur ? 'ٹریکنگ لنک کاپی ہو گیا' : 'Live tracking link copied');
    } catch {
      sonnerToast.info(`?track=${id}`);
    }
  };

  const count = (f: Filter) => mine.filter((c) => inFilter(c, f)).length;
  const stats: [Filter, Key, string][] = [
    ['all', 'total', 'text-[#0b1715] dark:text-[#ecf4f2]'],
    ['pending', 'pending', 'text-[#b45309] dark:text-[#fbbf24]'],
    ['progress', 'progress', 'text-[#0f766e] dark:text-[#5eead4]'],
    ['resolved', 'resolved', 'text-[#15803d] dark:text-[#4ade80]'],
  ];

  const citizenTabs: [keyof typeof TAB_ICONS, View, Key][] = [
    ['home', 'home', 'home'],
    ['complaints', 'complaints', 'complaints'],
    ['nearby', 'nearby', 'map'],
    ['alerts', 'alerts', 'alertsTab'],
    ['profile', 'profile', 'profile'],
  ];

  const today = now.toLocaleDateString(ur ? 'ur-PK' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const roleLinks: Array<{ id: UserRole; label: string }> = [
    { id: 'citizen', label: t('citizenNav') },
    { id: 'officer', label: t('officerNav') },
    { id: 'supervisor', label: t('supervisorNav') },
    { id: 'admin', label: t('adminNav') },
  ];

  return (
    <APIProvider
      apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''}
      language={ur ? 'ur' : 'en'}
      region="PK"
    >
      <div
        dir={ur ? 'rtl' : 'ltr'}
        lang={ur ? 'ur' : 'en'}
        data-ur={ur ? 'true' : undefined}
        className="min-h-screen flex flex-col bg-[#f7f9f8] dark:bg-[#091110] text-[#0b1715] dark:text-[#ecf4f2]"
      >
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: '#0d1b1a',
              color: '#ffffff',
              border: '1px solid #1e3330',
              borderRadius: '12px',
              fontSize: '13px',
              fontWeight: 600,
            },
          }}
        />

        {mapsQuotaExceeded && (
          <div
            role="alert"
            className="sticky top-0 z-50 w-full bg-amber-50 border-b border-amber-200 px-4 py-2 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              Google Maps Platform quota reached — offline vector maps active.
            </span>
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-900 whitespace-nowrap"
            >
              Quota &amp; Billing Help
            </a>
          </div>
        )}

        {/* Strict 3-Zone Top Bar Contract: Brand | 4 Single-line Nav Links | 1 Primary CTA */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white/95 dark:bg-[#101c1a]/95 backdrop-blur-md border-b border-[#e2e8e6] dark:border-[#1e3330]">
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
            {/* Zone 1: Single clean wordmark */}
            <button
              onClick={() => {
                setTrackId('');
                setRole('citizen');
                setView('home');
              }}
              className="flex items-center gap-2.5 text-start whitespace-nowrap shrink-0"
            >
              <LogoMark size={26} />
              <span className="font-display font-bold text-lg tracking-tight text-[#0b1715] dark:text-[#ecf4f2] whitespace-nowrap shrink-0">
                Shehri Awaz
              </span>
            </button>

            {/* Zone 2: Clean single-line typography role navigation */}
            <nav aria-label="Primary Role Navigation" className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
              {roleLinks.map((rl) => {
                const active = role === rl.id && !trackId;
                return (
                  <button
                    key={rl.id}
                    onClick={() => {
                      setTrackId('');
                      setRole(rl.id);
                    }}
                    className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                      active
                        ? 'text-[#0b1715] dark:text-white border-[#0f766e] dark:border-[#14b8a6] font-semibold'
                        : 'text-[#526461] dark:text-[#93aba7] border-transparent hover:text-[#0b1715] dark:hover:text-white'
                    }`}
                  >
                    {rl.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 primary action */}
            <div className="flex items-center shrink-0">
              <button
                onClick={startReport}
                className="px-4 py-2 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[38px] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{ur ? 'نیا مسئلہ' : 'Report Issue'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Secondary Workspace Toolbar (outside <header> per Top Bar Contract) */}
        {!trackId && (
          <div className="border-b border-[#e2e8e6] dark:border-[#1e3330] bg-[#f1f5f4]/70 dark:bg-[#0d1816]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
              {role === 'citizen' ? (
                <nav aria-label="Citizen Sections" className="hidden md:flex items-center gap-5">
                  {citizenTabs.map(([, vKey, labelKey]) => {
                    const active = view === vKey || (vKey === 'complaints' && view === 'detail');
                    return (
                      <button
                        key={vKey}
                        onClick={() => setView(vKey)}
                        className={`text-xs font-medium py-1 whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'text-[#0f766e] dark:text-[#5eead4] font-semibold underline underline-offset-4'
                            : 'text-[#526461] dark:text-[#93aba7] hover:text-[#0b1715] dark:hover:text-white'
                        }`}
                      >
                        {t(labelKey)}
                        {vKey === 'alerts' && unread > 0 && (
                          <span className="ml-1.5 font-mono text-[11px] text-[#dc2626] dark:text-[#f87171]">({unread})</span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              ) : (
                <div className="text-xs text-[#526461] dark:text-[#93aba7]">
                  {role === 'officer'
                    ? 'Field Officer Dispatch Workspace'
                    : role === 'supervisor'
                      ? 'Municipal Supervisor Review Queue'
                      : 'Karachi Operations Command'}
                </div>
              )}

              <div className="flex items-center gap-2 ml-auto flex-wrap">
                <OfflineIndicator pendingCount={snap.pendingSyncCount} isSyncing={snap.isSyncing} ur={ur} />
                <PWAInstallButton />
                {pendingApprovals.length > 0 && (
                  <button
                    onClick={() => setQuickApproval(pendingApprovals[0])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dc2626]/40 text-[#dc2626] dark:text-[#f87171] text-xs font-semibold hover:bg-[#dc2626]/5 whitespace-nowrap"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{pendingApprovals.length} Approval Pending</span>
                  </button>
                )}
                <button
                  onClick={() => setUr((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d5dedb] dark:border-[#253e3a] bg-white dark:bg-[#101c1a] text-xs font-medium whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#5eead4]" />
                  <span>{ur ? 'English' : 'اردو'}</span>
                </button>
                <button
                  onClick={() => setDark((d) => !d)}
                  aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d5dedb] dark:border-[#253e3a] bg-white dark:bg-[#101c1a] text-xs font-medium whitespace-nowrap"
                >
                  {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{dark ? 'Light' : 'Dark'}</span>
                </button>
                <button
                  onClick={() => void handleGoogleAuth()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d5dedb] dark:border-[#253e3a] bg-white dark:bg-[#101c1a] text-xs font-semibold text-[#0f766e] dark:text-[#5eead4] whitespace-nowrap"
                >
                  {authUser ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
                  <span>{authUser ? authUser.displayName?.split(' ')[0] ?? 'Sign Out' : 'Sign In'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Canvas */}
        <main className="flex-1 pb-20 md:pb-12">
          {trackId ? (
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
              <div className="flex items-center justify-between border-b border-[#e2e8e6] dark:border-[#1e3330] pb-4">
                <div>
                  <div className="text-xs font-medium text-[#0f766e] dark:text-[#5eead4]">Public Tracking View</div>
                  <h1 className="font-display text-2xl font-bold mt-0.5">Live Complaint Status</h1>
                </div>
                <button
                  onClick={() => {
                    setTrackId('');
                    window.history.replaceState({}, '', window.location.pathname);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] text-xs font-semibold whitespace-nowrap"
                >
                  Open Full Portal
                </button>
              </div>

              {trackedComplaint ? (
                <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-6 space-y-6">
                  <LiveCivicMap
                    issues={[trackedComplaint]}
                    center={{ lat: trackedComplaint.lat, lng: trackedComplaint.lng }}
                    selectedId={trackedComplaint.id}
                    heightClass="h-[240px]"
                    mapsBlocked={mapsQuotaExceeded}
                  />
                  <Detail
                    c={trackedComplaint}
                    ur={ur}
                    t={t}
                    store={store}
                    readOnly
                    onShare={() => void shareTrackingLink(trackedComplaint.id)}
                  />
                </div>
              ) : (
                <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-10 text-center">
                  <div className="font-display font-bold text-xl">Ticket {trackId} not found</div>
                  <p className="text-sm text-[#526461] dark:text-[#93aba7] mt-1">
                    Verify the tracking ID or return to the main citizen portal.
                  </p>
                </div>
              )}
            </div>
          ) : role === 'officer' ? (
            <OfficerDashboard complaints={snap.complaints} store={store} mapsBlocked={mapsQuotaExceeded} />
          ) : role === 'supervisor' ? (
            <SupervisorDashboard complaints={snap.complaints} approvals={snap.pendingApprovals} store={store} />
          ) : role === 'admin' ? (
            <AdminDashboard
              complaints={snap.complaints}
              auditLogs={snap.auditLogs}
              approvals={snap.pendingApprovals}
              agentConfig={snap.agentConfig}
              officers={snap.officers}
              users={snap.users}
              store={store}
              mapsBlocked={mapsQuotaExceeded}
            />
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={view + (view === 'detail' ? sel : '')}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="max-w-7xl mx-auto px-4 sm:px-6"
              >
                {view === 'home' && (
                  <div className="py-8 space-y-10">
                    {/* 2-Column Editorial Hero Split */}
                    <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                      <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                        <div className="text-xs font-medium text-[#0f766e] dark:text-[#5eead4]">
                          Karachi Civic Network · {today}
                        </div>
                        <h1
                          className="font-display font-bold tracking-tight text-[#0b1715] dark:text-[#ecf4f2]"
                          style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.35rem)', lineHeight: 1.1, textWrap: 'balance' }}
                        >
                          {ur ? 'آپ کے محلے کی آواز، براہِ راست نقشے پر۔' : 'Report neighborhood issues in three taps. Confirm the fix yourself.'}
                        </h1>
                        <p className="text-base text-[#526461] dark:text-[#93aba7] max-w-xl leading-relaxed">
                          {ur
                            ? 'تصویر، جی پی ایس اور زمرہ منتخب کریں۔ اے آئی خودکار درجہ بندی اور متعلقہ ادارے کو ترسیل کرتا ہے۔'
                            : 'Capture a photo and GPS pin with zero required typing. AI routes your ticket to the right Karachi agency, and only your confirmation closes it.'}
                        </p>

                        <div className="flex flex-wrap items-center gap-4 pt-1">
                          <button
                            onClick={startReport}
                            className="px-6 py-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white font-semibold text-sm inline-flex items-center gap-2 min-h-[48px] transition-colors whitespace-nowrap"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{t('report')}</span>
                          </button>
                          <button
                            onClick={() => setView('nearby')}
                            className="px-4 py-3 text-sm font-semibold text-[#0b1715] dark:text-[#ecf4f2] hover:text-[#0f766e] dark:hover:text-[#5eead4] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                          >
                            <span>{t('nearby')}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-xs text-[#526461] dark:text-[#93aba7]">
                          {!isOnline ? t('savedOffline') : snap.isSyncing ? t('syncingNow') : t('offline')}
                        </p>
                      </div>

                      <div className="lg:col-span-6 relative rounded-2xl overflow-hidden min-h-[260px] lg:min-h-[340px] border border-[#e2e8e6] dark:border-[#1e3330]">
                        <SafeImage
                          src={HERO_IMAGE}
                          alt="Karachi urban boulevard at golden hour"
                          fallbackLabel="Karachi Civic Operations"
                          className="w-full h-full lg:h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-6">
                          <div className="text-xs font-mono text-[#5eead4]">
                            Gulshan-e-Iqbal · DHA · Clifton · Saddar
                          </div>
                          <div className="text-white font-display font-bold text-xl mt-1">
                            {ur ? 'کراچی کے پانچوں شہری اداروں سے منسلک' : 'Connected to KMC, KWSB, K-Electric, NHA & Cantonment'}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Full-Width 4-Column Metric Row */}
                    <section className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#e2e8e6] dark:divide-[#1e3330]">
                      {stats.map(([f, k, colorClass]) => (
                        <button
                          key={f}
                          onClick={() => {
                            setFilter(f);
                            setView('complaints');
                          }}
                          className="p-5 sm:p-6 text-start hover:bg-[#f7f9f8] dark:hover:bg-[#162623]/60 transition-colors"
                        >
                          <div className="text-xs font-medium text-[#526461] dark:text-[#93aba7]">{t(k)}</div>
                          <div className={`font-display font-bold font-mono text-3xl mt-1.5 tabular-nums ${colorClass}`}>
                            {count(f)}
                          </div>
                        </button>
                      ))}
                    </section>

                    {/* Citizen Verification Prompt (if waiting) */}
                    {verifyFirst && (
                      <section className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#d97706]/50 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">
                            {t('vb')}
                          </div>
                          <div className="font-display font-bold text-lg mt-0.5">
                            {ur ? verifyFirst.titleUr : verifyFirst.title} — {ur ? verifyFirst.areaUr : verifyFirst.area}
                          </div>
                        </div>
                        <button
                          onClick={() => open(verifyFirst.id)}
                          className="px-5 py-2.5 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px]"
                        >
                          {t('review')}
                        </button>
                      </section>
                    )}

                    {/* Main 2-Column Operational Workspace */}
                    <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                      <div className="lg:col-span-7 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="font-display font-bold text-xl">{t('mine')}</h2>
                          <button
                            onClick={() => setView('complaints')}
                            className="text-xs font-semibold text-[#0f766e] dark:text-[#5eead4] hover:underline"
                          >
                            {t('seeAll')} →
                          </button>
                        </div>

                        <div className="bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] rounded-2xl divide-y divide-[#e2e8e6] dark:divide-[#1e3330] overflow-hidden">
                          {mine.slice(0, 4).map((c) => (
                            <ComplaintRow key={c.id} c={c} ur={ur} t={t} onOpen={open} />
                          ))}
                        </div>
                      </div>

                      <div className="lg:col-span-5 space-y-6">
                        <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-5 space-y-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <h2 className="font-display font-bold text-lg">{t('nearby')}</h2>
                              <p className="text-xs text-[#526461] dark:text-[#93aba7]">
                                {ur ? `2 کلومیٹر میں ${nearbyCount} مسائل` : `${nearbyCount} active reports within 2 km`}
                              </p>
                            </div>
                            <button
                              onClick={() => setView('nearby')}
                              className="text-xs font-semibold text-[#0f766e] dark:text-[#5eead4] hover:underline whitespace-nowrap"
                            >
                              {t('openMap')} →
                            </button>
                          </div>

                          <LiveCivicMap
                            issues={others}
                            center={here}
                            onSelectIssue={(id) => {
                              setPinId(id);
                              setView('nearby');
                            }}
                            heightClass="h-[260px]"
                            mapsBlocked={mapsQuotaExceeded}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330]">
                            <SafeImage
                              src={ROAD_REPAIR_IMAGE}
                              alt="Municipal crew inspecting repaired drainage grate"
                              fallbackLabel="Road Maintenance"
                              className="w-full h-28 object-cover"
                            />
                            <div className="p-3.5">
                              <div className="text-xs font-semibold">Drainage &amp; Road Crew</div>
                              <div className="text-[11px] text-[#526461] dark:text-[#93aba7] mt-0.5">
                                Before/after visual proof
                              </div>
                            </div>
                          </div>

                          <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330]">
                            <SafeImage
                              src={STREETLIGHT_IMAGE}
                              alt="Restored coastal LED streetlights at dusk"
                              fallbackLabel="Streetlight Grid"
                              className="w-full h-28 object-cover"
                            />
                            <div className="p-3.5">
                              <div className="text-xs font-semibold">Lighting &amp; Grid</div>
                              <div className="text-[11px] text-[#526461] dark:text-[#93aba7] mt-0.5">
                                50m arrival geofence
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {view === 'complaints' && (
                  <div className="py-8 space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#e2e8e6] dark:border-[#1e3330]">
                      <div>
                        <p className="text-xs font-medium text-[#0f766e] dark:text-[#5eead4]">Resident History</p>
                        <h1 className="font-display text-3xl font-bold tracking-tight mt-1">{t('mine')}</h1>
                      </div>

                      <div className="flex items-center gap-1 p-1 bg-[#eef2f1] dark:bg-[#162623] rounded-xl overflow-x-auto" role="tablist">
                        {stats.map(([f, k]) => (
                          <button
                            key={f}
                            role="tab"
                            aria-selected={filter === f}
                            onClick={() => setFilter(f)}
                            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-colors ${
                              filter === f
                                ? 'bg-white dark:bg-[#101c1a] text-[#0b1715] dark:text-white shadow-sm'
                                : 'text-[#526461] dark:text-[#93aba7] hover:text-[#0b1715] dark:hover:text-white'
                            }`}
                          >
                            {t(k)} <span className="font-mono tabular-nums ml-1">({count(f)})</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {count(filter) === 0 ? (
                      <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-12 text-center space-y-3">
                        <div className="font-display font-bold text-lg">{t('emptyH')}</div>
                        <p className="text-sm text-[#526461] dark:text-[#93aba7]">{t('emptyP')}</p>
                        <button
                          onClick={startReport}
                          className="px-5 py-2.5 rounded-xl bg-[#0f766e] text-white text-xs font-semibold"
                        >
                          {t('report')}
                        </button>
                      </div>
                    ) : (
                      <div className="bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] rounded-2xl divide-y divide-[#e2e8e6] dark:divide-[#1e3330] overflow-hidden">
                        {mine
                          .filter((c) => inFilter(c, filter))
                          .map((c) => (
                            <ComplaintRow key={c.id} c={c} ur={ur} t={t} onOpen={open} />
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {view === 'detail' && cur && (
                  <div className="py-8">
                    <Detail
                      c={cur}
                      ur={ur}
                      t={t}
                      store={store}
                      onBack={() => setView(cur.mine ? 'complaints' : 'nearby')}
                      onShare={() => void shareTrackingLink(cur.id)}
                    />
                  </div>
                )}

                {view === 'nearby' && (
                  <div className="py-8 space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#e2e8e6] dark:border-[#1e3330]">
                      <div>
                        <p className="text-xs font-medium text-[#0f766e] dark:text-[#5eead4]">{t('nearbySub')}</p>
                        <h1 className="font-display text-3xl font-bold tracking-tight mt-1">{t('nearby')}</h1>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-[#526461] dark:text-[#93aba7]">
                        {[0, 1, 2, 3].map((i) => (
                          <span key={i} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: CATS[i][2] }} />
                            <span>{CATS[i][ur ? 1 : 0]}</span>
                          </span>
                        ))}
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="w-2.5 h-2.5 rounded-full inline-block bg-[#16a34a]" />
                          <span>{t('resolved')}</span>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      <div className="lg:col-span-8">
                        <LiveCivicMap
                          issues={others}
                          center={here}
                          selectedId={pin?.id}
                          onSelectIssue={setPinId}
                          heightClass="h-[460px]"
                          mapsBlocked={mapsQuotaExceeded}
                        />
                      </div>

                      <div className="lg:col-span-4 space-y-4">
                        {pin && (
                          <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-6 space-y-4">
                            <div className="flex items-center justify-between text-xs text-[#526461] dark:text-[#93aba7]">
                              <span className="font-mono tabular-nums">{pin.id}</span>
                              {bucketOf(pin) === 'resolved' ? (
                                <StatusText c={pin} t={t} />
                              ) : (
                                <span className="font-semibold text-[#b45309] dark:text-[#fbbf24]">
                                  {t('alreadyReported')}
                                </span>
                              )}
                            </div>
                            <div>
                              <h2 className="font-display font-bold text-xl">{CATS[pin.catIdx]?.[ur ? 1 : 0]}</h2>
                              <p className="text-sm text-[#526461] dark:text-[#93aba7] mt-0.5">{ur ? pin.areaUr : pin.area}</p>
                            </div>
                            <div className="text-xs text-[#526461] dark:text-[#93aba7] font-mono tabular-nums">
                              {ur ? `${pin.supporters} رہائشی متاثر · ${pin.deptUr}` : `${pin.supporters} residents affected · ${pin.dept}`}
                              <br />
                              {Math.round(distanceM(pin, here)).toLocaleString()} m away
                            </div>

                            {bucketOf(pin) !== 'resolved' &&
                              (pin.supportedByMe ? (
                                <div className="text-sm font-semibold text-[#15803d] dark:text-[#4ade80] flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>{t('supported')}</span>
                                </div>
                              ) : (
                                <div className="space-y-2 pt-1">
                                  <button
                                    onClick={() => void support(pin.id)}
                                    className="w-full py-3 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] text-sm font-semibold min-h-[44px]"
                                  >
                                    {t('support')}
                                  </button>
                                  <p className="text-xs text-[#526461] dark:text-[#93aba7] text-center">{t('noDup')}</p>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {view === 'alerts' && (
                  <div className="py-8 max-w-3xl space-y-6">
                    <div className="flex items-end justify-between pb-5 border-b border-[#e2e8e6] dark:border-[#1e3330]">
                      <div>
                        <p className="text-xs font-medium text-[#0f766e] dark:text-[#5eead4]">Activity Stream</p>
                        <h1 className="font-display text-3xl font-bold tracking-tight mt-1">{t('alerts')}</h1>
                      </div>
                      <button
                        onClick={() => store.markAlertsRead()}
                        className="text-xs font-semibold text-[#0f766e] dark:text-[#5eead4] hover:underline"
                      >
                        {t('markRead')}
                      </button>
                    </div>

                    {notes.length === 0 ? (
                      <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-10 text-center text-sm text-[#526461] dark:text-[#93aba7]">
                        {t('noAlerts')}
                      </div>
                    ) : (
                      <div className="bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] rounded-2xl divide-y divide-[#e2e8e6] dark:divide-[#1e3330] overflow-hidden">
                        {notes.map((n, j) => {
                          const isUnread = j < unread;
                          return (
                            <button
                              key={n.key}
                              onClick={() => open(n.id)}
                              className={`w-full text-start p-5 transition-colors hover:bg-[#f7f9f8] dark:hover:bg-[#162623]/60 ${
                                isUnread ? 'bg-[#eef8f6]/70 dark:bg-[#122c28]/50' : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs text-[#526461] dark:text-[#93aba7] font-mono tabular-nums">
                                <span>
                                  {n.ch} · {n.when}
                                </span>
                                {isUnread && <span className="font-sans font-semibold text-[#0f766e] dark:text-[#5eead4]">Unread</span>}
                              </div>
                              <div className="font-semibold text-base mt-1">{n.title}</div>
                              <div className="text-xs text-[#526461] dark:text-[#93aba7] mt-1">{n.body}</div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {view === 'profile' && (
                  <div className="py-8 max-w-4xl space-y-8">
                    <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-6 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <SafeImage
                          src={authUser?.photoURL ?? AYESHA_AVATAR}
                          alt={authUser?.displayName ?? 'Ayesha Khan'}
                          fallbackLabel="AK"
                          className="w-16 h-16 rounded-full border border-[#e2e8e6] dark:border-[#1e3330]"
                        />
                        <div>
                          <h1 className="font-display text-2xl font-bold">{authUser?.displayName ?? 'Ayesha Khan'}</h1>
                          <div className="text-sm text-[#526461] dark:text-[#93aba7]">
                            {authUser?.email ?? '0321-•••4410 · Gulshan-e-Iqbal, Karachi'}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => void handleGoogleAuth()}
                        className="px-4 py-2.5 rounded-xl border border-[#d5dedb] dark:border-[#253e3a] text-xs font-semibold hover:bg-[#f7f9f8] dark:hover:bg-[#162623] transition-colors"
                      >
                        {authUser ? 'Sign Out' : 'Sign in with Google'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] divide-y divide-[#e2e8e6] dark:divide-[#1e3330]">
                        <h2 className="font-display font-bold text-lg p-5">Notification &amp; Privacy</h2>
                        {(
                          [
                            ['notif', 'pushT', 'pushD'],
                            ['sms', 'smsT', 'smsD'],
                            ['anon', 'anonT', 'anonD'],
                          ] as const
                        ).map(([k, a, b]) => (
                          <button
                            key={k}
                            role="switch"
                            aria-checked={snap.prefs[k]}
                            onClick={() => store.togglePref(k)}
                            className="w-full text-start p-5 flex items-center justify-between gap-4"
                          >
                            <div>
                              <div className="font-semibold text-sm">{t(a)}</div>
                              <div className="text-xs text-[#526461] dark:text-[#93aba7] mt-0.5">{t(b)}</div>
                            </div>
                            <span className={`sw ${snap.prefs[k] ? 'on' : ''}`}>
                              <span className="kn" />
                            </span>
                          </button>
                        ))}
                      </div>

                      <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-5 space-y-2">
                        <h2 className="font-display font-bold text-lg pb-2">{t('help')}</h2>
                        <div className="divide-y divide-[#e2e8e6] dark:divide-[#1e3330]">
                          {FAQS.map(([q, a], j) => (
                            <button
                              key={j}
                              aria-expanded={faq === j}
                              onClick={() => setFaq(faq === j ? -1 : j)}
                              className="w-full text-start py-3.5"
                            >
                              <div className="flex items-center justify-between gap-2 font-semibold text-sm">
                                <span>{q[ur ? 1 : 0]}</span>
                                <span className="font-mono text-[#0f766e] dark:text-[#5eead4]">{faq === j ? '−' : '+'}</span>
                              </div>
                              {faq === j && (
                                <div className="text-xs text-[#526461] dark:text-[#93aba7] mt-2 leading-relaxed">
                                  {a[ur ? 1 : 0]}
                                </div>
                              )}
                            </button>
                          ))}
                        </div>
                        <div className="mt-3 p-3.5 rounded-xl bg-[#f1f5f4] dark:bg-[#162623] text-xs font-semibold text-[#0f766e] dark:text-[#5eead4]">
                          {t('helpline')}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>

        {/* Quiet Editorial Footer (No telemetry tickers or fake system bars) */}
        <footer className="border-t border-[#e2e8e6] dark:border-[#1e3330] bg-white dark:bg-[#101c1a] py-6 pb-20 md:pb-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#526461] dark:text-[#93aba7]">
            <div className="flex items-center gap-3">
              <span className="font-display font-bold text-sm text-[#0b1715] dark:text-[#ecf4f2]">Shehri Awaz</span>
              <span>·</span>
              <span>Karachi Civic Reporting &amp; Verification</span>
            </div>
            <div className="flex items-center gap-5">
              <span>{t('helpline')}</span>
              <button onClick={() => setUr((prev) => !prev)} className="font-semibold text-[#0f766e] dark:text-[#5eead4]">
                {ur ? 'English' : 'اردو'}
              </button>
            </div>
          </div>
        </footer>

        {/* Mobile Bottom Tab Bar (Compact <= 56px height to stay within 15% mobile sticky cap) */}
        {!trackId && role === 'citizen' && (
          <nav
            aria-label="Citizen Mobile Navigation"
            className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 dark:bg-[#101c1a]/95 backdrop-blur-md border-t border-[#e2e8e6] dark:border-[#1e3330] grid grid-cols-5 items-center"
          >
            {citizenTabs.map(([iconKey, vKey, labelKey]) => {
              const active = view === vKey || (vKey === 'complaints' && view === 'detail');
              return (
                <button
                  key={vKey}
                  onClick={() => setView(vKey)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center h-full text-[11px] ${
                    active ? 'text-[#0f766e] dark:text-[#5eead4] font-semibold' : 'text-[#526461] dark:text-[#93aba7]'
                  }`}
                >
                  <span className="leading-none">{TAB_ICONS[iconKey]}</span>
                  <span className="mt-0.5 truncate max-w-[60px]">{t(labelKey)}</span>
                  {vKey === 'alerts' && unread > 0 && (
                    <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-[#dc2626]" />
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* 4-Step Civic Report Modal / Bottom Sheet */}
        <AnimatePresence>
          {rep.step > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm sm:p-4"
              onClick={(e) => e.target === e.currentTarget && setRep(CLOSED_REPORT)}
            >
              <motion.div
                initial={{ y: 36, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 24, opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="sheet-title"
                className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#101c1a] text-[#0b1715] dark:text-[#ecf4f2] border border-[#e2e8e6] dark:border-[#1e3330] shadow-xl p-6 max-h-[92vh] overflow-y-auto"
              >
                <div className="flex items-center justify-between pb-4 border-b border-[#e2e8e6] dark:border-[#1e3330]">
                  <h2 id="sheet-title" className="font-display font-bold text-xl">
                    {t(rep.step === 1 ? 'addPhoto' : rep.step === 2 ? 'confirmLoc' : rep.step === 3 ? 'whatProblem' : 'submitted')}
                  </h2>
                  <button
                    onClick={() => setRep(CLOSED_REPORT)}
                    aria-label={t('close')}
                    className="w-9 h-9 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 grid place-items-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {rep.step < 4 && (
                  <div className="flex gap-2 my-4">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className={`flex-1 h-1 rounded-full ${rep.step >= n ? 'bg-[#0f766e] dark:bg-[#14b8a6]' : 'bg-[#e2e8e6] dark:bg-[#1e3330]'}`}
                      />
                    ))}
                  </div>
                )}

                {rep.step === 1 && (
                  <div className="space-y-4">
                    <div className="border-2 border-dashed border-[#8fc9c2] dark:border-[#1e4d47] bg-[#eef8f6] dark:bg-[#132926] rounded-2xl p-8 text-center space-y-4">
                      <Camera className="w-8 h-8 mx-auto text-[#0f766e] dark:text-[#5eead4]" />
                      <div className="font-semibold text-base">{t('takePhoto')}</div>
                      <div className="flex flex-wrap justify-center gap-3">
                        <label className="px-5 py-2.5 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer min-h-[44px]">
                          <Camera className="w-4 h-4" />
                          <span>{t('camera')}</span>
                          <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
                        </label>
                        <label className="px-5 py-2.5 rounded-xl bg-white dark:bg-[#101c1a] border border-[#d5dedb] dark:border-[#253e3a] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer min-h-[44px]">
                          <Upload className="w-4 h-4" />
                          <span>{t('gallery')}</span>
                          <input type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
                        </label>
                      </div>
                    </div>
                    <p className="text-xs text-center text-[#526461] dark:text-[#93aba7]">{t('minType')}</p>
                  </div>
                )}

                {rep.step === 2 && (
                  <div className="space-y-4">
                    <div className="relative h-44 rounded-xl overflow-hidden border border-[#e2e8e6] dark:border-[#1e3330]" style={{ background: MAP_BG }}>
                      {rep.photoUrl && (
                        <img
                          src={rep.photoUrl}
                          alt="Captured issue"
                          className="absolute top-3 right-3 w-16 h-16 rounded-xl object-cover border-2 border-white shadow"
                        />
                      )}
                      <div className="me big-me" />
                    </div>
                    {rep.pos ? (
                      <div className="space-y-3">
                        <div>
                          <div className="font-semibold text-base">{nearestArea(rep.pos)}</div>
                          <div className="font-mono text-xs text-[#526461] dark:text-[#93aba7] mt-0.5 tabular-nums">
                            {fmtCoords(rep.pos)}
                            {rep.accuracy != null && ` · ±${Math.round(rep.accuracy)} m`}
                          </div>
                          <div className={`text-xs font-semibold mt-1 ${rep.accuracy != null ? 'text-[#15803d]' : 'text-[#b45309]'}`}>
                            {rep.accuracy != null ? `✓ ${t('gpsOk')}` : t('gpsApprox')}
                          </div>
                        </div>
                        <button
                          onClick={() => setRep((r) => ({ ...r, step: 3 }))}
                          className="w-full py-3 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] font-semibold text-sm min-h-[46px]"
                        >
                          {t('confirmLoc')}
                        </button>
                      </div>
                    ) : (
                      <div className="text-sm text-[#526461] dark:text-[#93aba7]">{t('locating')}</div>
                    )}
                  </div>
                )}

                {rep.step === 3 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2.5">
                      {CATS.map((c, j) => {
                        const active = rep.cat === j;
                        return (
                          <button
                            key={j}
                            aria-pressed={active}
                            onClick={() => setRep((r) => ({ ...r, cat: j, dupOk: false }))}
                            className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl text-sm font-semibold text-start border transition-colors min-h-[48px] ${
                              active
                                ? 'bg-[#e0f2ef] dark:bg-[#143531] border-[#0f766e] dark:border-[#14b8a6]'
                                : 'bg-[#f7f9f8] dark:bg-[#162623] border-[#e2e8e6] dark:border-[#1e3330]'
                            }`}
                          >
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c[2] }} />
                            <span className="truncate">{c[ur ? 1 : 0]}</span>
                          </button>
                        );
                      })}
                    </div>

                    <textarea
                      rows={2}
                      value={rep.desc}
                      onChange={(e) => setRep((r) => ({ ...r, desc: e.target.value }))}
                      placeholder={t('describeOptional')}
                      className="w-full rounded-xl bg-[#f7f9f8] dark:bg-[#162623] border border-[#e2e8e6] dark:border-[#1e3330] px-3.5 py-2.5 text-sm resize-none"
                    />

                    {showDup && dup && (
                      <div className="rounded-xl p-4 bg-[#fef3c7] dark:bg-[#33240a] text-[#78350f] dark:text-[#fde68a] text-xs space-y-3">
                        <div>
                          <div className="font-bold text-sm">{t('dupH')}</div>
                          <div className="font-mono mt-0.5 tabular-nums">
                            {dup.id} · {Math.round(distanceM(dup, rep.pos!))} m ·{' '}
                            {ur ? `${dup.supporters} رہائشی` : `${dup.supporters} residents`}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => void support(dup.id)}
                            className="px-4 py-2 rounded-lg bg-[#0d1b1a] text-white text-xs font-semibold"
                          >
                            {t('addSupport')}
                          </button>
                          <button
                            onClick={() => setRep((r) => ({ ...r, dupOk: true }))}
                            className="px-4 py-2 rounded-lg bg-white dark:bg-[#101c1a] text-[#0b1715] dark:text-white border border-[#d5dedb] text-xs font-semibold"
                          >
                            {t('reportAnyway')}
                          </button>
                        </div>
                      </div>
                    )}

                    <button
                      role="checkbox"
                      aria-checked={rep.anon}
                      onClick={() => setRep((r) => ({ ...r, anon: !r.anon }))}
                      className="flex items-center gap-2.5 py-1 text-sm font-medium"
                    >
                      <span
                        className={`w-5 h-5 rounded-md grid place-items-center border ${
                          rep.anon ? 'bg-[#0f766e] border-[#0f766e] text-white' : 'border-[#d5dedb] dark:border-[#253e3a]'
                        }`}
                      >
                        {rep.anon && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span>{t('anonymous')}</span>
                    </button>

                    <button
                      disabled={!canSubmit}
                      onClick={() => void submit()}
                      className="w-full py-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] disabled:bg-[#c9d3d1] disabled:text-[#526461] text-white font-semibold text-sm min-h-[48px] transition-colors"
                    >
                      {rep.busy ? t('submitting') : t('submit')}
                    </button>
                  </div>
                )}

                {rep.step === 4 && rep.created && (
                  <div className="pt-4 text-center space-y-4">
                    <div className="w-14 h-14 rounded-full bg-[#e2f5e9] text-[#15803d] grid place-items-center mx-auto">
                      <CheckCircle2 className="w-7 h-7" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-2xl">{t('received')}</h3>
                      <p className="text-xs text-[#526461] dark:text-[#93aba7] mt-1">{t('saveId')}</p>
                    </div>
                    <div className="inline-block font-mono text-lg font-semibold bg-[#f1f5f4] dark:bg-[#162623] px-4 py-2 rounded-xl tabular-nums">
                      {rep.created.id}
                    </div>
                    <div className="rounded-xl p-4 bg-[#f7f9f8] dark:bg-[#162623] text-start text-xs space-y-1">
                      <div className="font-semibold">{t('routed')}</div>
                      <div className="text-[#526461] dark:text-[#93aba7]">
                        {ur ? rep.created.deptUr : rep.created.dept} · {rep.created.severityCode ?? 'P2'} · {t('etaThree')}
                      </div>
                      {!isOnline && <div className="font-semibold text-[#b45309]">{t('savedOffline')}</div>}
                      {rep.created.requiresApproval && (
                        <div className="font-semibold text-[#dc2626]">
                          {t('hitlRequired')} ({rep.created.severityCode})
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col gap-2">
                      <button
                        onClick={() => {
                          open(rep.created!.id);
                          setRep(CLOSED_REPORT);
                        }}
                        className="w-full py-3 rounded-xl bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321] font-semibold text-sm min-h-[44px]"
                      >
                        {t('trackIt')}
                      </button>
                      <button
                        onClick={() => setRep(CLOSED_REPORT)}
                        className="w-full py-3 rounded-xl border border-[#d5dedb] dark:border-[#253e3a] font-semibold text-sm min-h-[44px]"
                      >
                        {t('done')}
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <ApprovalModal
          approval={quickApproval}
          onApprove={(id) => {
            void store.resolveApproval(id, 'approved');
            setQuickApproval(null);
            sonnerToast.success('Approved and dispatched to field crew');
          }}
          onReject={(id) => {
            void store.resolveApproval(id, 'rejected');
            setQuickApproval(null);
            sonnerToast.info('Escalation rejected');
          }}
          onClose={() => setQuickApproval(null)}
        />
      </div>
    </APIProvider>
  );
}

function Detail({
  c,
  ur,
  t,
  store,
  onBack,
  onShare,
  readOnly = false,
}: {
  c: Complaint;
  ur: boolean;
  t: Tr;
  store: ShehriStore;
  onBack?: () => void;
  onShare?: () => void;
  readOnly?: boolean;
}) {
  const b = bucketOf(c);
  const doneCount = b === 'resolved' ? 5 : b === 'pending' ? 2 : 3;
  const current = b === 'resolved' ? -1 : b === 'pending' ? 2 : 3;
  const days = c.ups.map((u) => u[0]).reverse();
  const steps = t('steps').split('|');
  const hasAfter = b === 'resolved' || b === 'reopened';
  const askVerdict = !readOnly && c.mine && (c.status === 'Verification' || !!c.verdict);

  return (
    <div className="space-y-6">
      {!readOnly && onBack && (
        <div className="flex items-center justify-between pb-4 border-b border-[#e2e8e6] dark:border-[#1e3330]">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0f766e] dark:text-[#5eead4] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{ur ? 'واپس' : 'Back'}</span>
          </button>
          {onShare && (
            <button
              onClick={onShare}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d5dedb] dark:border-[#253e3a] text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{ur ? 'لنک کاپی کریں' : 'Share tracking link'}</span>
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#526461] dark:text-[#93aba7]">
              <span className="font-mono tabular-nums">{c.id}</span>
              {c.severityCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-[#0b1715] dark:text-[#ecf4f2]">{c.severityCode}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <StatusText c={c} t={t} />
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight mt-1">{ur ? c.titleUr : c.title}</h1>
            <p className="text-sm text-[#526461] dark:text-[#93aba7] mt-1">
              {CATS[c.catIdx]?.[ur ? 1 : 0]} · {ur ? c.areaUr : c.area}
            </p>
          </div>

          <div className="grid grid-cols-2 bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] rounded-2xl divide-x divide-[#e2e8e6] dark:divide-[#1e3330]">
            <div className="p-4">
              <div className="text-xs text-[#526461] dark:text-[#93aba7]">{t('dept')}</div>
              <div className="font-semibold text-sm mt-0.5">{ur ? c.deptUr : c.dept}</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#526461] dark:text-[#93aba7]">{t('eta')}</div>
              <div className="font-semibold text-sm mt-0.5">{c.etaDate}</div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-6">
            <h2 className="font-display font-bold text-base mb-4">Progress Timeline</h2>
            <ol className="space-y-0">
              {steps.map((name, j) => {
                const dn = j < doneCount;
                const now = j === current;
                return (
                  <li key={j} className="flex gap-3.5 min-h-[52px]">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-6 h-6 rounded-full grid place-items-center text-xs font-bold shrink-0 border-2 ${
                          dn
                            ? 'bg-[#0f766e] border-[#0f766e] text-white'
                            : now
                              ? 'border-[#0f766e] bg-white dark:bg-[#101c1a]'
                              : 'border-[#d5dedb] dark:border-[#253e3a] bg-white dark:bg-[#101c1a]'
                        }`}
                      >
                        {dn ? '✓' : ''}
                      </div>
                      {j < steps.length - 1 && (
                        <div className={`w-0.5 flex-1 my-1 ${dn ? 'bg-[#0f766e]' : 'bg-[#e2e8e6] dark:bg-[#1e3330]'}`} />
                      )}
                    </div>
                    <div className="pb-4">
                      <div className={`text-sm ${dn || now ? 'font-semibold text-[#0b1715] dark:text-white' : 'text-[#526461] dark:text-[#93aba7]'}`}>
                        {name}
                      </div>
                      <div className="text-xs text-[#526461] dark:text-[#93aba7] mt-0.5">
                        {dn ? days[Math.min(j, days.length - 1)] ?? '' : now ? t('current') : t('upcoming')}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {c.ups.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-6">
              <h2 className="font-display font-bold text-base mb-3">{t('updates')}</h2>
              <div className="divide-y divide-[#e2e8e6] dark:divide-[#1e3330]">
                {c.ups.map((u, j) => (
                  <div key={j} className="py-3 flex gap-4 text-sm">
                    <span className="font-mono text-xs text-[#526461] dark:text-[#93aba7] w-16 shrink-0 tabular-nums">
                      {u[0]}
                    </span>
                    <span>{u[1][ur ? 1 : 0]}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-6 space-y-4">
            <h2 className="font-display font-bold text-base">{t('photos')}</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-[#526461] dark:text-[#93aba7] mb-1.5">{t('before')}</div>
                <SafeImage
                  src={c.beforePhoto}
                  alt="Before repair"
                  fallbackLabel={t('before')}
                  className="w-full h-32 rounded-xl border border-[#e2e8e6] dark:border-[#1e3330]"
                />
              </div>
              <div>
                <div className="text-xs text-[#526461] dark:text-[#93aba7] mb-1.5">{t('after')}</div>
                <SafeImage
                  src={c.afterPhoto}
                  alt="After repair"
                  fallbackLabel={hasAfter ? t('after') : t('awaitingAfter')}
                  dim={!hasAfter}
                  className="w-full h-32 rounded-xl border border-[#e2e8e6] dark:border-[#1e3330]"
                />
              </div>
            </div>
          </div>

          {(c.aiReasoning || c.verificationSummary) && (
            <div className="rounded-2xl bg-white dark:bg-[#101c1a] border border-[#e2e8e6] dark:border-[#1e3330] p-5 space-y-1.5">
              <div className="text-xs font-semibold text-[#0f766e] dark:text-[#5eead4]">AI Civic Analysis</div>
              <p className="text-xs text-[#526461] dark:text-[#93aba7] leading-relaxed">
                {c.aiReasoning || c.verificationSummary}
                {typeof c.aiConfidence === 'number' && ` (${Math.round(c.aiConfidence * 100)}% confidence)`}
              </p>
            </div>
          )}

          {askVerdict && (
            <div className="rounded-2xl bg-[#0d1b1a] text-white p-6 space-y-4">
              <div>
                <h2 className="font-display font-bold text-xl">{t('isFixed')}</h2>
                <p className="text-xs text-[#b7c9c6] mt-1">{t('isFixedSub')}</p>
              </div>
              {!c.verdict && (
                <div className="flex flex-col gap-2.5">
                  <button
                    onClick={() => void store.verify(c.id, true)}
                    className="w-full py-3 rounded-xl bg-[#14b8a6] hover:bg-[#2dd4bf] text-[#062321] font-semibold text-sm min-h-[46px]"
                  >
                    {t('yes')}
                  </button>
                  <button
                    onClick={() => void store.verify(c.id, false)}
                    className="w-full py-3 rounded-xl border border-[#4a6663] hover:bg-white/10 text-white font-semibold text-sm min-h-[46px]"
                  >
                    {t('no')}
                  </button>
                </div>
              )}
              {c.verdict === 'ok' && <div className="text-sm font-semibold text-[#5eead4]">{t('thanks')}</div>}
              {c.verdict === 'no' && <div className="text-sm font-semibold text-[#ffb4ab]">{t('reopened')}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
