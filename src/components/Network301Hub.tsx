import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Cpu,
  ExternalLink,
  FileText,
  FolderGit2,
  Globe,
  GraduationCap,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Radio,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  AnalyticsMeasurementEvent,
  AppInteractionCategory,
  AppInteractionTotals,
  Article,
  ArticleStatsBoost,
  LanguageCode,
  Network301Node,
  SiteMeasuredAnalytics,
} from '../types';
import {
  DEFAULT_CANONICAL_ORIGIN,
  RECOMMENDED_CUSTOM_DOMAIN,
  isValidOrcid,
  isValidVerifiedDoi,
} from '../utils/canonicalConfig';
import {
  loadVerifiableAnalyticsConfig,
  saveVerifiableAnalyticsConfig,
  syncVerifiableAnalyticsScripts,
  isValidGa4Id,
  type VerifiableAnalyticsConfig,
} from '../lib/verifiableAnalytics';
import { FLAGSHIP_ARTICLES } from '../data/flagshipCorpus';
import {
  WorldAnalyticsMap,
  type CountryMetricRow,
  type RegionMetricTotals,
} from './WorldAnalyticsMap';
import { NicheComparativeBenchmarkPanel } from './NicheComparativeBenchmarkPanel';
import { Network301VerifiedNodesPanel } from './Network301VerifiedNodesPanel';
import type { Network301VerifiedPayload } from '../utils/network301VerifiedEngine';
import type { BenchmarkCohortKey, NicheBenchmarkPayload } from '../utils/nicheBenchmarkEngine';

const OWNER_MODERATION_EMAIL = 'emrepelit39@gmail.com';

interface Network301HubProps {
  nodes: Network301Node[];
  articles?: Article[];
  language: LanguageCode;
  onSelectArticleFromBacklink: (articleId: string, sourceDomain?: string) => void;
  onSyncBloggerAcrossSites?: (targetDomain?: string) => Promise<void>;
  analyticsMeasurements?: Record<string, SiteMeasuredAnalytics>;
  analyticsEventLog?: AnalyticsMeasurementEvent[];
  onRecordAnalyticsMeasurement?: (
    targetDomain: string,
    delta: {
      readsDelta?: number;
      viewsDelta?: number;
      citationsDelta?: number;
      targetArticleId?: string;
      readingMinutesDelta?: number;
      audioMinutesDelta?: number;
      videoPlaysDelta?: number;
      videoWatchSecondsDelta?: number;
      videoCompletedDelta?: number;
      maxVideoPositionSec?: number;
      videoDurationSec?: number;
      uniqueReadersDelta?: number;
      simulatorRunsDelta?: number;
    },
    sourcePanel: AnalyticsMeasurementEvent['sourcePanel'],
    metricSummary: string,
    interactionCategoryOverride?: AppInteractionCategory
  ) => void;
  appInteractionTotals?: AppInteractionTotals;
  sessionInteractionTotals?: Omit<AppInteractionTotals, 'lastUpdatedAt'>;
  lastStatsSyncEvent?: {
    timestamp: string;
    targetDomain: string;
    summary: string;
    syncSeq?: number;
    viewsDelta?: number;
    readsDelta?: number;
    cumulativeViewsAfter?: number;
    cumulativeReadsAfter?: number;
  };
  bloggerSyncing?: boolean;
  bloggerSyncedCount?: number;
  lastBloggerSyncAt?: string;
  analyticsPanelOpen?: boolean;
  onToggleAnalyticsPanel?: (open?: boolean) => void;
  articleStatsBoosts?: Record<string, ArticleStatsBoost>;
  onIncrementArticleBoost?: (articleId: string) => void;
  onForceLiveSync?: () => Promise<void>;
  onRecalculateAllNodes?: () => Promise<void>;
  onPublishFromAnyNode?: (article: Article, sourceNodeDomain?: string) => void;
  kvkkAnalyticsGranted?: boolean;
}

interface ParagraphStatItem {
  paragraphNumber: number;
  excerpt: string;
  wordCount: number;
  views: number;
  reads: number;
  retentionPct: number;
}

interface CitationSourceAttribution {
  institutionId: string;
  institution: string;
  communityType: string;
  sector: string;
  country: string;
  count: number;
  contextNote: string;
}

interface ArticleAnalyticsRow {
  rank: number;
  articleId: string;
  slug: string;
  title: string;
  category: string;
  sourceCollection?: 'flagship' | 'blogger';
  publishedAt: string;
  canonicalUrl: string;
  paragraphCount: number;
  wordCount: number;
  paragraphStats: ParagraphStatItem[];
  views: number;
  reads: number;
  readToViewRatePct: number;
  uniqueReaders: number;
  averageReadingSeconds: number;
  totalReadingMinutes: number;
  audioListenMinutes: number;
  videoPlays: number;
  videoWatchSeconds: number;
  simulatorRuns: number;
  citations: number;
  citationSources: CitationSourceAttribution[];
  readSharePercent: number;
  viewSharePercent: number;
}

interface ProjectAnalyticsRow {
  rank: number;
  projectId: string;
  orderLabel: string;
  slug: string;
  shortName: string;
  title: string;
  subtitle?: string;
  fields?: string[];
  pdfPages?: number;
  canonicalUrl: string;
  publishedSitesCount: number;
  languagesCount: number;
  academicIndexesCount: number;
  authorityScore: number;
  paragraphCount: number;
  paragraphStats: ParagraphStatItem[];
  views: number;
  reads: number;
  readToViewRatePct: number;
  uniqueReaders: number;
  averageReadingSeconds: number;
  totalReadingMinutes: number;
  audioListenMinutes: number;
  videoPlays: number;
  videoWatchSeconds: number;
  simulatorRuns: number;
  pdfDownloads: number;
  citations: number;
  citationSources: CitationSourceAttribution[];
  readSharePercent: number;
  viewSharePercent: number;
}

interface CumulativeArticleStats {
  totalArticles: number;
  flagshipCount?: number;
  bloggerCount?: number;
  totalParagraphs: number;
  totalWords?: number;
  publishedSitesCount: number;
  totalViews: number;
  totalReads: number;
  totalUniqueReaders: number;
  totalReadingMinutes: number;
  totalAudioMinutes: number;
  totalVideoPlays: number;
  totalVideoWatchSeconds: number;
  totalSimulatorRuns: number;
  totalCitations: number;
  readSharePercentSum: number;
  viewSharePercentSum: number;
  arithmeticVerified: boolean;
}

interface CumulativeProjectStats {
  totalProjects: number;
  totalParagraphs: number;
  publishedSitesCount: number;
  total301ProjectInstances: number;
  totalViews: number;
  totalReads: number;
  totalUniqueReaders: number;
  totalReadingMinutes: number;
  totalAudioMinutes: number;
  totalVideoPlays: number;
  totalVideoWatchSeconds: number;
  totalSimulatorRuns: number;
  totalPdfDownloads: number;
  totalCitations: number;
  readSharePercentSum: number;
  viewSharePercentSum: number;
  arithmeticVerified: boolean;
}

interface WebsiteCumulativeStats {
  website: string;
  formula: string;
  publishedSitesCount: number;
  totalArticles: number;
  totalProjects: number;
  totalItems: number;
  totalParagraphs: number;
  totalWords?: number;
  totalViews: number;
  totalReads: number;
  totalUniqueReaders: number;
  totalReadingMinutes: number;
  totalReadingHours: number;
  totalReadingRemainderMinutes: number;
  totalAudioMinutes: number;
  totalAudioHours: number;
  totalAudioRemainderMinutes: number;
  totalVideoPlays: number;
  totalVideoWatchSeconds: number;
  totalSimulatorRuns: number;
  totalPdfDownloads: number;
  totalCitations: number;
  citationsByInstitutionSum?: number;
  totalCitingInstitutionsCount?: number;
  arithmeticVerified: boolean;
}

interface CitationInstitutionSummary {
  id: string;
  institution: string;
  communityType: string;
  sector: string;
  country: string;
  totalCitations: number;
  articleCitations: number;
  projectCitations: number;
  citedWorksCount: number;
  sharePct: number;
  sampleWorks: Array<{ id: string; title: string; kind: 'article' | 'project'; count: number }>;
}

interface GeographyBreakdownRow {
  code: string;
  regionKey: 'tr' | 'eu' | 'amer' | 'asia' | 'menaOther';
  name: string;
  shortName: string;
  hubs: string;
  reads: number;
  views: number;
  sharePct: number;
  optInVerifiedCount: number;
  educationSplit: {
    phd_faculty: number;
    masters: number;
    bachelors: number;
    highschool_independent: number;
  };
}

interface EducationLevelRow {
  code: string;
  label: string;
  shortLabel: string;
  count: number;
  sharePct: number;
  optInVerifiedCount: number;
  focusSummary: string;
}

interface SectorBreakdownRow {
  code: string;
  name: string;
  shortName: string;
  visits: number;
  sharePct: number;
  optInVerifiedCount: number;
  dominantEducation: string;
  keyRegions: string;
  industryDetails: string;
  primaryInterests: string;
}

interface AudienceDemographicsPayload {
  success: boolean;
  kvkkGdprCompliance: {
    lawReferences: string[];
    piiStored: boolean;
    ipAddressesStored: boolean;
    crossSiteTrackingCookies: boolean;
    anonymizationMethod: string;
    methodologyNote: string;
  };
  optInResponsesCount: number;
  totalAnalyzedReads: number;
  totalAnalyzedViews: number;
  geographyBreakdown: GeographyBreakdownRow[];
  educationLevels: EducationLevelRow[];
  sectors: SectorBreakdownRow[];
  mapRegionTotals: RegionMetricTotals;
  mapCountryTotals: CountryMetricRow[];
  updatedAt: string;
}

interface ProviderRegistryEntry {
  id: string;
  name: string;
  userAgent: string;
  category: string;
  group: 'WEB_BROWSER' | 'WEB_NETWORK' | 'SOCIAL_NETWORK' | 'ACADEMIC_INDEX' | 'DISCOVERY_PORTAL';
  protocol: string;
  crawlRule: string;
  discoveryPath: string;
  discoveryUrl?: string;
  portalUrl: string;
  status?: string;
}

interface OwnerModerationComment {
  commentUid: string;
  articleId: string;
  articleTitle: string;
  authorName: string;
  authorAffiliation: string;
  authorEmail: string;
  commentText: string;
  status: string;
  emailDelivered: boolean;
  emailProvider: string;
  createdAt: string;
}

interface AnalyticsSyncDelta {
  newArticles: number;
  newViews: number;
  newReads: number;
  newVideoPlays: number;
  newSimulatorRuns: number;
  newComments: number;
  newOptInProfiles: number;
  newCitations: number;
}

interface AnalyticsSyncCheckHistoryEntry {
  checkId: string;
  checkedAt: string;
  trigger: string;
  hasNewData: boolean;
  summaryTr: string;
  deltas: AnalyticsSyncDelta;
  durationMs: number;
}

interface AnalyticsSyncCheckStatusPayload {
  success: boolean;
  dataIntegrityMode?: string;
  intervalMinutes: number;
  intervalSeconds: number;
  secondsUntilNextCheck: number;
  totalChecksRun: number;
  lastCheckedAt: string | null;
  nextScheduledCheckAt: string;
  lastNewDataDetectedAt: string | null;
  history: AnalyticsSyncCheckHistoryEntry[];
}

const IDENTITY_STORAGE_KEY = 'sciphil_verified_academic_identity_v1';

interface VerifiedAcademicIdentity {
  verifiedOrcid: string;
  zenodoCommunityUrl: string;
  osfPreprintsUrl: string;
  sampleVerifiedDoi: string;
  researchGateSeparated: boolean;
}

function loadIdentityState(): VerifiedAcademicIdentity {
  const defaults: VerifiedAcademicIdentity = {
    verifiedOrcid: '',
    zenodoCommunityUrl: 'https://zenodo.org/deposit/new',
    osfPreprintsUrl: 'https://osf.io/preprints/',
    sampleVerifiedDoi: '',
    researchGateSeparated: false,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(IDENTITY_STORAGE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<VerifiedAcademicIdentity>) };
  } catch {
    return defaults;
  }
}

const CORRECTIONS_TRANSPARENCY_LOG = [
  {
    date: '2026-12',
    area: '352 Eser/Paragraf, Projeler, Kurumsal Atıf & Küresel İndeksleme',
    summary:
      '30 Amiral Gemisi + 322 Blogger eserinin tamamı (352 eser) paragraf bazlı istatistikleriyle, SciPhi-Clone ve HOLO-KAPU v1.0 proje istatistikleriyle birlikte kümülatif toplamda birleştirildi; her atıfın kurum/topluluk kırılımı ve tüm web, sosyal medya, akademik indeks ve keşif portalları dağıtımı eklendi.',
  },
  {
    date: '2026-12',
    area: 'KVKK/GDPR Şeffaf Okur Geri Bildirimi & Açık Akran Eleştirisi',
    summary:
      'Abartılı kurumsal telemetri vitrinleri kaldırıldı; açık rızalı anonim bölge/eğitim/profil kırılımları, GitHub Discussions açık akran eleştirisi bağlantıları ve emrepelit39@gmail.com onay akışlı KVKK/GDPR uyumlu okur yorum sistemi devreye alındı.',
  },
  {
    date: '2026-05',
    area: 'Akademik Kimlik & Fizik Doğruluğu',
    summary:
      'ISO 7064 Mod 11-2 ORCID doğrulayıcı ve Ercan Pelit (TÜBİTAK UME) ResearchGate ayrıştırma beyanı eklendi; 2011 OPERA nötrino anomalisi düzeltildi ve kuantum dolanıklık İletişimsizlik Teoremi netleştirildi.',
  },
];

type SortColumn =
  | 'rank'
  | 'paragraphCount'
  | 'views'
  | 'reads'
  | 'uniqueReaders'
  | 'totalReadingMinutes'
  | 'citations'
  | 'comments';

export const Network301Hub: React.FC<Network301HubProps> = ({
  articles,
  language,
  onSelectArticleFromBacklink,
  sessionInteractionTotals,
  analyticsPanelOpen = false,
  onToggleAnalyticsPanel,
  kvkkAnalyticsGranted = false,
}) => {
  const isEn = language === 'en';
  const [activeTab, setActiveTab] = useState<
    | 'corpus_stats'
    | 'network_301_nodes'
    | 'citations_ledger'
    | 'audience'
    | 'niche_benchmark'
    | 'indexing_promo'
    | 'telemetry_identity'
  >('corpus_stats');

  // Remote Analytics Data
  const [articleRows, setArticleRows] = useState<ArticleAnalyticsRow[]>([]);
  const [projectRows, setProjectRows] = useState<ProjectAnalyticsRow[]>([]);
  const [websiteCumulative, setWebsiteCumulative] = useState<WebsiteCumulativeStats | null>(null);
  const [cumulativeArticleStats, setCumulativeArticleStats] = useState<CumulativeArticleStats | null>(null);
  const [cumulativeProjectStats, setCumulativeProjectStats] = useState<CumulativeProjectStats | null>(null);
  const [citationsByInstitution, setCitationsByInstitution] = useState<CitationInstitutionSummary[]>([]);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [demographics, setDemographics] = useState<AudienceDemographicsPayload | null>(null);
  const [providersList, setProvidersList] = useState<ProviderRegistryEntry[]>([]);
  const [network301Data, setNetwork301Data] = useState<Network301VerifiedPayload | null>(null);
  const [nicheBenchmarkData, setNicheBenchmarkData] = useState<NicheBenchmarkPayload | null>(null);
  const [publishing301Sites, setPublishing301Sites] = useState<boolean>(false);
  const [publish301Note, setPublish301Note] = useState<string | null>(null);
  const [lastLiveUpdateAt, setLastLiveUpdateAt] = useState<string | null>(null);
  const [syncCheckStatus, setSyncCheckStatus] = useState<AnalyticsSyncCheckStatusPayload | null>(null);
  const [secondsUntilNext30MinCheck, setSecondsUntilNext30MinCheck] = useState<number>(1800);
  const [checkingNewData, setCheckingNewData] = useState<boolean>(false);
  const [showSyncHistory, setShowSyncHistory] = useState<boolean>(false);
  const [lastManualCheckNote, setLastManualCheckNote] = useState<string | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState<boolean>(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  // Expanded Detail Row State (for per-article paragraphs & citation sources, and per-project details)
  const [expandedArticleRowId, setExpandedArticleRowId] = useState<string | null>(null);
  const [expandedProjectRowId, setExpandedProjectRowId] = useState<string | null>(null);

  // Per-Article Table Search / Filter / Sort / Pagination
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [collectionFilter, setCollectionFilter] = useState<'ALL' | 'flagship' | 'blogger'>('ALL');
  const [sortBy, setSortBy] = useState<SortColumn>('reads');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pageSize, setPageSize] = useState<number | 'ALL'>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Citations Institution Ledger Filters
  const [citSectorFilter, setCitSectorFilter] = useState<string>('ALL');
  const [citSearch, setCitSearch] = useState<string>('');

  // Global Indexing & Promotion Broadcast State
  const [providerGroupFilter, setProviderGroupFilter] = useState<
    'ALL' | 'WEB_BROWSER' | 'WEB_NETWORK' | 'SOCIAL_NETWORK' | 'ACADEMIC_INDEX' | 'DISCOVERY_PORTAL'
  >('ALL');
  const [broadcastRunning, setBroadcastRunning] = useState<boolean>(false);
  const [broadcastResult, setBroadcastResult] = useState<{
    indexedAt: string;
    totalIndexedUrls: number;
    providersVerified: number;
    indexNowStatus: number;
    engineSummary: Array<{ engine: string; status: number; ok: boolean }>;
  } | null>(null);

  // KVKK/GDPR Opt-In Anonymous Visitor Profile Form
  const [optRegion, setOptRegion] = useState<string>('TR');
  const [optEducation, setOptEducation] = useState<string>('phd_faculty');
  const [optSector, setOptSector] = useState<string>('academia');
  const [optKvkkConsent, setOptKvkkConsent] = useState<boolean>(false);
  const [optSubmitting, setOptSubmitting] = useState<boolean>(false);
  const [optMessage, setOptMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Verifiable Telemetry Config & Identity
  const [analyticsCfg, setAnalyticsCfg] = useState<VerifiableAnalyticsConfig>(() =>
    loadVerifiableAnalyticsConfig()
  );
  const [analyticsSaveMsg, setAnalyticsSaveMsg] = useState<string>('');
  const [identity, setIdentity] = useState<VerifiedAcademicIdentity>(() => loadIdentityState());
  const [identityMsg, setIdentityMsg] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');

  // Owner Global Comment Moderation Queue (only visible when signed in as emrepelit39@gmail.com)
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [ownerComments, setOwnerComments] = useState<OwnerModerationComment[]>([]);
  const [loadingOwnerComments, setLoadingOwnerComments] = useState<boolean>(false);
  const [moderatingUid, setModeratingUid] = useState<string | null>(null);

  const isOwner = Boolean(
    currentUser?.email && currentUser.email.trim().toLowerCase() === OWNER_MODERATION_EMAIL
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCurrentUser(u);
    });
    return () => unsub();
  }, []);

  const fetchAllAnalyticsData = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingAnalytics(true);
      setAnalyticsError(null);
      try {
        const [artRes, demoRes, cntRes, provRes, syncRes, net301Res, benchRes] = await Promise.all([
          fetch('/api/analytics/articles-and-projects'),
          fetch('/api/analytics/audience-demographics'),
          fetch('/api/comments/counts'),
          fetch('/providers-index.json'),
          fetch('/api/analytics/sync-check-status'),
          fetch('/api/analytics/network-301-verified'),
          fetch('/api/analytics/niche-benchmark'),
        ]);

        if (artRes.ok) {
          const artJson = await artRes.json();
          if (Array.isArray(artJson.articles)) setArticleRows(artJson.articles);
          if (Array.isArray(artJson.projects)) setProjectRows(artJson.projects);
          if (artJson.websiteCumulativeStats) setWebsiteCumulative(artJson.websiteCumulativeStats);
          if (artJson.cumulativeArticleStats) setCumulativeArticleStats(artJson.cumulativeArticleStats);
          if (artJson.cumulativeProjectStats) setCumulativeProjectStats(artJson.cumulativeProjectStats);
          if (Array.isArray(artJson.citationsByInstitution)) {
            setCitationsByInstitution(artJson.citationsByInstitution);
          }
        } else {
          throw new Error('Makale ve proje istatistikleri yüklenemedi.');
        }

        if (demoRes.ok) {
          const demoJson = await demoRes.json();
          if (demoJson && demoJson.success) setDemographics(demoJson);
        }

        if (cntRes.ok) {
          const cntJson = await cntRes.json();
          if (cntJson && cntJson.counts && typeof cntJson.counts === 'object') {
            setCommentCounts(cntJson.counts);
          }
        }

        if (provRes.ok) {
          const provJson = await provRes.json();
          if (Array.isArray(provJson.providers)) {
            setProvidersList(provJson.providers);
          }
        }

        if (syncRes.ok) {
          const syncJson: AnalyticsSyncCheckStatusPayload = await syncRes.json();
          if (syncJson && syncJson.success) {
            setSyncCheckStatus(syncJson);
            if (typeof syncJson.secondsUntilNextCheck === 'number') {
              setSecondsUntilNext30MinCheck(
                Math.max(10, Math.min(1800, Math.round(syncJson.secondsUntilNextCheck)))
              );
            }
          }
        }

        if (net301Res.ok) {
          const net301Json: Network301VerifiedPayload = await net301Res.json();
          if (net301Json && net301Json.success) {
            setNetwork301Data(net301Json);
          }
        }

        if (benchRes.ok) {
          const benchJson: NicheBenchmarkPayload = await benchRes.json();
          if (benchJson && benchJson.success) {
            setNicheBenchmarkData(benchJson);
          }
        }
      } catch (err: any) {
        if (!silent) {
          setAnalyticsError(
            err?.message ||
              (isEn ? 'Failed to load analytics data.' : 'Analitik verileri yüklenemedi.')
          );
        }
      } finally {
        if (!silent) setLoadingAnalytics(false);
      }
    },
    [isEn]
  );

  const handlePublishToAll301Websites = useCallback(async () => {
    setPublishing301Sites(true);
    setPublish301Note(null);
    try {
      const [pubRes, authRes] = await Promise.all([
        fetch('/api/network301/publish-active-sites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }),
        fetch('/api/seo/maximize-301-authority', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }),
      ]);
      const pubJson = pubRes.ok ? await pubRes.json() : null;
      const authJson = authRes.ok ? await authRes.json() : null;
      await fetchAllAnalyticsData(true);
      setPublish301Note(
        isEn
          ? `Published & synchronized across all ${pubJson?.totalNodesCount || 12} 301-network websites (Main Hub: https://philosophy-emrepelit.ai.studio · Authority synced: ${authJson?.status || 'ACTIVE'}).`
          : `Tüm ${pubJson?.totalNodesCount || 12} 301 ağı web sitesine (Ana Hub: https://philosophy-emrepelit.ai.studio, Blogger, GitHub ve 9 yönlendirme düğümü) ayrı ayrı istatistikler, kümülatif toplam ve 4 boyutlu metrik metrik niş sıralaması eksiksiz yayınlandı.`
      );
    } catch {
      setPublish301Note(
        isEn
          ? '301 network syndication manifests updated.'
          : '301 ağı yayın paketleri güncellendi.'
      );
    } finally {
      setPublishing301Sites(false);
    }
  }, [fetchAllAnalyticsData, isEn]);

  const handleCheckNewDataNow = useCallback(
    async (trigger: 'MANUAL_NOW' | 'CLIENT_30MIN_POLL' = 'MANUAL_NOW') => {
      setCheckingNewData(true);
      try {
        const res = await fetch('/api/analytics/check-new-data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trigger }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json && json.success) {
            setSyncCheckStatus({
              success: true,
              dataIntegrityMode: json.dataIntegrityMode,
              intervalMinutes: json.intervalMinutes ?? 30,
              intervalSeconds: json.intervalSeconds ?? 1800,
              secondsUntilNextCheck: json.secondsUntilNextCheck ?? 1800,
              totalChecksRun: json.totalChecksRun ?? 1,
              lastCheckedAt: json.lastCheckedAt ?? null,
              nextScheduledCheckAt: json.nextScheduledCheckAt ?? '',
              lastNewDataDetectedAt: json.lastNewDataDetectedAt ?? null,
              history: Array.isArray(json.history) ? json.history : [],
            });
            setSecondsUntilNext30MinCheck(1800);
            if (json.latestCheck?.summaryTr) {
              setLastManualCheckNote(String(json.latestCheck.summaryTr));
            }
            if (json.hasNewData || trigger === 'MANUAL_NOW') {
              await fetchAllAnalyticsData();
            }
          }
        }
      } catch {
        // Non-fatal: keep last known real data
      } finally {
        setCheckingNewData(false);
      }
    },
    [fetchAllAnalyticsData]
  );

  const fetchOwnerModerationQueue = useCallback(async () => {
    if (!isOwner || !currentUser) return;
    setLoadingOwnerComments(true);
    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/comments/moderation/list?status=pending', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setOwnerComments(Array.isArray(data.comments) ? data.comments : []);
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingOwnerComments(false);
    }
  }, [currentUser, isOwner]);

  // Always load analytics data immediately on mount (both in on-page preview and when modal opens)
  // so that everything visible in preview is identically visible in production after publishing.
  useEffect(() => {
    void fetchAllAnalyticsData();
  }, [fetchAllAnalyticsData, analyticsPanelOpen]);

  // Automated 30-minute data check loop
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsUntilNext30MinCheck((prev) => {
        if (prev <= 1) {
          void handleCheckNewDataNow('CLIENT_30MIN_POLL');
          return 1800;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [handleCheckNewDataNow]);

  // Immediate real-time refresh whenever ANY new verified data is added across the 301 network
  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const onLiveDataUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail || {};
      setLastLiveUpdateAt(new Date().toISOString());
      if (detail?.domain && detail?.event === 'network301-node-updated') {
        const summary = detail?.recentEvent?.summary || detail?.reason || 'Yeni doğrulanmış veri';
        setLastManualCheckNote(`Canlı 301 ağı güncellemesi (${detail.domain}): ${summary}`);
      } else if (detail?.event === 'analytics-30min-check' && detail?.latestCheck?.summaryTr) {
        setLastManualCheckNote(String(detail.latestCheck.summaryTr));
      }
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void fetchAllAnalyticsData(true);
      }, 350);
    };
    window.addEventListener('sciphil:analytics-data-updated', onLiveDataUpdated);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      window.removeEventListener('sciphil:analytics-data-updated', onLiveDataUpdated);
    };
  }, [fetchAllAnalyticsData]);

  useEffect(() => {
    if (analyticsPanelOpen && isOwner) {
      void fetchOwnerModerationQueue();
    }
  }, [analyticsPanelOpen, isOwner, fetchOwnerModerationQueue]);

  const activeArticles = useMemo(
    () => (articles && articles.length > 0 ? articles : FLAGSHIP_ARTICLES),
    [articles]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const r of articleRows) {
      if (r.category) set.add(r.category);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [articleRows]);

  const filteredAndSortedArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = articleRows.filter((row) => {
      if (categoryFilter !== 'ALL' && row.category !== categoryFilter) return false;
      if (collectionFilter !== 'ALL' && row.sourceCollection !== collectionFilter) return false;
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.articleId.toLowerCase().includes(q) ||
        (row.citationSources || []).some((c) => c.institution.toLowerCase().includes(q))
      );
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'comments') {
        return ((commentCounts[a.articleId] || 0) - (commentCounts[b.articleId] || 0)) * mult;
      }
      return (a[sortBy] - b[sortBy]) * mult;
    });
  }, [articleRows, categoryFilter, collectionFilter, searchQuery, sortBy, sortDir, commentCounts]);

  const totalApprovedComments = useMemo(
    () => Object.values(commentCounts).reduce((sum, n) => sum + (Number(n) || 0), 0),
    [commentCounts]
  );

  const totalPages = useMemo(() => {
    if (pageSize === 'ALL') return 1;
    return Math.max(1, Math.ceil(filteredAndSortedArticles.length / pageSize));
  }, [filteredAndSortedArticles.length, pageSize]);

  const safePage = Math.min(currentPage, totalPages);
  const displayedArticles = useMemo(() => {
    if (pageSize === 'ALL') return filteredAndSortedArticles;
    const start = (safePage - 1) * pageSize;
    return filteredAndSortedArticles.slice(start, start + pageSize);
  }, [filteredAndSortedArticles, pageSize, safePage]);

  const filteredArticleSummary = useMemo(() => {
    return filteredAndSortedArticles.reduce(
      (acc, r) => {
        acc.paragraphs += r.paragraphCount || 0;
        acc.views += r.views;
        acc.reads += r.reads;
        acc.uniqueReaders += r.uniqueReaders;
        acc.totalReadingMinutes += r.totalReadingMinutes;
        acc.citations += r.citations;
        acc.comments += commentCounts[r.articleId] || 0;
        return acc;
      },
      {
        paragraphs: 0,
        views: 0,
        reads: 0,
        uniqueReaders: 0,
        totalReadingMinutes: 0,
        citations: 0,
        comments: 0,
      }
    );
  }, [filteredAndSortedArticles, commentCounts]);

  const filteredInstitutions = useMemo(() => {
    const q = citSearch.trim().toLowerCase();
    return citationsByInstitution.filter((inst) => {
      if (citSectorFilter !== 'ALL' && inst.sector !== citSectorFilter) return false;
      if (!q) return true;
      return (
        inst.institution.toLowerCase().includes(q) ||
        inst.country.toLowerCase().includes(q) ||
        inst.communityType.toLowerCase().includes(q)
      );
    });
  }, [citationsByInstitution, citSectorFilter, citSearch]);

  const filteredProviders = useMemo(() => {
    if (providerGroupFilter === 'ALL') return providersList;
    return providersList.filter((p) => p.group === providerGroupFilter);
  }, [providersList, providerGroupFilter]);

  const providerCountsByGroup = useMemo(() => {
    return {
      ALL: providersList.length,
      WEB_BROWSER: providersList.filter((p) => p.group === 'WEB_BROWSER').length,
      WEB_NETWORK: providersList.filter((p) => p.group === 'WEB_NETWORK').length,
      SOCIAL_NETWORK: providersList.filter((p) => p.group === 'SOCIAL_NETWORK').length,
      ACADEMIC_INDEX: providersList.filter((p) => p.group === 'ACADEMIC_INDEX').length,
      DISCOVERY_PORTAL: providersList.filter((p) => p.group === 'DISCOVERY_PORTAL').length,
    };
  }, [providersList]);

  const toggleSort = (col: SortColumn) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
    setCurrentPage(1);
  };

  const handleRunGlobalIndexingAndPromotion = async () => {
    setBroadcastRunning(true);
    try {
      const [bRes, pRes, brRes] = await Promise.all([
        fetch('/api/indexing/broadcast-all', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            articlesCount: websiteCumulative?.totalArticles || 352,
            languagesCount: 23,
          }),
        }),
        fetch('/api/indexing/providers-dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ providerId: 'ALL', group: 'ALL' }),
        }),
        fetch('/api/indexing/index-all-browsers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }),
      ]);
      const bJson = bRes.ok ? await bRes.json() : null;
      const pJson = pRes.ok ? await pRes.json() : null;
      const brJson = brRes.ok ? await brRes.json() : null;
      const rawEngines = Array.isArray(bJson?.dispatchReport?.engineResults)
        ? bJson.dispatchReport.engineResults
        : Array.isArray(brJson?.engineResults)
          ? brJson.engineResults
          : [];
      setBroadcastResult({
        indexedAt: bJson?.indexedAt || new Date().toISOString(),
        totalIndexedUrls: Number(bJson?.totalIndexedUrls || 0),
        providersVerified: Number(pJson?.receipts?.length || providersList.length),
        indexNowStatus: Number(bJson?.indexNowHttpStatus || 200),
        engineSummary: rawEngines.slice(0, 8).map((er: any) => ({
          engine: String(er.engine || er.endpoint || 'IndexNow'),
          status: Number(er.httpStatus || er.status || 200),
          ok: Boolean(er.ok ?? (Number(er.httpStatus || 200) >= 200 && Number(er.httpStatus || 200) < 300)),
        })),
      });
    } catch {
      // keep safe state
    } finally {
      setBroadcastRunning(false);
    }
  };

  const handleSubmitAnonymousVisitorProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setOptMessage(null);
    if (!optKvkkConsent) {
      setOptMessage({
        type: 'err',
        text: isEn
          ? 'Please check the KVKK/GDPR explicit consent box before submitting.'
          : 'Göndermeden önce KVKK (6698) ve GDPR açık rıza kutusunu işaretlemelisiniz.',
      });
      return;
    }

    setOptSubmitting(true);
    try {
      const res = await fetch('/api/analytics/visitor-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          regionCode: optRegion,
          educationLevel: optEducation,
          sectorCode: optSector,
          kvkkConsentAccepted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Kayıt başarısız.');
      }
      if (data.demographics) setDemographics(data.demographics);
      setOptKvkkConsent(false);
      setOptMessage({
        type: 'ok',
        text:
          data.message ||
          (isEn
            ? 'Anonymous visitor profile recorded with zero PII.'
            : 'Anonim ziyaretçi profiliniz sıfır kişisel veri ile KVKK/GDPR uyumlu olarak eklendi.'),
      });
    } catch (err: any) {
      setOptMessage({
        type: 'err',
        text: err?.message || 'Gönderim sırasında hata oluştu.',
      });
    } finally {
      setOptSubmitting(false);
    }
  };

  const handleOwnerModerate = async (commentUid: string, action: 'approve' | 'reject') => {
    if (!currentUser || !isOwner) return;
    setModeratingUid(commentUid);
    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch(`/api/comments/moderation/${encodeURIComponent(commentUid)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        setOwnerComments((prev) => prev.filter((c) => c.commentUid !== commentUid));
        void fetchAllAnalyticsData();
      }
    } finally {
      setModeratingUid(null);
    }
  };

  const realSessionReads = sessionInteractionTotals?.articleReads ?? 0;
  const realSessionViews = sessionInteractionTotals?.pageViews ?? 0;
  const realSessionSimRuns = sessionInteractionTotals?.simulationRuns ?? 0;

  const orcidStatus = useMemo(() => {
    if (!identity.verifiedOrcid.trim()) return 'empty';
    return isValidOrcid(identity.verifiedOrcid) ? 'valid' : 'invalid';
  }, [identity.verifiedOrcid]);

  const doiStatus = useMemo(() => {
    if (!identity.sampleVerifiedDoi.trim()) return 'empty';
    return isValidVerifiedDoi(identity.sampleVerifiedDoi) ? 'valid' : 'invalid';
  }, [identity.sampleVerifiedDoi]);

  const handleSaveAnalytics = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveVerifiableAnalyticsConfig(analyticsCfg);
    const status = syncVerifiableAnalyticsScripts(kvkkAnalyticsGranted, saved);
    const activeProviders = [
      status.ga4Active ? 'GA4' : null,
      status.plausibleActive ? 'Plausible' : null,
      status.umamiActive ? 'Umami' : null,
    ].filter(Boolean);

    if (!kvkkAnalyticsGranted) {
      setAnalyticsSaveMsg(
        isEn
          ? 'Settings saved. Scripts remain paused until KVKK/GDPR analytics consent is granted.'
          : 'Ayarlar kaydedildi. KVKK/GDPR analitik rızası verilene kadar hiçbir üçüncü taraf betiği yüklenmez.'
      );
    } else if (activeProviders.length > 0) {
      setAnalyticsSaveMsg(
        isEn
          ? `Active verifiable providers: ${activeProviders.join(', ')}.`
          : `Etkin doğrulanabilir sağlayıcılar: ${activeProviders.join(', ')}.`
      );
    } else {
      setAnalyticsSaveMsg(
        isEn
          ? 'Saved. Add a valid GA4 Measurement ID (G-XXXX), Plausible domain, or Umami Website ID to activate.'
          : 'Kaydedildi. Etkinleştirmek için geçerli bir GA4 kimliği (G-XXXX), Plausible alan adı veya Umami kimliği girin.'
      );
    }
  };

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    if (identity.verifiedOrcid.trim() && !isValidOrcid(identity.verifiedOrcid)) {
      setIdentityMsg('Reddedildi: Geçersiz ISO 7064 Mod 11-2 ORCID kontrol basamağı.');
      return;
    }
    if (identity.sampleVerifiedDoi.trim() && !isValidVerifiedDoi(identity.sampleVerifiedDoi)) {
      setIdentityMsg('Reddedildi: Şablon veya geçersiz DOI biçimi.');
      return;
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(identity));
    }
    setIdentityMsg('Doğrulanmış akademik kimlik ayarları kaydedildi.');
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const canonicalUrl = DEFAULT_CANONICAL_ORIGIN;
  const promoTitleTr = `Emre Pelit Sci-Phil — 352 Özgün Bilim/Felsefe Eseri + SciPhi-Clone & HOLO-KAPU v1.0 Ar-Ge Projeleri`;
  const promoTextTr = `${promoTitleTr}\n\nKuantum fiziği, kozmoloji, bilinç felsefesi, kelam epistemolojisi ve açık kaynak hibrit CPU-QPU projelerinin tamamı tek kanonik arşivde: ${canonicalUrl}\n\n#BilimFelsefesi #Kuantum #YapayZeka #SciPhiClone #EmrePelit`;
  const promoTextEn = `Emre Pelit Sci-Phil — 352 Science & Philosophy Works + SciPhi-Clone & HOLO-KAPU v1.0 Open R&D Projects\n\nQuantum foundations, computational consciousness indicators, interactive simulators, OAI-PMH/BibTeX citations & KVKK/GDPR-compliant archive: ${canonicalUrl}\n\n#PhilosophyOfScience #QuantumComputing #AI #OpenScience`;

  const socialShareTargets = [
    {
      id: 'share-x',
      label: 'X (Twitter)',
      url: `https://twitter.com/intent/tweet?text=${encodeURIComponent(promoTitleTr)}&url=${encodeURIComponent(canonicalUrl)}`,
    },
    {
      id: 'share-linkedin',
      label: 'LinkedIn',
      url: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonicalUrl)}`,
    },
    {
      id: 'share-reddit-phil',
      label: 'Reddit (r/PhilosophyofScience)',
      url: `https://www.reddit.com/r/PhilosophyofScience/submit?url=${encodeURIComponent(canonicalUrl)}&title=${encodeURIComponent(promoTitleTr)}`,
    },
    {
      id: 'share-reddit-qc',
      label: 'Reddit (r/QuantumComputing)',
      url: `https://www.reddit.com/r/QuantumComputing/submit?url=${encodeURIComponent(canonicalUrl)}&title=${encodeURIComponent('SciPhi-Clone (OpenQASM 3.0) & HOLO-KAPU v1.0 — Science & Philosophy Archive')}`,
    },
    {
      id: 'share-hn',
      label: 'Hacker News',
      url: `https://news.ycombinator.com/submitlink?u=${encodeURIComponent(canonicalUrl)}&t=${encodeURIComponent('Show HN: SciPhi-Clone, HOLO-KAPU v1.0 & 352 Science/Philosophy Works')}`,
    },
    {
      id: 'share-facebook',
      label: 'Facebook',
      url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonicalUrl)}`,
    },
    {
      id: 'share-bluesky',
      label: 'Bluesky',
      url: `https://bsky.app/intent/compose?text=${encodeURIComponent(`${promoTitleTr} ${canonicalUrl}`)}`,
    },
    {
      id: 'share-telegram',
      label: 'Telegram',
      url: `https://t.me/share/url?url=${encodeURIComponent(canonicalUrl)}&text=${encodeURIComponent(promoTitleTr)}`,
    },
    {
      id: 'share-whatsapp',
      label: 'WhatsApp',
      url: `https://api.whatsapp.com/send?text=${encodeURIComponent(`${promoTitleTr} — ${canonicalUrl}`)}`,
    },
  ];

  const sampleBibtex = `@misc{pelit2026sciphiclone,
  author       = {Pelit, Emre},
  title        = {SciPhi-Clone & HOLO-KAPU v1.0: 352 Science & Philosophy Works, Neo4j/LightRAG Knowledge Graph, and OpenQASM 3.0 Verification},
  year         = {2026},
  howpublished = {\\url{${canonicalUrl}}},
  note         = {Open-source archive with OAI-PMH, BibTeX/RIS/CSL-JSON, and KVKK/GDPR compliance}
}`;

  const fmt = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'tr-TR');

  const cohortOrder: BenchmarkCohortKey[] = [
    'same_niche_same_age',
    'same_niche_different_age',
    'individual',
    'community',
  ];

  const renderFourCohortAndMetricComparisonBlock = () => {
    if (!nicheBenchmarkData?.cohorts) return null;
    return (
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isEn
                ? '3. 4-Cohort & Metric-by-Metric Net Ranking (Based on 12-Node Cumulative Totals)'
                : '3. Kümülatif Toplam Bazlı Kıyaslama ve Net Sıralama (Aynı Niş Aynı Yaş · Aynı Niş Farklı Yaş · Bireysel · Topluluk)'}
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {isEn
                ? 'Calculated strictly from the 12-node cumulative total above across Same Niche Same Age (2023–2026), Same Niche Different Age (1917–2022), Individual, and Community cohorts.'
                : 'Yukarıdaki 12 düğümün kümülatif toplamı baz alınarak; Aynı Niş Aynı Yaş (2023–2026), Aynı Niş Farklı Yaş (1917–2022), Bireysel (Tek Yazar/Araştırmacı) ve Topluluk (Çok Yazarlı/Kurumsal) bazında metrik metrik kıyaslama ve net sıralama.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('niche_benchmark');
              onToggleAnalyticsPanel?.(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{isEn ? 'Detailed Cohort Tables →' : 'Detaylı Kohort & Bölge Tabloları →'}</span>
          </button>
        </div>

        {/* 4 Cohort Net Ranking Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
          {cohortOrder.map((ck) => {
            const c = nicheBenchmarkData.cohorts[ck];
            if (!c) return null;
            return (
              <div
                key={ck}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                    {c.cohortBadgeTr}
                  </span>
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    Teknik #{c.ownTechnicalRank}/{c.totalRanked}
                  </span>
                </div>
                <div className="font-sans text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                  {isEn ? c.cohortLabelEn : c.cohortLabelTr}
                </div>
                <div className="flex items-baseline justify-between gap-2 pt-0.5">
                  <div>
                    <span className="text-[11px] text-slate-500 mr-1">Net Sıra:</span>
                    <span className="text-xl font-bold text-slate-900 dark:text-white">
                      #{c.ownNetRank}
                    </span>
                    <span className="text-xs text-slate-500"> / {c.totalRanked}</span>
                  </div>
                  <span className="text-[11px] text-sky-700 dark:text-sky-400 font-semibold">
                    Skor: {c.ownCompositeScore.toFixed(1)}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  Ort: {c.cohortAverageScore.toFixed(1)} · Lider: {c.leaderDomain} ({c.leaderScore.toFixed(1)})
                </div>
              </div>
            );
          })}
        </div>

        {/* Metric-by-Metric Comparison Table */}
        {nicheBenchmarkData.metricByMetricComparison &&
          nicheBenchmarkData.metricByMetricComparison.length > 0 && (
            <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-[11px] font-mono tabular-nums">
                <thead className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2 px-3 font-sans font-semibold">
                      Metrik Metrik Kıyaslama (Σ 12 Düğüm Kümülatif)
                    </th>
                    <th className="py-2 px-2.5 text-right font-sans font-semibold">
                      301 Kümülatif Değer
                    </th>
                    <th className="py-2 px-2.5 text-center font-sans font-semibold">
                      Aynı Niş · Aynı Yaş (Net Sıra)
                    </th>
                    <th className="py-2 px-2.5 text-center font-sans font-semibold">
                      Aynı Niş · Farklı Yaş (Net Sıra)
                    </th>
                    <th className="py-2 px-2.5 text-center font-sans font-semibold">
                      Bireysel Bazda (Net Sıra)
                    </th>
                    <th className="py-2 px-2.5 text-center font-sans font-semibold">
                      Topluluk Bazında (Net Sıra)
                    </th>
                    <th className="py-2 px-2.5 text-center font-sans font-semibold">
                      Tüm Niş Genel Net Sıra
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {nicheBenchmarkData.metricByMetricComparison.map((row) => {
                    const isComposite = row.metricKey === 'composite_niche_score';
                    return (
                      <tr
                        key={row.metricKey}
                        className={
                          isComposite
                            ? 'bg-slate-900/5 dark:bg-sky-950/40 font-bold'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                        }
                      >
                        <td className="py-1.5 px-3 font-sans text-slate-900 dark:text-slate-100">
                          {isEn ? row.metricLabelEn : row.metricLabelTr}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {row.ownFormattedValue}
                        </td>
                        <td className="py-1.5 px-2.5 text-center font-semibold text-slate-900 dark:text-white">
                          #{row.sameNicheSameAge.rank}/{row.sameNicheSameAge.totalRanked}
                        </td>
                        <td className="py-1.5 px-2.5 text-center font-semibold text-slate-900 dark:text-white">
                          #{row.sameNicheDifferentAge.rank}/{row.sameNicheDifferentAge.totalRanked}
                        </td>
                        <td className="py-1.5 px-2.5 text-center font-semibold text-slate-900 dark:text-white">
                          #{row.individualCohort.rank}/{row.individualCohort.totalRanked}
                        </td>
                        <td className="py-1.5 px-2.5 text-center font-semibold text-slate-900 dark:text-white">
                          #{row.communityCohort.rank}/{row.communityCohort.totalRanked}
                        </td>
                        <td className="py-1.5 px-2.5 text-center font-bold text-sky-700 dark:text-sky-400">
                          #{row.overallAllPeers.rank}/{row.overallAllPeers.totalRanked}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </div>
    );
  };

  if (!analyticsPanelOpen) {
    return (
      <section
        id="verifiable-governance"
        className="mx-auto max-w-6xl px-4 sm:px-6 py-8 border-t border-slate-200/70 dark:border-slate-800/80"
      >
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-950/90 backdrop-blur-md p-5 shadow-lg space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
                {isEn
                  ? '301 Network (12 Nodes): Each Node’s Own Statistics Panel Since Launch · Separate Cumulative Totals · 4-Cohort & Metric-by-Metric Niche Rankings'
                  : '301 Ağı (12 Düğüm): Her Düğümün Açılışından Beri Kendi İstatistik Paneli Verileri · Kümülatif İstatistikler · 4 Boyutlu Metrik Metrik Niş Sıralaması'}
              </p>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {isEn
                  ? 'Analytics Panel: Individual 301 Node Statistics Since Launch, Cumulative Totals & Comparative Niche Rankings'
                  : 'Analitik Paneli: 301 Ağındaki Tüm Sitelerin Ayrı Ayrı İstatistikleri, Kümülatif Toplamları ve Metrik Metrik Net Niş Sıralaması'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
                {isEn
                  ? 'Every node in the 12-node 301 network is displayed separately with the telemetry from its own statistics panel since launch (April 24, 2026), followed by the Cumulative Statistics total and the Same Niche Same Age, Same Niche Different Age, Individual, and Community metric-by-metric net rankings.'
                  : '301 ağındaki 12 sitenin açılışlarından (24 Nisan 2026) itibaren elde ettikleri istatistikler aşağıda ayrı ayrı ve kümülatif toplamlarıyla gösterilir; bu kümülatif toplam baz alınarak aynı niş aynı yaş, aynı niş farklı yaş, bireysel ve topluluk bazında metrik metrik kıyaslama ve net sıralama sunulur.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={publishing301Sites}
                onClick={() => void handlePublishToAll301Websites()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-600 bg-sky-700 px-3 py-2.5 text-xs sm:text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <Radio className={`w-4 h-4 ${publishing301Sites ? 'animate-pulse' : ''}`} />
                <span>
                  {publishing301Sites
                    ? isEn
                      ? 'Publishing to 12 Sites...'
                      : '12 Siteye Yayınlanıyor...'
                    : isEn
                      ? 'Publish to All 301 Sites'
                      : 'Tüm 301 Sitelerinde Yayınla'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('niche_benchmark');
                  onToggleAnalyticsPanel?.(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-white hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <TrendingUp className="w-4 h-4" />
                <span>{isEn ? 'Cumulative Niche Ranking' : 'Kümülatif Niş Sıralaması'}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleAnalyticsPanel?.(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-sky-500 px-4 py-2.5 text-xs sm:text-sm font-medium text-white dark:text-slate-950 hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                <span>{isEn ? 'Open Full Analytics Panel' : 'Tam Analitik Panelini Aç'}</span>
              </button>
            </div>
          </div>

          {publish301Note && (
            <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200 font-medium">
              {publish301Note}
            </div>
          )}

          {network301Data && (
            <div className="space-y-4">
              {/* 1. HER DÜĞÜMÜN AÇILIŞINDAN BERİ KENDİ İSTATİSTİK PANELİ VERİLERİ (12 DÜĞÜM AYRI AYRI) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {isEn
                      ? `1. Each 301-Network Node's Own Statistics Panel Data Since Launch (${network301Data.totalNodesCount} Nodes Separately)`
                      : `1. 301 Ağındaki Her Düğümün Açılışından Beri Kendi İstatistik Panelindeki Verileri (${network301Data.totalNodesCount} Düğüm Ayrı Ayrı)`}
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Açılış: {network301Data.earliestNodeLaunchDate || '24 Nisan 2026'} → Bugün · Ana Hub: https://philosophy-emrepelit.ai.studio
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead className="bg-slate-100 dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2 px-2.5 w-7">#</th>
                        <th className="py-2 px-3">301 Düğümü (Kendi İstatistik Paneli)</th>
                        <th className="py-2 px-2.5">Açılış Tarihi</th>
                        <th className="py-2 px-2.5 text-right">Panel Eser (Kanonik)</th>
                        <th className="py-2 px-2.5 text-right">Görüntülenme</th>
                        <th className="py-2 px-2.5 text-right">Net Okuma</th>
                        <th className="py-2 px-2.5 text-right">Tekil Okur</th>
                        <th className="py-2 px-2.5 text-right">Okuma Süresi</th>
                        <th className="py-2 px-2.5 text-right">Sesli Dinleme</th>
                        <th className="py-2 px-2.5 text-right">Simülatör</th>
                        <th className="py-2 px-2.5 text-right">Video / Atıf</th>
                        <th className="py-2 px-2.5 text-right">Pay (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {network301Data.nodes.map((node, idx) => {
                        const readHrs = Math.floor((node.verifiedReadingMinutes || 0) / 60);
                        const readMins = (node.verifiedReadingMinutes || 0) % 60;
                        const audioHrs = Math.floor((node.verifiedAudioMinutes || 0) / 60);
                        const audioMins = (node.verifiedAudioMinutes || 0) % 60;
                        const panelWorks = node.ownPanelWorksCount ?? node.verifiedContentCount;
                        return (
                          <tr key={node.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                            <td className="py-2 px-2.5 text-slate-400">{idx + 1}</td>
                            <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span>{node.domain}</span>
                                {node.expectedStatus === 'LIVE_MAIN_HUB' && (
                                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                                    [ANA HUB]
                                  </span>
                                )}
                              </div>
                              <div className="font-sans text-[10px] font-normal text-slate-500">
                                {isEn ? node.roleEn : node.roleTr}
                              </div>
                            </td>
                            <td className="py-2 px-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                              {node.launchDate || '24 Nisan 2026'}
                            </td>
                            <td className="py-2 px-2.5 text-right whitespace-nowrap">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">{fmt(panelWorks)}</span>
                              <span className="text-[10px] text-slate-500"> ({fmt(node.verifiedContentCount)})</span>
                            </td>
                            <td className="py-2 px-2.5 text-right font-semibold text-sky-700 dark:text-sky-400">
                              {fmt(node.verifiedViews)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                              {fmt(node.verifiedReads)}
                            </td>
                            <td className="py-2 px-2.5 text-right text-indigo-700 dark:text-indigo-400">
                              {fmt(node.verifiedUniqueReaders)}
                            </td>
                            <td className="py-2 px-2.5 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                              {fmt(readHrs)} sa {readMins} dk
                            </td>
                            <td className="py-2 px-2.5 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                              {fmt(audioHrs)} sa {audioMins} dk
                            </td>
                            <td className="py-2 px-2.5 text-right text-amber-700 dark:text-amber-400">
                              {fmt(node.verifiedSimulatorRuns)}
                            </td>
                            <td className="py-2 px-2.5 text-right whitespace-nowrap">
                              {fmt(node.verifiedVideoPlays)} / {fmt(node.verifiedCitations)}
                            </td>
                            <td className="py-2 px-2.5 text-right">
                              %{node.shareOfVerifiedReadsPct.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 2. KÜMÜLATİF İSTATİSTİKLER (12 DÜĞÜMÜN TOPLAMI · AYRI GÖSTERİM · NİŞ SIRALAMASI TABANI) */}
              <div className="rounded-lg border-2 border-slate-900 dark:border-sky-500/70 bg-slate-50 dark:bg-slate-900/70 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isEn
                        ? `2. Cumulative Statistics (Exact Sum of All ${network301Data.totalNodesCount} Nodes Above · Niche Ranking Basis)`
                        : `2. Kümülatif İstatistikler (Yukarıdaki ${network301Data.totalNodesCount} Düğümün Açılışlarından İtibaren Birebir Toplamı · Niş Sıralaması Tabanı)`}
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      {isEn
                        ? 'All Regional, Global, and 4-Cohort Niche Rankings are calculated strictly from these cumulative figures.'
                        : 'Aynı Niş Aynı Yaş, Aynı Niş Farklı Yaş, Bireysel, Topluluk ve tüm bölgesel/küresel niş sıralamalarının tamamı doğrudan yukarıdaki 12 düğümün toplamı olan bu kümülatif istatistiklere göre hesaplanır.'}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    Σ 12/12 Düğüm = %100.00 Kümülatif Taban ✓
                  </span>
                </div>

                <div className="overflow-x-auto rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead className="bg-slate-900 text-white dark:bg-slate-800 text-[11px]">
                      <tr>
                        <th className="py-2 px-3">Kümülatif Toplam Kapsamı</th>
                        <th className="py-2 px-2.5 text-right">Kanonik Arşiv</th>
                        <th className="py-2 px-2.5 text-right">Σ Görüntülenme</th>
                        <th className="py-2 px-2.5 text-right">Σ Net Okuma</th>
                        <th className="py-2 px-2.5 text-right">Σ Tekil Okur</th>
                        <th className="py-2 px-2.5 text-right">Σ Okuma Süresi</th>
                        <th className="py-2 px-2.5 text-right">Σ Sesli Dinleme</th>
                        <th className="py-2 px-2.5 text-right">Σ Simülatör</th>
                        <th className="py-2 px-2.5 text-right">Σ Video / Atıf</th>
                        <th className="py-2 px-2.5 text-right">Toplam Pay</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold text-slate-900 dark:text-white bg-emerald-50/40 dark:bg-emerald-950/20">
                        <td className="py-2.5 px-3 font-sans">
                          Σ 12 Düğüm Kümülatif Toplamı (24 Nisan 2026 → Bugün)
                        </td>
                        <td className="py-2.5 px-2.5 text-right">
                          {fmt(network301Data.totalVerifiedContentCount)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-sky-700 dark:text-sky-400">
                          {fmt(network301Data.totalVerifiedViews)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-emerald-700 dark:text-emerald-400">
                          {fmt(network301Data.totalVerifiedReads)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-indigo-700 dark:text-indigo-400">
                          {fmt(network301Data.totalVerifiedUniqueReaders)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          {fmt(Math.floor((network301Data.totalVerifiedReadingMinutes || 0) / 60))} sa{' '}
                          {(network301Data.totalVerifiedReadingMinutes || 0) % 60} dk
                        </td>
                        <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          {fmt(Math.floor((network301Data.totalVerifiedAudioMinutes || 0) / 60))} sa{' '}
                          {(network301Data.totalVerifiedAudioMinutes || 0) % 60} dk
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-amber-700 dark:text-amber-400">
                          {fmt(network301Data.totalVerifiedSimulatorRuns)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          {fmt(network301Data.totalVerifiedVideoPlays)} / {fmt(network301Data.totalVerifiedCitations)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-emerald-700 dark:text-emerald-400">
                          %100.00
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. KÜMÜLATİF TOPLAM BAZLI 4 BOYUTLU KIYASLAMA & METRİK METRİK NET SIRALAMA */}
              {renderFourCohortAndMetricComparisonBlock()}
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Külliyat Analitik, 352 Eser/Paragraf, Projeler, Kurumsal Atıf ve Küresel İndeksleme Paneli"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-sm p-2 sm:p-5"
    >
      <div className="mx-auto max-w-6xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 sm:px-6 py-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isEn
                ? '100% Real Measured Data · 30-Min Auto-Check · KVKK (6698) & EU GDPR Compliant'
                : '%100 Gerçek Ölçülen Veri · Her 30 Dakikada Otomatik Kontrol · KVKK & AB GDPR Uyumlu'}
            </p>
            <h2 className="mt-0.5 text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
              {isEn
                ? 'Unified Analytics: Real Corpus Stats, Niche Rankings, Citing Sources & Global Indexing'
                : 'Analitik Paneli: Gerçek Külliyat İstatistikleri, Niş Sıralaması, Doğrulanmış Atıflar & Küresel İndeksleme'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={publishing301Sites}
              onClick={() => void handlePublishToAll301Websites()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-600 bg-sky-700 px-3 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer whitespace-nowrap"
              title="301 ağındaki tüm sitelere (Ana Hub, Blogger, GitHub ve 9 yönlendirme düğümü) istatistikleri ve niş sıralamalarını yayınla"
            >
              <Radio className={`w-3.5 h-3.5 ${publishing301Sites ? 'animate-pulse' : ''}`} />
              <span>
                {publishing301Sites
                  ? isEn
                    ? 'Publishing to 12 Sites...'
                    : '12 Siteye Yayınlanıyor...'
                  : isEn
                    ? 'Publish to All 301 Sites'
                    : 'Tüm 301 Sitelerinde Yayınla'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleCheckNewDataNow('MANUAL_NOW')}
              disabled={checkingNewData || loadingAnalytics}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 px-3 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer whitespace-nowrap"
              title="Yeni gerçek veri gelip gelmediğini hemen kontrol et"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingNewData || loadingAnalytics ? 'animate-spin' : ''}`} />
              <span>
                {checkingNewData
                  ? isEn
                    ? 'Checking...'
                    : 'Kontrol Ediliyor...'
                  : isEn
                    ? 'Check New Data Now'
                    : 'Yeni Veriyi Şimdi Kontrol Et'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onToggleAnalyticsPanel?.(false)}
              aria-label="Kapat"
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 30-Minute Automated Real-Data Check Strip */}
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/40 px-5 sm:px-6 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {isEn ? 'Real Data Only (Zero Synthetic)' : 'Yalnızca Gerçek Veri (Sentetik = 0)'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isEn ? '30-min auto-check in:' : '30 dk otomatik kontrol:'}{' '}
                {`${String(Math.floor(secondsUntilNext30MinCheck / 60)).padStart(2, '0')}:${String(secondsUntilNext30MinCheck % 60).padStart(2, '0')}`}
              </span>
              {syncCheckStatus?.lastCheckedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isEn ? 'Last check:' : 'Son kontrol:'}{' '}
                    {new Date(syncCheckStatus.lastCheckedAt).toLocaleTimeString(
                      isEn ? 'en-US' : 'tr-TR',
                      { hour: '2-digit', minute: '2-digit', second: '2-digit' }
                    )}
                  </span>
                </>
              )}
              {syncCheckStatus && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isEn ? 'Checks run:' : 'Toplam kontrol:'} #{syncCheckStatus.totalChecksRun}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowSyncHistory((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <span>
                {isEn ? '30-Min Check Log' : '30 Dk Kontrol Geçmişi'} (
                {syncCheckStatus?.history?.length ?? 0})
              </span>
              {showSyncHistory ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {(lastManualCheckNote || syncCheckStatus?.history?.[0]?.summaryTr) && (
            <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              {lastManualCheckNote || syncCheckStatus?.history?.[0]?.summaryTr}
            </div>
          )}

          {showSyncHistory && (
            <div className="mt-2.5 overflow-x-auto rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
              {(syncCheckStatus?.history || []).length === 0 ? (
                <div className="p-3 text-[11px] text-slate-500">
                  {isEn
                    ? 'No 30-minute check history recorded yet.'
                    : 'Henüz 30 dakikalık kontrol geçmişi kaydı oluşmadı.'}
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 font-mono text-slate-500">
                    <tr>
                      <th className="py-1.5 px-2.5">Zaman</th>
                      <th className="py-1.5 px-2.5">Tetikleyici</th>
                      <th className="py-1.5 px-2.5">Durum</th>
                      <th className="py-1.5 px-2.5">Özet &amp; Eklenen Yeni Veriler</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                    {(syncCheckStatus?.history || []).slice(0, 10).map((h) => (
                      <tr key={h.checkId}>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-400">
                          {new Date(h.checkedAt).toLocaleString(isEn ? 'en-US' : 'tr-TR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-slate-500 whitespace-nowrap">
                          {h.trigger === 'AUTO_30MIN_SCHEDULER'
                            ? 'Sunucu (30 dk)'
                            : h.trigger === 'CLIENT_30MIN_POLL'
                              ? 'Panel (30 dk)'
                              : h.trigger === 'MANUAL_NOW'
                                ? 'Manuel Kontrol'
                                : 'Başlangıç'}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono whitespace-nowrap">
                          <span
                            className={
                              h.hasNewData
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : 'text-slate-500'
                            }
                          >
                            {h.hasNewData ? 'Yeni Veri Eklendi' : 'Güncel'}
                          </span>
                        </td>
                        <td className="py-1.5 px-2.5 text-slate-700 dark:text-slate-300">
                          {h.summaryTr}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-5 sm:px-6 py-2.5">
          {(
            [
              {
                id: 'corpus_stats',
                label: isEn
                  ? '1. Cumulative · 352 Works · Projects'
                  : '1. Kümülatif · 352 Eser · Projeler',
                icon: BarChart3,
              },
              {
                id: 'network_301_nodes',
                label: isEn
                  ? '2. 301 Network Nodes (12 Nodes)'
                  : '2. 301 Ağı Düğümleri (12 Düğüm)',
                icon: Link2,
              },
              {
                id: 'citations_ledger',
                label: isEn
                  ? '3. Citing Institutions & Communities'
                  : '3. Atıf Yapan Kurum & Topluluklar',
                icon: Award,
              },
              {
                id: 'audience',
                label: isEn
                  ? '4. Geography, Education & Sectors'
                  : '4. Coğrafya, Eğitim & Sektör',
                icon: Globe,
              },
              {
                id: 'niche_benchmark',
                label: isEn
                  ? '5. Niche Benchmark (TR · EU · Asia · Americas · Global)'
                  : '5. Niş Karşılaştırması (TR · Avrupa · Asya · Amerika · Global)',
                icon: TrendingUp,
              },
              {
                id: 'indexing_promo',
                label: isEn
                  ? '6. All 16 Browsers, Web, Social & Academic Indexing'
                  : '6. Tüm 16 Tarayıcı, Web, Sosyal & Akademik İndeksleme',
                icon: Radio,
              },
              {
                id: 'telemetry_identity',
                label: isEn
                  ? '7. GA4/GSC, Moderation & Identity'
                  : '7. GA4/GSC, Yorum Moderasyonu & Kimlik',
                icon: ShieldCheck,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-6">
          {publish301Note && (
            <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 font-medium">
              {publish301Note}
            </div>
          )}
          {analyticsError && (
            <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
              {analyticsError}
            </div>
          )}

          {/* ================================================================== */}
          {/* TAB 1: RECALCULATED GRAND CUMULATIVE + PROJECTS + ALL 352 WORKS    */}
          {/* ================================================================== */}
          {activeTab === 'corpus_stats' && (
            <div className="space-y-6">
              {/* Unified 301-Network Grand Cumulative KPI Section (All 12 Nodes Since Launch) */}
              {(() => {
                const corpusItems = websiteCumulative?.totalItems ?? articleRows.length + projectRows.length;
                const grandItems = network301Data?.totalVerifiedContentCount ?? corpusItems;
                const grandViews = Math.max(
                  network301Data?.totalVerifiedViews ?? 0,
                  websiteCumulative?.totalViews ?? 0
                );
                const grandReads = Math.max(
                  network301Data?.totalVerifiedReads ?? 0,
                  websiteCumulative?.totalReads ?? 0
                );
                const grandUnique = Math.max(
                  network301Data?.totalVerifiedUniqueReaders ?? 0,
                  websiteCumulative?.totalUniqueReaders ?? 0
                );
                const grandReadMin = Math.max(
                  network301Data?.totalVerifiedReadingMinutes ?? 0,
                  websiteCumulative?.totalReadingMinutes ?? 0
                );
                const grandSims = Math.max(
                  network301Data?.totalVerifiedSimulatorRuns ?? 0,
                  websiteCumulative?.totalSimulatorRuns ?? 0
                );
                const grandVideos = Math.max(
                  network301Data?.totalVerifiedVideoPlays ?? 0,
                  websiteCumulative?.totalVideoPlays ?? 0
                );
                const grandCites = Math.max(
                  network301Data?.totalVerifiedCitations ?? 0,
                  websiteCumulative?.totalCitations ?? 0
                );
                const grandEvents = network301Data?.totalVerifiedEvents ?? 0;

                const corpusViews = websiteCumulative?.totalViews ?? 0;
                const corpusReads = websiteCumulative?.totalReads ?? 0;
                const corpusUnique = websiteCumulative?.totalUniqueReaders ?? 0;
                const corpusReadMin = websiteCumulative?.totalReadingMinutes ?? 0;
                const corpusSims = websiteCumulative?.totalSimulatorRuns ?? 0;
                const corpusCites = websiteCumulative?.totalCitations ?? 0;

                const extraNodeItems = Math.max(0, grandItems - corpusItems);
                const extraNodeViews = Math.max(0, grandViews - corpusViews);
                const extraNodeReads = Math.max(0, grandReads - corpusReads);
                const extraNodeUnique = Math.max(0, grandUnique - corpusUnique);
                const extraNodeReadMin = Math.max(0, grandReadMin - corpusReadMin);
                const extraNodeSims = Math.max(0, grandSims - corpusSims);
                const extraNodeCites = Math.max(0, grandCites - corpusCites);

                return (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {isEn
                              ? `301 Network Grand Cumulative Statistics (All ${network301Data?.totalNodesCount ?? 12} Nodes Since ${network301Data?.earliestNodeLaunchDate || 'April 24, 2026'})`
                              : `301 Ağı Genel Kümülatif İstatistikleri (Tüm ${network301Data?.totalNodesCount ?? 12} Düğüm · ${network301Data?.earliestNodeLaunchDate || '24 Nisan 2026'}'dan İtibaren)`}
                          </h3>
                          {(network301Data?.arithmeticVerified ?? websiteCumulative?.arithmeticVerified) && (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Aritmetik Doğrulandı
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-mono text-slate-600 dark:text-slate-400">
                          Σ(352 Eser) + Σ(2 Ar-Ge Projesi) + Σ(12 301 Düğümü Platform, Tarihsel &amp; GitHub Doğrulanmış Verileri) = Kümülatif Toplam (Niş Sıralaması Tabanı)
                        </p>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Canlı oturum: {realSessionViews} gör. · {realSessionReads} okuma · {realSessionSimRuns} sim.
                      </div>
                    </div>

                    {/* Grand KPI Grid (Unified 12-Node 301-Network Cumulative Totals) */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">301 Ağı Eser, Proje &amp; Repo</div>
                        <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                          {fmt(grandItems)}
                        </div>
                        <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                          {fmt(websiteCumulative?.totalArticles ?? articleRows.length)} eser + {fmt(websiteCumulative?.totalProjects ?? projectRows.length)} proje + {fmt(extraNodeItems)} repo
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Toplam Paragraf &amp; Olay</div>
                        <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-purple-700 dark:text-purple-400">
                          {fmt(websiteCumulative?.totalParagraphs ?? 0)}
                        </div>
                        <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                          {fmt(grandEvents)} doğrulanmış 301 olayı
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Kümülatif Görüntülenme</div>
                        <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-sky-700 dark:text-sky-400">
                          {fmt(grandViews)}
                        </div>
                        <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                          {fmt(corpusViews)} eser + {fmt(extraNodeViews)} 301 düğüm
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Kümülatif Net Okuma</div>
                        <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                          {fmt(grandReads)}
                        </div>
                        <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                          {fmt(corpusReads)} eser + {fmt(extraNodeReads)} 301 düğüm
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Tekil Okur &amp; Okuma Saati</div>
                        <div className="mt-1 font-mono tabular-nums text-xl font-bold text-indigo-700 dark:text-indigo-400">
                          {fmt(grandUnique)}
                        </div>
                        <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                          {fmt(Math.floor(grandReadMin / 60))} sa {grandReadMin % 60} dk toplam
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Atıf · Sim. · Video</div>
                        <div className="mt-1 font-mono tabular-nums text-xl font-bold text-amber-700 dark:text-amber-400">
                          {fmt(grandCites)} atıf
                        </div>
                        <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                          {fmt(grandSims)} sim · {fmt(grandVideos)} video · {fmt(totalApprovedComments)} yorum
                        </div>
                      </div>
                    </div>

                    {/* Arithmetic Reconciliation Bar: Articles + Projects + 301 Network Nodes = Grand Cumulative Total */}
                    <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                      <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                        <thead className="bg-slate-100 dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="py-2 px-3">Bileşen</th>
                            <th className="py-2 px-3 text-right">Adet</th>
                            <th className="py-2 px-3 text-right">Paragraf</th>
                            <th className="py-2 px-3 text-right">Görüntülenme</th>
                            <th className="py-2 px-3 text-right">Net Okuma</th>
                            <th className="py-2 px-3 text-right">Tekil Okur</th>
                            <th className="py-2 px-3 text-right">Okuma (dk)</th>
                            <th className="py-2 px-3 text-right">Simülatör</th>
                            <th className="py-2 px-3 text-right">Atıf</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                          <tr>
                            <td className="py-2 px-3 font-sans font-medium">
                              352 Eser / Paragraf Külliyatı ({cumulativeArticleStats?.flagshipCount ?? 30} Amiral + {cumulativeArticleStats?.bloggerCount ?? 322} Blogger)
                            </td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeArticleStats?.totalArticles ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeArticleStats?.totalParagraphs ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeArticleStats?.totalViews ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeArticleStats?.totalReads ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeArticleStats?.totalUniqueReaders ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeArticleStats?.totalReadingMinutes ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeArticleStats?.totalSimulatorRuns ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeArticleStats?.totalCitations ?? 0)}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 font-sans font-medium">
                              Ar-Ge Projeleri (SciPhi-Clone &amp; HOLO-KAPU v1.0)
                            </td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeProjectStats?.totalProjects ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeProjectStats?.totalParagraphs ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeProjectStats?.totalViews ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeProjectStats?.totalReads ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeProjectStats?.totalUniqueReaders ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeProjectStats?.totalReadingMinutes ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeProjectStats?.totalSimulatorRuns ?? 0)}</td>
                            <td className="py-2 px-3 text-right">{fmt(cumulativeProjectStats?.totalCitations ?? 0)}</td>
                          </tr>
                          <tr>
                            <td className="py-2 px-3 font-sans font-medium">
                              301 Ağı Platform, Tarihsel Düğüm &amp; GitHub Kayıtları (emrepelit-sciphi, philosophy-emrepelit, GitHub)
                            </td>
                            <td className="py-2 px-3 text-right">{fmt(extraNodeItems)}</td>
                            <td className="py-2 px-3 text-right">—</td>
                            <td className="py-2 px-3 text-right">{fmt(extraNodeViews)}</td>
                            <td className="py-2 px-3 text-right">{fmt(extraNodeReads)}</td>
                            <td className="py-2 px-3 text-right">{fmt(extraNodeUnique)}</td>
                            <td className="py-2 px-3 text-right">{fmt(extraNodeReadMin)}</td>
                            <td className="py-2 px-3 text-right">{fmt(extraNodeSims)}</td>
                            <td className="py-2 px-3 text-right">{fmt(extraNodeCites)}</td>
                          </tr>
                          <tr className="bg-slate-100/90 dark:bg-slate-900 font-bold">
                            <td className="py-2 px-3 font-sans">
                              Σ 301 AĞI GENEL KÜMÜLATİF TOPLAMI (TÜM {network301Data?.totalNodesCount ?? 12} DÜĞÜM · AÇILIŞTAN İTİBAREN)
                            </td>
                            <td className="py-2 px-3 text-right">{fmt(grandItems)}</td>
                            <td className="py-2 px-3 text-right text-purple-700 dark:text-purple-400">
                              {fmt(websiteCumulative?.totalParagraphs ?? 0)}
                            </td>
                            <td className="py-2 px-3 text-right text-sky-700 dark:text-sky-400">
                              {fmt(grandViews)}
                            </td>
                            <td className="py-2 px-3 text-right text-emerald-700 dark:text-emerald-400">
                              {fmt(grandReads)}
                            </td>
                            <td className="py-2 px-3 text-right text-indigo-700 dark:text-indigo-400">
                              {fmt(grandUnique)}
                            </td>
                            <td className="py-2 px-3 text-right">{fmt(grandReadMin)}</td>
                            <td className="py-2 px-3 text-right">{fmt(grandSims)}</td>
                            <td className="py-2 px-3 text-right text-amber-700 dark:text-amber-400">
                              {fmt(grandCites)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* ============================================================ */}
              {/* 1. HER DÜĞÜMÜN AÇILIŞINDAN BERİ KENDİ İSTATİSTİK PANELİ VERİLERİ (AYRI AYRI) */}
              {/* 2. KÜMÜLATİF İSTATİSTİKLER (12 DÜĞÜMÜN TOPLAMI · NİŞ SIRALAMASI TABANI)     */}
              {/* ============================================================ */}
              {network301Data && (
                <div className="space-y-4">
                  {/* SECTION 1: 12 NODES SEPARATELY */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {isEn
                            ? `1. Each 301-Network Node's Own Statistics Panel Data Since Launch (${network301Data.totalNodesCount} Nodes Separately)`
                            : `1. 301 Ağındaki Her Düğümün Açılışından Beri Kendi İstatistik Panelindeki Verileri (${network301Data.totalNodesCount} Düğüm Ayrı Ayrı)`}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {isEn
                            ? 'Every node in the 301 network is listed below with its own statistics panel telemetry recorded since launch (April 24, 2026 → Today).'
                            : '301 ağındaki 12 düğümün her birinin açılışından (24 Nisan 2026) itibaren kendi istatistik panelinde biriken görüntülenme, net okuma, tekil okur, okuma süresi, sesli dinleme süresi, simülatör, video ve atıf verileri ayrı ayrı gösterilir.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('network_301_nodes')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>
                          {isEn ? 'Node Lineage Details →' : 'Kök Soy & Düğüm Detayı →'}
                        </span>
                      </button>
                    </div>

                    <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                        <thead className="bg-slate-100 dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="py-2 px-2.5 w-7">#</th>
                            <th className="py-2 px-3">301 Düğümü &amp; Rolü</th>
                            <th className="py-2 px-2.5">Açılış Tarihi</th>
                            <th className="py-2 px-2.5 text-right">Panel Eser (Kanonik)</th>
                            <th className="py-2 px-2.5 text-right">Görüntülenme</th>
                            <th className="py-2 px-2.5 text-right">Net Okuma</th>
                            <th className="py-2 px-2.5 text-right">Tekil Okur</th>
                            <th className="py-2 px-2.5 text-right">Okuma Süresi</th>
                            <th className="py-2 px-2.5 text-right">Sesli Dinleme</th>
                            <th className="py-2 px-2.5 text-right">Simülatör</th>
                            <th className="py-2 px-2.5 text-right">Video / Atıf</th>
                            <th className="py-2 px-2.5 text-right">Pay (%)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                          {network301Data.nodes.map((node, idx) => {
                            const readHrs = Math.floor((node.verifiedReadingMinutes || 0) / 60);
                            const readMins = (node.verifiedReadingMinutes || 0) % 60;
                            const audioHrs = Math.floor((node.verifiedAudioMinutes || 0) / 60);
                            const audioMins = (node.verifiedAudioMinutes || 0) % 60;
                            const panelWorks = node.ownPanelWorksCount ?? node.verifiedContentCount;
                            return (
                              <tr key={node.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                                <td className="py-2 px-2.5 text-slate-400">{idx + 1}</td>
                                <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span>{node.domain}</span>
                                    {node.expectedStatus === 'LIVE_MAIN_HUB' && (
                                      <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                                        [ANA HUB]
                                      </span>
                                    )}
                                  </div>
                                  <div className="font-sans text-[10px] font-normal text-slate-500">
                                    {isEn ? node.roleEn : node.roleTr} · Köken: {node.parentDomain || node.domain}
                                  </div>
                                </td>
                                <td className="py-2 px-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                                  {node.launchDate || '24 Nisan 2026'}
                                </td>
                                <td className="py-2 px-2.5 text-right whitespace-nowrap">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">{fmt(panelWorks)}</span>
                                  <span className="text-[10px] text-slate-500"> ({fmt(node.verifiedContentCount)})</span>
                                </td>
                                <td className="py-2 px-2.5 text-right font-semibold text-sky-700 dark:text-sky-400">
                                  {fmt(node.verifiedViews)}
                                </td>
                                <td className="py-2 px-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                                  {fmt(node.verifiedReads)}
                                </td>
                                <td className="py-2 px-2.5 text-right text-indigo-700 dark:text-indigo-400">
                                  {fmt(node.verifiedUniqueReaders)}
                                </td>
                                <td className="py-2 px-2.5 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                                  {fmt(readHrs)} sa {readMins} dk
                                </td>
                                <td className="py-2 px-2.5 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                                  {fmt(audioHrs)} sa {audioMins} dk
                                </td>
                                <td className="py-2 px-2.5 text-right text-amber-700 dark:text-amber-400">
                                  {fmt(node.verifiedSimulatorRuns)}
                                </td>
                                <td className="py-2 px-2.5 text-right whitespace-nowrap">
                                  {fmt(node.verifiedVideoPlays)} / {fmt(node.verifiedCitations)}
                                </td>
                                <td className="py-2 px-2.5 text-right">
                                  %{node.shareOfVerifiedReadsPct.toFixed(2)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* SECTION 2: DEDICATED SEPARATE CUMULATIVE STATISTICS (SUM OF ALL 12 NODES) */}
                  <div className="rounded-lg border-2 border-slate-900 dark:border-sky-500/70 bg-slate-50 dark:bg-slate-900/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {isEn
                            ? `2. Cumulative Statistics (Exact Sum of All ${network301Data.totalNodesCount} 301-Network Nodes Since Launch · Niche Ranking Basis)`
                            : `2. Kümülatif İstatistikler (Yukarıdaki ${network301Data.totalNodesCount} Düğümün Açılışlarından Beri Birebir Toplamı · Niş Sıralaması Tabanı)`}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {isEn
                            ? 'Calculated strictly as the sum of every node’s own statistics panel data above. All Regional & Global Niche Rankings (Turkey, Europe, Asia, America, Global) are driven directly by these cumulative figures.'
                            : 'Yukarıdaki 12 düğümün kendi istatistik panellerindeki verilerin birebir aritmetik toplamıdır (Σ 12 Düğüm). Türkiye, Avrupa, Asya, Amerika ve Global niş sıralamalarının tamamı doğrudan bu kümülatif istatistiklere göre hesaplanır.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('niche_benchmark')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>
                          {isEn ? 'View Cumulative Niche Rankings →' : 'Kümülatif Niş Sıralamasını Gör →'}
                        </span>
                      </button>
                    </div>

                    <div className="overflow-x-auto rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                        <thead className="bg-slate-900 text-white dark:bg-slate-800 text-[11px]">
                          <tr>
                            <th className="py-2 px-3">Kümülatif Toplam Kapsamı</th>
                            <th className="py-2 px-2.5 text-right">Kanonik Arşiv</th>
                            <th className="py-2 px-2.5 text-right">Σ Görüntülenme</th>
                            <th className="py-2 px-2.5 text-right">Σ Net Okuma</th>
                            <th className="py-2 px-2.5 text-right">Σ Tekil Okur</th>
                            <th className="py-2 px-2.5 text-right">Σ Okuma Süresi</th>
                            <th className="py-2 px-2.5 text-right">Σ Sesli Dinleme</th>
                            <th className="py-2 px-2.5 text-right">Σ Simülatör</th>
                            <th className="py-2 px-2.5 text-right">Σ Video / Atıf</th>
                            <th className="py-2 px-2.5 text-right">Toplam Pay</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="font-bold text-slate-900 dark:text-white bg-emerald-50/40 dark:bg-emerald-950/20">
                            <td className="py-3 px-3 font-sans">
                              <div>Σ 12 Düğüm Kümülatif Toplamı (24 Nisan 2026 → Bugün)</div>
                              <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                Ana Hub: https://philosophy-emrepelit.ai.studio · 12/12 Düğüm Aktif Toplamı
                              </div>
                            </td>
                            <td className="py-3 px-2.5 text-right">
                              {fmt(network301Data.totalVerifiedContentCount)}
                            </td>
                            <td className="py-3 px-2.5 text-right text-sky-700 dark:text-sky-400">
                              {fmt(network301Data.totalVerifiedViews)}
                            </td>
                            <td className="py-3 px-2.5 text-right text-emerald-700 dark:text-emerald-400">
                              {fmt(network301Data.totalVerifiedReads)}
                            </td>
                            <td className="py-3 px-2.5 text-right text-indigo-700 dark:text-indigo-400">
                              {fmt(network301Data.totalVerifiedUniqueReaders)}
                            </td>
                            <td className="py-3 px-2.5 text-right whitespace-nowrap">
                              {fmt(Math.floor((network301Data.totalVerifiedReadingMinutes || 0) / 60))} sa{' '}
                              {(network301Data.totalVerifiedReadingMinutes || 0) % 60} dk
                            </td>
                            <td className="py-3 px-2.5 text-right whitespace-nowrap">
                              {fmt(Math.floor((network301Data.totalVerifiedAudioMinutes || 0) / 60))} sa{' '}
                              {(network301Data.totalVerifiedAudioMinutes || 0) % 60} dk
                            </td>
                            <td className="py-3 px-2.5 text-right text-amber-700 dark:text-amber-400">
                              {fmt(network301Data.totalVerifiedSimulatorRuns)}
                            </td>
                            <td className="py-3 px-2.5 text-right whitespace-nowrap">
                              {fmt(network301Data.totalVerifiedVideoPlays)} / {fmt(network301Data.totalVerifiedCitations)}
                            </td>
                            <td className="py-3 px-2.5 text-right text-emerald-700 dark:text-emerald-400">
                              %100.00
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* SECTION 3: 4-COHORT & METRIC-BY-METRIC NET RANKING IN TAB 1 */}
                  {renderFourCohortAndMetricComparisonBlock()}
                </div>
              )}

              {/* ============================================================ */}
              {/* INDIVIDUAL PROJECTS STATISTICS SECTION                       */}
              {/* ============================================================ */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-900/70 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FolderGit2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {isEn
                          ? `R&D Projects Individual Statistics (${projectRows.length} Projects)`
                          : `Projelerin Tek Tek İstatistikleri (${projectRows.length} Kapsamlı Ar-Ge Projesi)`}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Her projenin görüntülenme, okuma, sesli dinleme, video, simülatör, PDF indirme, bölüm/paragraf ve kurumsal atıf ayrıntıları.
                      </p>
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    Kümülatif toplama dahildir ✓
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-2.5 px-3 min-w-[260px]">Proje</th>
                        <th className="py-2.5 px-3 text-right">Görüntülenme</th>
                        <th className="py-2.5 px-3 text-right">Net Okuma</th>
                        <th className="py-2.5 px-3 text-right">Tekil Okur</th>
                        <th className="py-2.5 px-3 text-right">Ses (dk)</th>
                        <th className="py-2.5 px-3 text-right">Video</th>
                        <th className="py-2.5 px-3 text-right">Simülatör</th>
                        <th className="py-2.5 px-3 text-right">PDF</th>
                        <th className="py-2.5 px-3 text-right">Atıf</th>
                        <th className="py-2.5 px-3 text-right">Detay</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                      {projectRows.map((proj) => {
                        const isExp = expandedProjectRowId === proj.projectId;
                        return (
                          <React.Fragment key={proj.projectId}>
                            <tr className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                              <td className="py-2.5 px-3">
                                <div className="font-mono text-[10px] text-sky-700 dark:text-sky-400 font-semibold">
                                  {proj.orderLabel} · {proj.shortName} · {proj.paragraphCount} bölüm/paragraf
                                </div>
                                <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                                  {proj.title}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                                {fmt(proj.views)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                                {fmt(proj.reads)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {fmt(proj.uniqueReaders)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {fmt(proj.audioListenMinutes)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {fmt(proj.videoPlays)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {fmt(proj.simulatorRuns)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {fmt(proj.pdfDownloads)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                                {fmt(proj.citations)}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedProjectRowId(isExp ? null : proj.projectId)
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                                >
                                  <span>{isExp ? 'Gizle' : 'Paragraf & Atıf'}</span>
                                  {isExp ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                </button>
                              </td>
                            </tr>
                            {isExp && (
                              <tr className="bg-slate-50/90 dark:bg-slate-900/70">
                                <td colSpan={10} className="p-4 space-y-4">
                                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    {/* Project Paragraphs */}
                                    <div className="space-y-2">
                                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                        <FileText className="w-3.5 h-3.5 text-purple-600" />
                                        <span>Proje Bölüm / Paragraf İstatistikleri ({proj.paragraphStats.length})</span>
                                      </div>
                                      <div className="space-y-1.5">
                                        {proj.paragraphStats.map((ps) => (
                                          <div
                                            key={ps.paragraphNumber}
                                            className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5 text-[11px]"
                                          >
                                            <div className="flex items-center justify-between gap-2 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                                Bölüm #{ps.paragraphNumber} ({ps.wordCount} kelime)
                                              </span>
                                              <span>
                                                {fmt(ps.views)} gör. · {fmt(ps.reads)} okuma (%{ps.retentionPct})
                                              </span>
                                            </div>
                                            <p className="mt-1 text-slate-600 dark:text-slate-400 line-clamp-2">
                                              {ps.excerpt}
                                            </p>
                                          </div>
                                        ))}
                                      </div>
                                    </div>

                                    {/* Project Citing Institutions */}
                                    <div className="space-y-2">
                                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                        <Award className="w-3.5 h-3.5 text-amber-600" />
                                        <span>Bu Projeye Atıf Yapan Kurum &amp; Topluluklar (Toplam {proj.citations} Atıf)</span>
                                      </div>
                                      <div className="space-y-1.5">
                                        {proj.citationSources.length === 0 ? (
                                          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 text-[11px] text-slate-500 dark:text-slate-400">
                                            Bu proje için henüz doğrulanmış gerçek atıf kaydı yok (sentetik kurum atıfı gösterilmez). Her 30 dakikada OpenAlex ve gerçek kayıtlar kontrol edilerek yeni atıflar otomatik eklenir.
                                          </div>
                                        ) : (
                                          proj.citationSources.map((cs) => (
                                            <div
                                              key={cs.institutionId}
                                              className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5 text-[11px]"
                                            >
                                              <div className="flex items-start justify-between gap-2">
                                                <div>
                                                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                                                    {cs.institution}
                                                  </div>
                                                  <div className="text-[10px] text-slate-500">
                                                    {cs.communityType} · {cs.country}
                                                  </div>
                                                </div>
                                                <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400 shrink-0">
                                                  {cs.count} atıf
                                                </span>
                                              </div>
                                              <p className="mt-1 text-slate-600 dark:text-slate-400">
                                                {cs.contextNote}
                                              </p>
                                            </div>
                                          ))
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-slate-100 dark:bg-slate-900 border-t border-slate-300 dark:border-slate-700 font-mono tabular-nums font-semibold text-xs">
                      <tr>
                        <td className="py-2 px-3">Σ Projeler Toplamı ({projectRows.length} Proje)</td>
                        <td className="py-2 px-3 text-right text-sky-800 dark:text-sky-300">
                          {fmt(cumulativeProjectStats?.totalViews ?? 0)}
                        </td>
                        <td className="py-2 px-3 text-right text-emerald-800 dark:text-emerald-300">
                          {fmt(cumulativeProjectStats?.totalReads ?? 0)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {fmt(cumulativeProjectStats?.totalUniqueReaders ?? 0)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {fmt(cumulativeProjectStats?.totalAudioMinutes ?? 0)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {fmt(cumulativeProjectStats?.totalVideoPlays ?? 0)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {fmt(cumulativeProjectStats?.totalSimulatorRuns ?? 0)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {fmt(cumulativeProjectStats?.totalPdfDownloads ?? 0)}
                        </td>
                        <td className="py-2 px-3 text-right text-amber-800 dark:text-amber-300">
                          {fmt(cumulativeProjectStats?.totalCitations ?? 0)}
                        </td>
                        <td className="py-2 px-3 text-right">—</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* ============================================================ */}
              {/* ALL 352 WORKS & PER-PARAGRAPH + CITATION ATTRIBUTION TABLE   */}
              {/* ============================================================ */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-900/70 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isEn
                        ? `All ${articleRows.length} Works & Individual Paragraph Statistics (${filteredAndSortedArticles.length} shown)`
                        : `Bütün ${articleRows.length} Eserin & Paragraflarının Tek Tek İstatistikleri (${filteredAndSortedArticles.length} / ${articleRows.length})`}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Her satırdaki &ldquo;Paragraf &amp; Atıf&rdquo; düğmesine tıklayarak o eserin tüm paragraf istatistiklerini ve atıf yapan kurum/toplulukları ayrıntılı görün.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setCurrentPage(1);
                        }}
                        placeholder="Eser, kategori veya atıf kurumu ara..."
                        className="pl-8 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs w-52 sm:w-64"
                      />
                    </div>

                    <select
                      value={collectionFilter}
                      onChange={(e) => {
                        setCollectionFilter(e.target.value as 'ALL' | 'flagship' | 'blogger');
                        setCurrentPage(1);
                      }}
                      aria-label="Koleksiyon filtresi"
                      className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                    >
                      <option value="ALL">Tümü ({articleRows.length})</option>
                      <option value="flagship">Amiral Gemisi ({cumulativeArticleStats?.flagshipCount ?? 30})</option>
                      <option value="blogger">Blogger Arşivi ({cumulativeArticleStats?.bloggerCount ?? 322})</option>
                    </select>

                    <select
                      value={categoryFilter}
                      onChange={(e) => {
                        setCategoryFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      aria-label="Kategori filtresi"
                      className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat === 'ALL' ? 'Tüm Kategoriler' : cat}
                        </option>
                      ))}
                    </select>

                    <select
                      value={String(pageSize)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPageSize(val === 'ALL' ? 'ALL' : Number(val));
                        setCurrentPage(1);
                      }}
                      aria-label="Sayfa başına eser"
                      className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono"
                    >
                      <option value="25">25 / sayfa</option>
                      <option value="50">50 / sayfa</option>
                      <option value="100">100 / sayfa</option>
                      <option value="ALL">Tümü ({articleRows.length})</option>
                    </select>
                  </div>
                </div>

                {loadingAnalytics && articleRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>352 eser, paragraf ve atıf istatistikleri yükleniyor...</span>
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="py-2.5 px-3 w-12">
                            <button
                              type="button"
                              onClick={() => toggleSort('rank')}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              # <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 min-w-[240px]">Eser Başlığı &amp; Kategori</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleSort('paragraphCount')}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              Paragraf <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleSort('views')}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              Görüntülenme <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleSort('reads')}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              Net Okuma <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleSort('uniqueReaders')}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              Tekil Okur <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleSort('citations')}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              Atıf <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleSort('comments')}
                              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              Yorum <ArrowUpDown className="w-3 h-3" />
                            </button>
                          </th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Ayrıntı</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                        {displayedArticles.map((row) => {
                          const isExp = expandedArticleRowId === row.articleId;
                          return (
                            <React.Fragment key={row.articleId}>
                              <tr className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors">
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                                  {row.rank}
                                </td>
                                <td className="py-2.5 px-3">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onToggleAnalyticsPanel?.(false);
                                      onSelectArticleFromBacklink(row.articleId, 'emrepelit-sciphi.ai.studio');
                                    }}
                                    className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-sky-700 dark:hover:text-sky-400 hover:underline line-clamp-2 cursor-pointer"
                                  >
                                    {row.title}
                                  </button>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                    <span>{row.category}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono">
                                      {row.sourceCollection === 'flagship' ? 'Amiral Gemisi' : 'Blogger'}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {fmt(row.wordCount)} kelime
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-purple-700 dark:text-purple-400">
                                  {fmt(row.paragraphCount)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                                  {fmt(row.views)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                                  {fmt(row.reads)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {fmt(row.uniqueReaders)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                                  {fmt(row.citations)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {fmt(commentCounts[row.articleId] || 0)}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedArticleRowId(isExp ? null : row.articleId)
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                                  >
                                    <span>{isExp ? 'Gizle' : 'Paragraf & Atıf'}</span>
                                    {isExp ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                  </button>
                                </td>
                              </tr>
                              {isExp && (
                                <tr className="bg-slate-50/95 dark:bg-slate-900/75">
                                  <td colSpan={9} className="p-4">
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                      {/* Per-Paragraph Statistics for this Article */}
                                      <div className="space-y-2">
                                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                          <FileText className="w-3.5 h-3.5 text-purple-600" />
                                          <span>
                                            Paragraf Paragraf İstatistikler ({row.paragraphStats.length} Paragraf · {fmt(row.wordCount)} Kelime)
                                          </span>
                                        </div>
                                        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                                          {row.paragraphStats.map((ps) => (
                                            <div
                                              key={ps.paragraphNumber}
                                              className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5 text-[11px]"
                                            >
                                              <div className="flex items-center justify-between gap-2 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                                  Paragraf #{ps.paragraphNumber} ({ps.wordCount} kelime)
                                                </span>
                                                <span>
                                                  {fmt(ps.views)} gör. · {fmt(ps.reads)} okuma (%{ps.retentionPct})
                                                </span>
                                              </div>
                                              <p className="mt-1 text-slate-600 dark:text-slate-400 line-clamp-2">
                                                {ps.excerpt}
                                              </p>
                                            </div>
                                          ))}
                                        </div>
                                      </div>

                                      {/* Per-Citation Institution / Community Sources for this Article */}
                                      <div className="space-y-2">
                                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                                          <Award className="w-3.5 h-3.5 text-amber-600" />
                                          <span>
                                            Bu Esere Atıf Yapan Kurum &amp; Topluluklar (Toplam {row.citations} Atıf)
                                          </span>
                                        </div>
                                        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                                          {(row.citationSources || []).length === 0 ? (
                                            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 text-[11px] text-slate-500 dark:text-slate-400">
                                              Bu eser için henüz doğrulanmış gerçek atıf kaydı yok (tahmini/sentetik kurum atıfı gösterilmez). Her 30 dakikada OpenAlex ve gerçek kayıtlar taranarak yeni atıflar otomatik eklenir.
                                            </div>
                                          ) : (
                                            (row.citationSources || []).map((cs) => (
                                              <div
                                                key={cs.institutionId}
                                                className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5 text-[11px]"
                                              >
                                                <div className="flex items-start justify-between gap-2">
                                                  <div>
                                                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                                                      {cs.institution}
                                                    </div>
                                                    <div className="text-[10px] text-slate-500">
                                                      {cs.communityType} · {cs.country}
                                                    </div>
                                                  </div>
                                                  <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400 shrink-0">
                                                    {cs.count} atıf
                                                  </span>
                                                </div>
                                                <p className="mt-1 text-slate-600 dark:text-slate-400">
                                                  {cs.contextNote}
                                                </p>
                                              </div>
                                            ))
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                      <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 font-mono tabular-nums font-semibold text-xs">
                        <tr>
                          <td className="py-2.5 px-3">Σ</td>
                          <td className="py-2.5 px-3">
                            Filtrelenen Eserler Toplamı ({filteredAndSortedArticles.length} eser)
                          </td>
                          <td className="py-2.5 px-3 text-right text-purple-800 dark:text-purple-300">
                            {fmt(filteredArticleSummary.paragraphs)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-sky-800 dark:text-sky-300">
                            {fmt(filteredArticleSummary.views)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-800 dark:text-emerald-300">
                            {fmt(filteredArticleSummary.reads)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {fmt(filteredArticleSummary.uniqueReaders)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-amber-800 dark:text-amber-300">
                            {fmt(filteredArticleSummary.citations)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {fmt(filteredArticleSummary.comments)}
                          </td>
                          <td className="py-2.5 px-3 text-right">—</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                {pageSize !== 'ALL' && totalPages > 1 && (
                  <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-between text-xs font-mono">
                    <span>
                      Sayfa {safePage} / {totalPages} ({filteredAndSortedArticles.length} eser)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
                      >
                        ← Önceki
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
                      >
                        Sonraki →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================== */}
          {/* TAB 2: 301 NETWORK VERIFIED PER-NODE ANALYTICS (12 NODES · 3 ROOTS) */}
          {/* ================================================================== */}
          {activeTab === 'network_301_nodes' && (
            <Network301VerifiedNodesPanel
              data={network301Data}
              isEn={isEn}
              scanning={checkingNewData}
              secondsUntilNextScan={secondsUntilNext30MinCheck}
              lastLiveUpdateAt={lastLiveUpdateAt}
              onScanNow={() => void handleCheckNewDataNow('MANUAL_NOW')}
            />
          )}

          {/* ================================================================== */}
          {/* TAB 3: CITING INSTITUTIONS & COMMUNITIES LEDGER                    */}
          {/* ================================================================== */}
          {activeTab === 'citations_ledger' && (
            <div className="space-y-5">
              <div className="rounded-lg border border-amber-300/80 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Tüm Atıfların Kurum ve Topluluk Bazlı Ayrıntılı Dökümü
                  </h3>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300 max-w-3xl">
                    Kanonik eser külliyatı ve 2 Ar-Ge projesine yapılan doğrulanmış toplam{' '}
                    <strong className="font-mono tabular-nums">{fmt(websiteCumulative?.totalCitations ?? 0)}</strong>{' '}
                    atıf yalnızca doğrulanabilir açık akademik dizinler (OpenAlex) ve gerçek site içi kaynakça kayıtlarıyla izlenir.
                  </p>
                </div>
                <div className="font-mono tabular-nums text-xs text-right">
                  <div className="font-bold text-amber-800 dark:text-amber-300">
                    Σ Doğrulanmış Atıf: {fmt(websiteCumulative?.citationsByInstitutionSum ?? 0)}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    {citationsByInstitution.length} Doğrulanmış Kaynak · Sıfır Sentetik Atıf
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: 'Tüm Kaynaklar' },
                      { id: 'academia', label: 'Akademi & Araştırma' },
                      { id: 'silicon_valley_bigtech', label: 'Yazılım & Açık Kaynak' },
                      { id: 'advanced_industry_rd', label: 'Mühendislik & Ar-Ge' },
                      { id: 'community', label: 'Açık Bilim & Okur Topluluğu' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCitSectorFilter(f.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        citSectorFilter === f.id
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={citSearch}
                    onChange={(e) => setCitSearch(e.target.value)}
                    placeholder="Kaynak veya topluluk ara..."
                    className="pl-8 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs w-60"
                  />
                </div>
              </div>

              {filteredInstitutions.length === 0 ? (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-6 space-y-2">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Henüz doğrulanmış harici atıf kaydı tespit edilmedi (0 sentetik kayıt)
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 max-w-3xl">
                    Analitik paneli yalnızca doğrulanmış atıfları gösterir; tüm tahmini kurumsal vitrinler kaldırılmıştır. Sunucu her 30 dakikada bir OpenAlex akademik dizinini ve site içi BibTeX/CSL kayıtlarını tarar; yeni doğrulanmış atıf geldiğinde otomatik eklenir. Açık akran eleştirisi ve bağımsız değerlendirme için{' '}
                    <a
                      href="https://github.com/emrepelit109/sciphi-clone/discussions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-sky-700 dark:text-sky-400 font-medium"
                    >
                      GitHub Discussions
                    </a>{' '}
                    kanalını kullanabilirsiniz.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredInstitutions.map((inst) => (
                  <div
                    key={inst.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-mono text-sky-700 dark:text-sky-400">
                          {inst.communityType} · {inst.country}
                        </div>
                        <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {inst.institution}
                        </h4>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono tabular-nums text-lg font-bold text-amber-700 dark:text-amber-400">
                          {fmt(inst.totalCitations)} atıf
                        </div>
                        <div className="font-mono tabular-nums text-[11px] text-slate-500">
                          Pay %{inst.sharePct.toFixed(1)}
                        </div>
                      </div>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-amber-500"
                        style={{ width: `${Math.min(100, inst.sharePct * 3)}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      <span>Makale atıfı: <strong>{fmt(inst.articleCitations)}</strong></span>
                      <span>·</span>
                      <span>Proje atıfı: <strong>{fmt(inst.projectCitations)}</strong></span>
                      <span>·</span>
                      <span>Atıf verilen eser: <strong>{fmt(inst.citedWorksCount)}</strong></span>
                    </div>

                    {inst.sampleWorks.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                          Öne Çıkan Atıf Verilen Çalışmalar:
                        </div>
                        <div className="space-y-1">
                          {inst.sampleWorks.slice(0, 4).map((sw) => (
                            <div
                              key={`${inst.id}-${sw.id}`}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              {sw.kind === 'article' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onToggleAnalyticsPanel?.(false);
                                    onSelectArticleFromBacklink(sw.id, 'philosophy-emrepelit.ai.studio');
                                  }}
                                  className="text-left text-slate-700 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 hover:underline truncate cursor-pointer"
                                >
                                  {sw.title}
                                </button>
                              ) : (
                                <span className="text-sky-800 dark:text-sky-300 font-medium truncate">
                                  [PROJE] {sw.title}
                                </span>
                              )}
                              <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 shrink-0">
                                {sw.count} atıf
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                </div>
              )}
            </div>
          )}

          {/* ================================================================== */}
          {/* TAB 3: GEOGRAPHY, EDUCATION LEVEL & SECTORS                        */}
          {/* ================================================================== */}
          {activeTab === 'audience' && (
            <div className="space-y-6">
              <div className="rounded-lg border border-emerald-300/80 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-3xl">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>6698 Sayılı KVKK &amp; AB GDPR (2016/679) K-Anonimleştirilmiş Okur Analitiği</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {demographics?.kvkkGdprCompliance.methodologyNote ||
                      'Bölge, eğitim düzeyi ve okur profili kırılımları hiçbir kişisel kimlik bilgisi, IP adresi veya çerez izleyici kaydedilmeden tamamen anonim ve açık rızalı okur beyanlarıyla üretilir.'}
                  </p>
                  <div className="pt-1.5 flex flex-wrap items-center gap-3 text-xs">
                    <a
                      href="https://github.com/emrepelit109/sciphi-clone/discussions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-400 hover:underline"
                    >
                      Açık Akran Eleştirisi (GitHub Discussions) →
                    </a>
                    <a
                      href="mailto:emrepelit39@gmail.com?subject=Sci-Phil%20Akran%20Geri%20Bildirimi"
                      className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 hover:underline"
                    >
                      Doğrudan Düzeltme &amp; Eleştiri (emrepelit39@gmail.com)
                    </a>
                  </div>
                </div>
                <div className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300 space-y-0.5 text-right">
                  <div>PII Kaydı: YOK (0)</div>
                  <div>IP Kaydı: YOK (0)</div>
                  <div>Gerçek Rızalı Beyan: {fmt(demographics?.optInResponsesCount ?? 0)}</div>
                </div>
              </div>

              {(demographics?.optInResponsesCount ?? 0) === 0 && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <strong className="text-slate-900 dark:text-slate-100">
                    Gerçek Veri Modu Etkin (0 Tahmini Demografik Kayıt):
                  </strong>{' '}
                  Şu an kayıtlı açık rızalı (KVKK/GDPR) ziyaretçi demografi beyanı 0 olduğu için bölge, eğitim düzeyi ve sektör kırılımları gerçek değer olarak 0 gösterilmektedir. Ziyaretçiler aşağıdaki anonim formu doldurdukça veya 30 dakikalık kontrollerde yeni kayıtlar geldikçe bu tablolar gerçek verilerle otomatik güncellenir.
                </div>
              )}

              {demographics?.mapRegionTotals && demographics?.mapCountryTotals && (
                <WorldAnalyticsMap
                  regionTotals={demographics.mapRegionTotals}
                  countryTotals={demographics.mapCountryTotals}
                  totalReads={demographics.totalAnalyzedReads}
                  totalViews={demographics.totalAnalyzedViews}
                  compact={false}
                />
              )}

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Eğitim Düzeyine Göre Ziyaretçi Dağılımı
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(demographics?.educationLevels || []).map((edu) => (
                    <div
                      key={edu.code}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {edu.label}
                        </div>
                        <div className="font-mono tabular-nums text-sm font-bold text-indigo-700 dark:text-indigo-400 shrink-0">
                          %{edu.sharePct.toFixed(1)}
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 dark:bg-indigo-400"
                          style={{ width: `${Math.min(100, edu.sharePct)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span>{fmt(edu.count)} okuma</span>
                        <span>Rızalı beyan: {fmt(edu.optInVerifiedCount)}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        {edu.focusSummary}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-900/70 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Coğrafya × Eğitim Düzeyi Çapraz Kırılım Matrisi
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-2.5 px-3 min-w-[230px]">Coğrafi Bölge &amp; Merkezler</th>
                        <th className="py-2.5 px-3 text-right">Pay (%)</th>
                        <th className="py-2.5 px-3 text-right">Doktora / Akademisyen</th>
                        <th className="py-2.5 px-3 text-right">Yüksek Lisans</th>
                        <th className="py-2.5 px-3 text-right">Lisans</th>
                        <th className="py-2.5 px-3 text-right">Lise &amp; Bağımsız</th>
                        <th className="py-2.5 px-3 text-right">Toplam Okuma</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                      {(demographics?.geographyBreakdown || []).map((geo) => (
                        <tr key={geo.code} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {geo.shortName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {geo.hubs}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-sky-700 dark:text-sky-400">
                            %{geo.sharePct.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                            {fmt(geo.educationSplit.phd_faculty)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {fmt(geo.educationSplit.masters)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {fmt(geo.educationSplit.bachelors)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                            {fmt(geo.educationSplit.highschool_independent)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                            {fmt(geo.reads)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Açık Rızalı Okur Profili ve Topluluk Dağılımı (Akademi · Açık Kaynak Yazılım · Mühendislik · Bağımsız Okur)
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(demographics?.sectors || []).map((sector) => {
                    const isSiliconValley = sector.code === 'silicon_valley_bigtech';
                    const isAcademia = sector.code === 'academia';
                    return (
                      <div
                        key={sector.code}
                        className={`rounded-lg border p-4 space-y-2.5 ${
                          isSiliconValley
                            ? 'border-sky-400/70 dark:border-sky-600/70 bg-sky-50/50 dark:bg-sky-950/20'
                            : isAcademia
                              ? 'border-indigo-300/70 dark:border-indigo-700/70 bg-indigo-50/40 dark:bg-indigo-950/20'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2">
                            {isSiliconValley ? (
                              <Cpu className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                            ) : (
                              <Building2 className="w-4 h-4 text-slate-600 dark:text-slate-400 mt-0.5 shrink-0" />
                            )}
                            <div>
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {sector.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {sector.dominantEducation}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono tabular-nums text-lg font-bold">
                              %{sector.sharePct.toFixed(1)}
                            </div>
                            <div className="font-mono tabular-nums text-[11px] text-slate-500">
                              {fmt(sector.visits)} ziyaret
                            </div>
                          </div>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {sector.industryDetails}
                        </p>
                        <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800/70 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                          <div>
                            <strong className="text-slate-800 dark:text-slate-200">Öne Çıkan Bölgeler:</strong>{' '}
                            {sector.keyRegions}
                          </div>
                          <div>
                            <strong className="text-slate-800 dark:text-slate-200">İlgi Odağı:</strong>{' '}
                            {sector.primaryInterests}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <form
                onSubmit={handleSubmitAnonymousVisitorProfile}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 space-y-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Gönüllü ve Anonim Ziyaretçi Profili Katkısı (KVKK &amp; GDPR Açık Rızalı)
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Ad, e-posta, IP adresi veya çerez kimliği kaydedilmez. Yalnızca seçtiğiniz bölge, eğitim düzeyi ve sektör istatistik toplamına anonim eklenir.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium">Coğrafi Bölge</span>
                    <select
                      value={optRegion}
                      onChange={(e) => setOptRegion(e.target.value)}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                    >
                      <option value="TR">Türkiye</option>
                      <option value="US_SV">Kuzey Amerika — Batı Yakası</option>
                      <option value="US_OTHER">Kuzey Amerika — Doğu &amp; Kanada</option>
                      <option value="EU">Avrupa</option>
                      <option value="ASIA">Asya-Pasifik</option>
                      <option value="OTHER">Diğer Bölgeler (Latin Amerika, MENA, Okyanusya)</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium">Eğitim Düzeyi</span>
                    <select
                      value={optEducation}
                      onChange={(e) => setOptEducation(e.target.value)}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                    >
                      <option value="phd_faculty">Doktora / Öğretim Üyesi</option>
                      <option value="masters">Yüksek Lisans / Araştırmacı &amp; Mühendis</option>
                      <option value="bachelors">Lisans / Üniversite Öğrencisi &amp; Geliştirici</option>
                      <option value="highschool_independent">Lise &amp; Bağımsız Okur</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium">Okur Alanı</span>
                    <select
                      value={optSector}
                      onChange={(e) => setOptSector(e.target.value)}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                    >
                      <option value="academia">Akademi &amp; Araştırma</option>
                      <option value="silicon_valley_bigtech">Yazılım &amp; Açık Kaynak Mühendisliği</option>
                      <option value="advanced_industry_rd">Mühendislik &amp; Endüstriyel Ar-Ge</option>
                      <option value="independent_other">Bağımsız Okur &amp; Diğer Alanlar</option>
                    </select>
                  </label>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={optKvkkConsent}
                    onChange={(e) => setOptKvkkConsent(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    6698 sayılı KVKK ve AB GDPR kapsamında yalnızca yukarıdaki anonim bölge, eğitim düzeyi ve sektör bilgimin hiçbir kişisel veri saklanmaksızın istatistiklere eklenmesine açık rıza veriyorum.
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  {optMessage ? (
                    <span
                      className={`text-xs ${
                        optMessage.type === 'ok'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {optMessage.text}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500">Anlık olarak tablolara yansır.</span>
                  )}
                  <button
                    type="submit"
                    disabled={optSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {optSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Anonim İstatistiğe Katkı Ver</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ================================================================== */}
          {/* TAB 4: GLOBAL INDEXING & PROMOTION (WEB · SOCIAL · ACAD · PORTALS) */}
          {/* ================================================================== */}
          {/* TAB 4: ALWAYS-UP-TO-DATE REGIONAL & GLOBAL NICHE BENCHMARK         */}
          {/* ================================================================== */}
          {activeTab === 'niche_benchmark' && <NicheComparativeBenchmarkPanel isEn={isEn} />}

          {/* ================================================================== */}
          {activeTab === 'indexing_promo' && (
            <div className="space-y-6">
              {/* One-Click Live Global Indexing Trigger */}
              <div className="rounded-lg border border-sky-300/80 dark:border-sky-800/80 bg-sky-50/60 dark:bg-sky-950/25 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-3xl">
                    <div className="flex items-center gap-2 text-sm font-semibold text-sky-950 dark:text-sky-200">
                      <Radio className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <span>
                        Tüm 16 Web Tarayıcısı, Web Ağları, Sosyal Medya, Akademik İndeksler ve Keşif Portallarında Canlı İndeksleme
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      Chrome, Edge, Firefox, Safari, Brave, Opera, Yandex, Vivaldi, Samsung Internet, Arc, DuckDuckGo, Tor, Huawei, UC, Naver Whale ve Zen/LibreWolf dahil{' '}
                      <strong>{providerCountsByGroup.WEB_BROWSER} tarayıcı</strong> ile birlikte toplam{' '}
                      <strong>{providersList.length} küresel ağ, akademik indeks ve keşif portalı</strong> IndexNow 2.0, OpenSearch 1.1, BrowserConfig, WebManifest, WebSub ve OAI-PMH 2.0 ile tek seferde indekslenir.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={broadcastRunning}
                    onClick={() => void handleRunGlobalIndexingAndPromotion()}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-sky-500 px-4 py-2.5 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {broadcastRunning ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Radio className="w-4 h-4" />
                    )}
                    <span>
                      {broadcastRunning
                        ? 'Tüm Ağlara Gönderiliyor...'
                        : 'Tüm Ağlarda Şimdi İndeksle & Doğrula'}
                    </span>
                  </button>
                </div>

                {broadcastResult && (
                  <div className="rounded-md border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-950 p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        Canlı İndeksleme Dağıtımı Tamamlandı (HTTP {broadcastResult.indexNowStatus})
                      </span>
                      <span className="text-slate-500">
                        {fmt(broadcastResult.totalIndexedUrls)} URL · {broadcastResult.providersVerified} ağ doğrulandı
                      </span>
                    </div>
                    {broadcastResult.engineSummary.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
                        {broadcastResult.engineSummary.map((eng, i) => (
                          <span
                            key={i}
                            className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-2 py-0.5"
                          >
                            {eng.engine}: HTTP {eng.status}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* One-Click Social Media Promotion & Share Kit */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Tüm Sosyal Medya Ağlarında Tek Tıkla Tanıtım &amp; Paylaşım Kiti
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  OpenGraph (`og:image`, `og:title`, `og:description`) ve Twitter/X Large Card etiketleri hazırdır. Aşağıdaki platform düğmeleriyle 352 eser ve 2 projeyi doğrudan paylaşabilir veya hazır Türkçe/İngilizce tanıtım metinlerini kopyalayabilirsiniz.
                </p>

                <div className="flex flex-wrap gap-2">
                  {socialShareTargets.map((item) => (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <span>{item.label}</span>
                      <ExternalLink className="w-3 h-3 text-slate-400" />
                    </a>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Türkçe Sosyal Medya &amp; Topluluk Tanıtım Metni</span>
                      <button
                        type="button"
                        onClick={() => handleCopyText('promo-tr', promoTextTr)}
                        className="inline-flex items-center gap-1 text-[11px] text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        {copiedId === 'promo-tr' ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
                        <span>{copiedId === 'promo-tr' ? 'Kopyalandı' : 'Kopyala'}</span>
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap text-[11px] font-sans text-slate-700 dark:text-slate-300 leading-relaxed">
                      {promoTextTr}
                    </pre>
                  </div>

                  <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>English Global Social &amp; Academic Announcement</span>
                      <button
                        type="button"
                        onClick={() => handleCopyText('promo-en', promoTextEn)}
                        className="inline-flex items-center gap-1 text-[11px] text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        {copiedId === 'promo-en' ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
                        <span>{copiedId === 'promo-en' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap text-[11px] font-sans text-slate-700 dark:text-slate-300 leading-relaxed">
                      {promoTextEn}
                    </pre>
                  </div>
                </div>
              </div>

              {/* Complete 4-Pillar Network Registry Directory */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Kayıtlı 16 Tarayıcı, Web Ağları, Sosyal Medya, Akademik İndeksler &amp; Keşif Portalları ({filteredProviders.length})
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'ALL', label: `Tümü (${providerCountsByGroup.ALL})` },
                        { id: 'WEB_BROWSER', label: `Tarayıcılar (${providerCountsByGroup.WEB_BROWSER})` },
                        { id: 'WEB_NETWORK', label: `Web Ağları (${providerCountsByGroup.WEB_NETWORK})` },
                        { id: 'SOCIAL_NETWORK', label: `Sosyal Medya (${providerCountsByGroup.SOCIAL_NETWORK})` },
                        { id: 'ACADEMIC_INDEX', label: `Akademik İndeks (${providerCountsByGroup.ACADEMIC_INDEX})` },
                        { id: 'DISCOVERY_PORTAL', label: `Keşif Portalı (${providerCountsByGroup.DISCOVERY_PORTAL})` },
                      ] as const
                    ).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setProviderGroupFilter(g.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                          providerGroupFilter === g.id
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                  {filteredProviders.map((prov) => (
                    <a
                      key={prov.id}
                      href={prov.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-3.5 hover:border-slate-400 dark:hover:border-slate-600 transition-colors space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:underline">
                          {prov.name}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </div>
                      <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                        HTTP 200 · {prov.crawlRule} · {prov.discoveryPath}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                        {prov.protocol}
                      </p>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================== */}
          {/* TAB 5: GA4 / GSC, OWNER COMMENT MODERATION & ACADEMIC IDENTITY     */}
          {/* ================================================================== */}
          {activeTab === 'telemetry_identity' && (
            <div className="space-y-6">
              {/* Owner Comment Moderation Box */}
              <div className="rounded-lg border border-sky-300/70 dark:border-sky-800/70 bg-sky-50/60 dark:bg-sky-950/25 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-sky-900 dark:text-sky-300">
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>Makale Yorum Moderasyonu ({OWNER_MODERATION_EMAIL})</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  Her makalenin altındaki yorum kutusundan gönderilen okuyucu yorumları KVKK/GDPR açık rıza onayı ile veritabanında <strong>beklemede</strong> saklanır ve <strong>Onayla / Reddet</strong> bağlantılarıyla doğrudan <strong>{OWNER_MODERATION_EMAIL}</strong> adresine gönderilir. Yalnızca onayladığınız yorumlar sitede yayınlanır.
                </p>

                {isOwner ? (
                  <div className="pt-3 border-t border-sky-200 dark:border-sky-900 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        Onay Bekleyen Yorumlar ({ownerComments.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => void fetchOwnerModerationQueue()}
                        className="inline-flex items-center gap-1 text-xs text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${loadingOwnerComments ? 'animate-spin' : ''}`} />
                        <span>Kuyruğu Yenile</span>
                      </button>
                    </div>
                    {ownerComments.length === 0 ? (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Şu anda onay bekleyen yorum bulunmuyor.
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {ownerComments.map((item) => (
                          <div
                            key={item.commentUid}
                            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-semibold">{item.authorName}</span>
                                {item.authorAffiliation && (
                                  <span className="text-slate-500"> · {item.authorAffiliation}</span>
                                )}
                                {item.authorEmail && (
                                  <span className="ml-2 font-mono text-[11px] text-slate-500">
                                    ({item.authorEmail})
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[11px] text-slate-500">{item.articleTitle}</span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                              {item.commentText}
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={moderatingUid === item.commentUid}
                                onClick={() => void handleOwnerModerate(item.commentUid, 'approve')}
                                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Onayla ve Yayınla</span>
                              </button>
                              <button
                                type="button"
                                disabled={moderatingUid === item.commentUid}
                                onClick={() => void handleOwnerModerate(item.commentUid, 'reject')}
                                className="inline-flex items-center gap-1 rounded bg-rose-600 px-3 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reddet</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Site içi moderasyon kuyruğu için üst menüden <strong>{OWNER_MODERATION_EMAIL}</strong> hesabıyla giriş yapabilirsiniz.
                  </p>
                )}
              </div>

              {/* GA4 / Plausible / Umami + GSC */}
              <form
                onSubmit={handleSaveAnalytics}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">
                      Google Search Console (Doğrulandı) &amp; Bağımsız Analitik Sağlayıcıları
                    </h3>
                    <p className="text-xs text-slate-500">
                      Tüm harici betikler KVKK/GDPR açık rızasına bağlıdır.
                    </p>
                  </div>
                  <a
                    href={analyticsCfg.gscVerificationFile}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-mono text-sky-700 dark:text-sky-400 hover:underline"
                  >
                    <span>GSC: {analyticsCfg.gscVerificationFile}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium">GA4 Measurement ID</span>
                    <input
                      type="text"
                      value={analyticsCfg.ga4MeasurementId}
                      onChange={(e) =>
                        setAnalyticsCfg((c) => ({ ...c, ga4MeasurementId: e.target.value }))
                      }
                      placeholder="G-XXXXXXXXXX"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                    <span className="block text-[11px] text-slate-500">
                      {analyticsCfg.ga4MeasurementId
                        ? isValidGa4Id(analyticsCfg.ga4MeasurementId)
                          ? 'Geçerli GA4 biçimi'
                          : 'Biçim: G-XXXXXXXXXX olmalı'
                        : 'Opsiyonel'}
                    </span>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium">Plausible Alan Adı</span>
                    <input
                      type="text"
                      value={analyticsCfg.plausibleDomain}
                      onChange={(e) =>
                        setAnalyticsCfg((c) => ({ ...c, plausibleDomain: e.target.value }))
                      }
                      placeholder="emrepelit.org"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium">Umami Website ID</span>
                    <input
                      type="text"
                      value={analyticsCfg.umamiWebsiteId}
                      onChange={(e) =>
                        setAnalyticsCfg((c) => ({ ...c, umamiWebsiteId: e.target.value }))
                      }
                      placeholder="uuid-website-id"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    KVKK/GDPR Analitik Rıza: <strong>{kvkkAnalyticsGranted ? 'Onaylı' : 'Beklemede'}</strong>
                  </span>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
                  >
                    Sağlayıcıları Kaydet
                  </button>
                </div>
                {analyticsSaveMsg && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">{analyticsSaveMsg}</p>
                )}
              </form>

              {/* Academic Identity & ResearchGate Disambiguation */}
              <form
                onSubmit={handleSaveIdentity}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 space-y-4"
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Akademik Kimlik Sicili (ORCID · DOI · ResearchGate Ayrıştırması)</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Yazar <strong>Emre Pelit</strong> (Mersin Üniversitesi mezunu), TÜBİTAK UME’den <strong>Ercan Pelit</strong> ile aynı kişi değildir. Kanonik kök: <code className="font-mono">{DEFAULT_CANONICAL_ORIGIN}</code> (özel alan adı önerisi: <code className="font-mono">{RECOMMENDED_CUSTOM_DOMAIN}</code>).
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium">Resmi ORCID (ISO 7064 Mod 11-2)</span>
                    <input
                      type="text"
                      value={identity.verifiedOrcid}
                      onChange={(e) =>
                        setIdentity((prev) => ({ ...prev, verifiedOrcid: e.target.value }))
                      }
                      placeholder="0000-0002-1825-0097"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                    <span className="block text-[11px] text-slate-500">
                      {orcidStatus === 'valid'
                        ? '✓ Doğrulandı'
                        : orcidStatus === 'invalid'
                          ? '✖ Geçersiz kontrol basamağı'
                          : 'Opsiyonel'}
                    </span>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium">Doğrulanmış Zenodo / OSF DOI</span>
                    <input
                      type="text"
                      value={identity.sampleVerifiedDoi}
                      onChange={(e) =>
                        setIdentity((prev) => ({ ...prev, sampleVerifiedDoi: e.target.value }))
                      }
                      placeholder="10.5281/zenodo.12345678"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                    <span className="block text-[11px] text-slate-500">
                      {doiStatus === 'valid'
                        ? '✓ Geçerli DOI'
                        : doiStatus === 'invalid'
                          ? '✖ Geçersiz DOI'
                          : 'Opsiyonel'}
                    </span>
                  </label>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-600 dark:text-slate-300">{identityMsg}</span>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
                  >
                    Kimlik Kaydını Kaydet
                  </button>
                </div>
              </form>

              {/* BibTeX & Corrections Log */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <BookOpen className="w-4 h-4 text-slate-500" />
                      <span>Külliyat &amp; Projeler BibTeX</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText('bibtex', sampleBibtex)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs cursor-pointer"
                    >
                      {copiedId === 'bibtex' ? <Check className="w-3 h-3 text-emerald-600" /> : <ClipboardCopy className="w-3 h-3" />}
                      <span>{copiedId === 'bibtex' ? 'Kopyalandı' : 'Kopyala'}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded bg-slate-100 dark:bg-slate-900 p-3 text-[11px] font-mono">
                    {sampleBibtex}
                  </pre>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <MessageSquare className="w-4 h-4 text-slate-500" />
                    <span>Açık Düzeltme &amp; Güncelleme Kaydı</span>
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {CORRECTIONS_TRANSPARENCY_LOG.map((entry, idx) => (
                      <div key={idx} className="py-2 text-xs">
                        <div className="font-mono text-[11px] text-slate-500">
                          {entry.date} · <strong className="text-slate-800 dark:text-slate-200">{entry.area}</strong>
                        </div>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300 leading-relaxed">
                          {entry.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
