export type Network301LineageKey = 'blogger_root' | 'sciphi_root' | 'grok_root';

export interface Network301NodeDefinition {
  id: string;
  domain: string;
  url: string;
  displayName: string;
  lineageKey: Network301LineageKey;
  lineageLabelTr: string;
  lineageLabelEn: string;
  parentDomain: string | null;
  isRootOrigin: boolean;
  roleTr: string;
  roleEn: string;
  expectedStatus: 'LIVE_MAIN_HUB' | 'LIVE_BLOGGER_SOURCE' | 'LIVE_GITHUB_NODE' | 'REDIRECT_301_NODE';
  expectedHttpCode: number;
  redirectTarget: string | null;
  launchDate: string;
}

export interface Network301LiveProbeResult {
  domain: string;
  reachable: boolean;
  httpStatus: number | null;
  redirectLocation: string | null;
  latencyMs: number | null;
  verifiedAt: string;
  probeNote: string;
}

export interface Network301GitHubVerifiedMeta {
  checkedAt: string | null;
  reachable: boolean;
  publicRepos: number;
  followers: number;
  following: number;
  updatedAt: string | null;
  profileUrl: string;
}

export interface Network301VerifiedNodeMetrics {
  id: string;
  domain: string;
  url: string;
  displayName: string;
  lineageKey: Network301LineageKey;
  lineageLabelTr: string;
  lineageLabelEn: string;
  parentDomain: string | null;
  isRootOrigin: boolean;
  roleTr: string;
  roleEn: string;
  expectedStatus: Network301NodeDefinition['expectedStatus'];
  launchDate: string;
  firstVerifiedEventAt: string | null;
  verifiedContentCount: number;
  verifiedContentLabelTr: string;
  verifiedProjectsCount: number;
  ownPanelWorksCount?: number;
  ownPanelBaselineViews?: number;
  ownPanelBaselineReads?: number;
  liveDeltaViews?: number;
  liveDeltaReads?: number;
  verifiedViews: number;
  verifiedReads: number;
  verifiedUniqueReaders: number;
  verifiedReadingMinutes: number;
  verifiedAudioMinutes: number;
  verifiedVideoPlays: number;
  verifiedVideoWatchSeconds: number;
  verifiedSimulatorRuns: number;
  verifiedCitations: number;
  verifiedEventCount: number;
  latestEventAt: string | null;
  liveProbe: Network301LiveProbeResult;
  last30MinDelta: {
    hasNewData: boolean;
    newContent: number;
    newViews: number;
    newReads: number;
    newSimulatorRuns: number;
    newVideoPlays: number;
    newCitations: number;
    httpStatusChanged: boolean;
  };
  shareOfVerifiedReadsPct: number;
  shareOfVerifiedViewsPct: number;
}

export interface Network301LineageSummary {
  lineageKey: Network301LineageKey;
  rootDomain: string;
  labelTr: string;
  labelEn: string;
  descriptionTr: string;
  nodesCount: number;
  liveHttp200Count: number;
  redirect301Count: number;
  verifiedContentTotal: number;
  verifiedViews: number;
  verifiedReads: number;
  verifiedUniqueReaders?: number;
  verifiedReadingMinutes?: number;
  verifiedAudioMinutes?: number;
  verifiedSimulatorRuns: number;
  verifiedVideoPlays: number;
  verifiedCitations: number;
  verifiedEvents: number;
  nodeDomains: string[];
}

export interface Network301RecentVerifiedEvent {
  id: string;
  domain: string;
  lineageKey: Network301LineageKey;
  eventType: string;
  articleId: string;
  summary: string;
  viewsDelta: number;
  readsDelta: number;
  simulatorRunsDelta: number;
  videoPlaysDelta: number;
  citationsDelta: number;
  createdAt: string;
}

export interface Network301VerifiedPayload {
  success: true;
  dataIntegrityMode: 'REAL_VERIFIED_301_NODES_ONLY';
  intervalMinutes: 30;
  earliestNodeLaunchDate: string;
  lastScannedAt: string | null;
  nextScheduledScanAt: string;
  totalNodesCount: number;
  liveReachableNodesCount: number;
  totalVerifiedContentCount: number;
  totalVerifiedViews: number;
  totalVerifiedReads: number;
  totalVerifiedUniqueReaders: number;
  totalVerifiedReadingMinutes: number;
  totalVerifiedAudioMinutes: number;
  totalVerifiedSimulatorRuns: number;
  totalVerifiedVideoPlays: number;
  totalVerifiedVideoWatchSeconds: number;
  totalVerifiedCitations: number;
  totalVerifiedEvents: number;
  totalVerifiedBloggerArticles: number;
  totalVerifiedFlagshipArticles: number;
  totalVerifiedProjects: number;
  arithmeticVerified: boolean;
  githubVerified: Network301GitHubVerifiedMeta;
  lineages: Network301LineageSummary[];
  nodes: Network301VerifiedNodeMetrics[];
  recentEvents: Network301RecentVerifiedEvent[];
  lastScanHasNewData: boolean;
  lastScanSummaryTr: string;
}

export const NETWORK_301_NODE_DEFINITIONS: Network301NodeDefinition[] = [
  // ======================== 1. BLOGGER ROOT LINEAGE ========================
  {
    id: 'node-blogspot-root',
    domain: 'emrepelit7337.blogspot.com',
    url: 'https://emrepelit7337.blogspot.com',
    displayName: 'emrepelit7337.blogspot.com (Blogger Kök Arşivi)',
    lineageKey: 'blogger_root',
    lineageLabelTr: 'emrepelit7337.blogspot.com (Blogger Kökeni)',
    lineageLabelEn: 'emrepelit7337.blogspot.com (Blogger Origin)',
    parentDomain: null,
    isRootOrigin: true,
    roleTr: 'Kök Blogger CMS Kaynak Düğümü (Canlı Makale Akışı)',
    roleEn: 'Root Blogger CMS Origin Node (Live Article Feed)',
    expectedStatus: 'LIVE_BLOGGER_SOURCE',
    expectedHttpCode: 200,
    redirectTarget: null,
    launchDate: '24 Nisan 2026',
  },

  // ======================== 2. SCI-PHI.AI.STUDIO ROOT & DERIVED LINEAGE ========================
  {
    id: 'node-philosophy-hub',
    domain: 'philosophy-emrepelit.ai.studio',
    url: 'https://philosophy-emrepelit.ai.studio',
    displayName: 'philosophy-emrepelit.ai.studio (Birincil Kanonik Ana Hub)',
    lineageKey: 'sciphi_root',
    lineageLabelTr: 'sci-phi.ai.studio ve Türev Düğümler',
    lineageLabelEn: 'sci-phi.ai.studio & Derived Nodes',
    parentDomain: 'sci-phi.ai.studio',
    isRootOrigin: false,
    roleTr: 'Birincil Kanonik Ana Hub (HTTP 200 · Tüm 301 Ağı Hedefi)',
    roleEn: 'Primary Canonical Main Hub (HTTP 200 · 301 Network Consolidation Target)',
    expectedStatus: 'LIVE_MAIN_HUB',
    expectedHttpCode: 200,
    redirectTarget: null,
    launchDate: '24 Nisan 2026',
  },
  {
    id: 'node-emrepelit-sciphi-derived',
    domain: 'emrepelit-sciphi.ai.studio',
    url: 'https://emrepelit-sciphi.ai.studio',
    displayName: 'emrepelit-sciphi.ai.studio (301 Ağı Yönlendirme Düğümü)',
    lineageKey: 'sciphi_root',
    lineageLabelTr: 'sci-phi.ai.studio ve Türev Düğümler',
    lineageLabelEn: 'sci-phi.ai.studio & Derived Nodes',
    parentDomain: 'sci-phi.ai.studio',
    isRootOrigin: false,
    roleTr: '301 Ağı Düğümü (301 & rel="canonical" → philosophy-emrepelit.ai.studio Ana Hub)',
    roleEn: '301 Network Node (301 & rel="canonical" → philosophy-emrepelit.ai.studio Main Hub)',
    expectedStatus: 'REDIRECT_301_NODE',
    expectedHttpCode: 301,
    redirectTarget: 'https://philosophy-emrepelit.ai.studio',
    launchDate: '24 Nisan 2026',
  },
  {
    id: 'node-sciphi-root',
    domain: 'sci-phi.ai.studio',
    url: 'https://sci-phi.ai.studio',
    displayName: 'sci-phi.ai.studio (AI Studio Kök Düğümü)',
    lineageKey: 'sciphi_root',
    lineageLabelTr: 'sci-phi.ai.studio ve Türev Düğümler',
    lineageLabelEn: 'sci-phi.ai.studio & Derived Nodes',
    parentDomain: null,
    isRootOrigin: true,
    roleTr: 'Kök AI Studio Düğümü (301 → philosophy-emrepelit.ai.studio Ana Hub)',
    roleEn: 'Root AI Studio Node (301 → philosophy-emrepelit.ai.studio Main Hub)',
    expectedStatus: 'REDIRECT_301_NODE',
    expectedHttpCode: 301,
    redirectTarget: 'https://philosophy-emrepelit.ai.studio',
    launchDate: '24 Nisan 2026',
  },
  {
    id: 'node-sciphil-derived',
    domain: 'sci-phil.ai.studio',
    url: 'https://sci-phil.ai.studio',
    displayName: 'sci-phil.ai.studio',
    lineageKey: 'sciphi_root',
    lineageLabelTr: 'sci-phi.ai.studio ve Türev Düğümler',
    lineageLabelEn: 'sci-phi.ai.studio & Derived Nodes',
    parentDomain: 'sci-phi.ai.studio',
    isRootOrigin: false,
    roleTr: 'Türev 301 Yönlendirme Düğümü (→ philosophy-emrepelit.ai.studio)',
    roleEn: 'Derived 301 Redirect Node (→ philosophy-emrepelit.ai.studio)',
    expectedStatus: 'REDIRECT_301_NODE',
    expectedHttpCode: 301,
    redirectTarget: 'https://philosophy-emrepelit.ai.studio',
    launchDate: '24 Nisan 2026',
  },
  {
    id: 'node-emrepelit-sci-phi-derived',
    domain: 'emrepelit-sci-phi.ai.studio',
    url: 'https://emrepelit-sci-phi.ai.studio',
    displayName: 'emrepelit-sci-phi.ai.studio',
    lineageKey: 'sciphi_root',
    lineageLabelTr: 'sci-phi.ai.studio ve Türev Düğümler',
    lineageLabelEn: 'sci-phi.ai.studio & Derived Nodes',
    parentDomain: 'sci-phi.ai.studio',
    isRootOrigin: false,
    roleTr: 'Tireli Türev 301 Düğümü (→ philosophy-emrepelit.ai.studio)',
    roleEn: 'Hyphenated Derived 301 Node (→ philosophy-emrepelit.ai.studio)',
    expectedStatus: 'REDIRECT_301_NODE',
    expectedHttpCode: 301,
    redirectTarget: 'https://philosophy-emrepelit.ai.studio',
    launchDate: '24 Nisan 2026',
  },
  {
    id: 'node-emre-pelit-sciphil-derived',
    domain: 'emre-pelit-sci-phil.ai.studio',
    url: 'https://emre-pelit-sci-phil.ai.studio',
    displayName: 'emre-pelit-sci-phil.ai.studio',
    lineageKey: 'sciphi_root',
    lineageLabelTr: 'sci-phi.ai.studio ve Türev Düğümler',
    lineageLabelEn: 'sci-phi.ai.studio & Derived Nodes',
    parentDomain: 'sci-phi.ai.studio',
    isRootOrigin: false,
    roleTr: 'Tam İsim Türev 301 Düğümü (→ philosophy-emrepelit.ai.studio)',
    roleEn: 'Full-Name Derived 301 Node (→ philosophy-emrepelit.ai.studio)',
    expectedStatus: 'REDIRECT_301_NODE',
    expectedHttpCode: 301,
    redirectTarget: 'https://philosophy-emrepelit.ai.studio',
    launchDate: '24 Nisan 2026',
  },

  // ======================== 3. SCIENCE-PHILOSOPHY.GROK.ME ROOT & DERIVED LINEAGE ========================
  {
    id: 'node-grok-root',
    domain: 'science-philosophy.grok.me',
    url: 'https://science-philosophy.grok.me',
    displayName: 'science-philosophy.grok.me (Grok.me Kök Düğümü)',
    lineageKey: 'grok_root',
    lineageLabelTr: 'science-philosophy.grok.me ve Türev Düğümler',
    lineageLabelEn: 'science-philosophy.grok.me & Derived Nodes',
    parentDomain: null,
    isRootOrigin: true,
    roleTr: 'Kök Grok.me Düğümü (301 → philosophy-emrepelit.ai.studio)',
    roleEn: 'Root Grok.me Node (301 → philosophy-emrepelit.ai.studio)',
    expectedStatus: 'REDIRECT_301_NODE',
    expectedHttpCode: 301,
    redirectTarget: 'https://philosophy-emrepelit.ai.studio',
    launchDate: '24 Nisan 2026',
  },
  {
    id: 'node-sp-aistudio-derived',
    domain: 'science-philosophy.ai.studio',
    url: 'https://science-philosophy.ai.studio',
    displayName: 'science-philosophy.ai.studio',
    lineageKey: 'grok_root',
    lineageLabelTr: 'science-philosophy.grok.me ve Türev Düğümler',
    lineageLabelEn: 'science-philosophy.grok.me & Derived Nodes',
    parentDomain: 'science-philosophy.grok.me',
    isRootOrigin: false,
    roleTr: 'Türev 301 Düğümü (→ philosophy-emrepelit.ai.studio)',
    roleEn: 'Derived 301 Node (→ philosophy-emrepelit.ai.studio)',
    expectedStatus: 'REDIRECT_301_NODE',
    expectedHttpCode: 301,
    redirectTarget: 'https://philosophy-emrepelit.ai.studio',
    launchDate: '24 Nisan 2026',
  },
  {
    id: 'node-sp-emrepelit-derived',
    domain: 'science-philosophy-emre-pelit.ai.studio',
    url: 'https://science-philosophy-emre-pelit.ai.studio',
    displayName: 'science-philosophy-emre-pelit.ai.studio',
    lineageKey: 'grok_root',
    lineageLabelTr: 'science-philosophy.grok.me ve Türev Düğümler',
    lineageLabelEn: 'science-philosophy.grok.me & Derived Nodes',
    parentDomain: 'science-philosophy.grok.me',
    isRootOrigin: false,
    roleTr: 'Türev 301 Düğümü (→ philosophy-emrepelit.ai.studio)',
    roleEn: 'Derived 301 Node (→ philosophy-emrepelit.ai.studio)',
    expectedStatus: 'REDIRECT_301_NODE',
    expectedHttpCode: 301,
    redirectTarget: 'https://philosophy-emrepelit.ai.studio',
    launchDate: '24 Nisan 2026',
  },
  {
    id: 'node-ghpages-derived',
    domain: 'emrepelit.github.io/science-philosophy',
    url: 'https://emrepelit.github.io/science-philosophy',
    displayName: 'emrepelit.github.io/science-philosophy',
    lineageKey: 'grok_root',
    lineageLabelTr: 'science-philosophy.grok.me ve Türev Düğümler',
    lineageLabelEn: 'science-philosophy.grok.me & Derived Nodes',
    parentDomain: 'science-philosophy.grok.me',
    isRootOrigin: false,
    roleTr: 'GitHub Pages Türev 301 Düğümü (→ philosophy-emrepelit.ai.studio)',
    roleEn: 'GitHub Pages Derived 301 Node (→ philosophy-emrepelit.ai.studio)',
    expectedStatus: 'REDIRECT_301_NODE',
    expectedHttpCode: 301,
    redirectTarget: 'https://philosophy-emrepelit.ai.studio',
    launchDate: '24 Nisan 2026',
  },
  {
    id: 'node-github-profile-derived',
    domain: 'github.com/33EmrePelit33',
    url: 'https://github.com/33EmrePelit33',
    displayName: 'github.com/33EmrePelit33 (Açık Kaynak Kod Düğümü)',
    lineageKey: 'grok_root',
    lineageLabelTr: 'science-philosophy.grok.me ve Türev Düğümler',
    lineageLabelEn: 'science-philosophy.grok.me & Derived Nodes',
    parentDomain: 'science-philosophy.grok.me',
    isRootOrigin: false,
    roleTr: 'Canlı GitHub Açık Kaynak Ar-Ge Düğümü (SciPhi-Clone & HOLO-KAPU · Kanonik → philosophy-emrepelit.ai.studio)',
    roleEn: 'Live GitHub Open-Source R&D Node (SciPhi-Clone & HOLO-KAPU · Canonical → philosophy-emrepelit.ai.studio)',
    expectedStatus: 'LIVE_GITHUB_NODE',
    expectedHttpCode: 200,
    redirectTarget: null,
    launchDate: '24 Nisan 2026',
  },
];

const NODE_DEF_BY_DOMAIN = new Map<string, Network301NodeDefinition>(
  NETWORK_301_NODE_DEFINITIONS.map((d) => [d.domain.toLowerCase(), d])
);

export function normalize301NodeDomain(rawDomain: string | null | undefined): string {
  const cleaned = String(rawDomain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
  if (!cleaned) return 'philosophy-emrepelit.ai.studio';
  if (NODE_DEF_BY_DOMAIN.has(cleaned)) return cleaned;
  if (cleaned === 'emre-pelit-sci-phi.ai.studio') return 'emrepelit-sci-phi.ai.studio';
  if (cleaned === 'sciphi.ai.studio') return 'sci-phi.ai.studio';
  if (cleaned.startsWith('github.com/33emrepelit33')) return 'github.com/33EmrePelit33';
  if (cleaned.startsWith('emrepelit.github.io')) return 'emrepelit.github.io/science-philosophy';
  if (cleaned.includes('blogspot.com')) return 'emrepelit7337.blogspot.com';
  if (cleaned.includes('grok.me')) return 'science-philosophy.grok.me';
  if (cleaned.includes('localhost') || cleaned.includes('127.0.0.1') || cleaned.includes('.run.app')) {
    return 'philosophy-emrepelit.ai.studio';
  }
  return 'philosophy-emrepelit.ai.studio';
}

export function getLineageKeyFor301Domain(domain: string): Network301LineageKey {
  const norm = normalize301NodeDomain(domain);
  return NODE_DEF_BY_DOMAIN.get(norm.toLowerCase())?.lineageKey || 'sciphi_root';
}

export async function probeSingle301Node(
  def: Network301NodeDefinition
): Promise<Network301LiveProbeResult> {
  const verifiedAt = new Date().toISOString();
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(def.url, {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'User-Agent': 'SciPhil301NetworkVerifier/1.0 (+https://philosophy-emrepelit.ai.studio)',
      },
    });
    const latencyMs = Date.now() - started;
    const status = res.status;
    const loc = res.headers.get('location');
    const isRedirect = status >= 300 && status < 400;
    const isOk = status >= 200 && status < 300;
    const probeNote = isOk
      ? `HTTP ${status} OK (${latencyMs} ms)`
      : isRedirect
        ? `HTTP ${status} → ${loc || def.redirectTarget || '301 yönlendirme'} (${latencyMs} ms)`
        : `HTTP ${status} yanıtı (${latencyMs} ms)`;
    return {
      domain: def.domain,
      reachable: status >= 200 && status < 400,
      httpStatus: status,
      redirectLocation: loc,
      latencyMs,
      verifiedAt,
      probeNote,
    };
  } catch (err: any) {
    // Fallback GET probe if HEAD is blocked or aborted? Only if not aborted
    const latencyMs = Date.now() - started;
    return {
      domain: def.domain,
      reachable: false,
      httpStatus: null,
      redirectLocation: null,
      latencyMs: latencyMs > 0 ? latencyMs : null,
      verifiedAt,
      probeNote:
        def.expectedStatus === 'REDIRECT_301_NODE'
          ? 'DNS / Harici Host Erişilemedi (301 Yönlendirme Tanımlı)'
          : `Bağlantı zaman aşımı / erişilemedi (${err?.name || 'NetworkError'})`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeAll12Network301Nodes(): Promise<Record<string, Network301LiveProbeResult>> {
  const results = await Promise.all(
    NETWORK_301_NODE_DEFINITIONS.map((def) => probeSingle301Node(def))
  );
  const map: Record<string, Network301LiveProbeResult> = {};
  for (const r of results) {
    map[r.domain] = r;
  }
  return map;
}

export async function probeRealGitHubNode(
  previous: Network301GitHubVerifiedMeta | null
): Promise<Network301GitHubVerifiedMeta> {
  const checkedAt = new Date().toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const resp = await fetch('https://api.github.com/users/33EmrePelit33', {
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'SciPhil301NetworkVerifier/1.0',
      },
    });
    if (!resp.ok) {
      return (
        previous || {
          checkedAt,
          reachable: false,
          publicRepos: 0,
          followers: 0,
          following: 0,
          updatedAt: null,
          profileUrl: 'https://github.com/33EmrePelit33',
        }
      );
    }
    const json: any = await resp.json();
    return {
      checkedAt,
      reachable: true,
      publicRepos: Math.max(0, Number(json?.public_repos || 0)),
      followers: Math.max(0, Number(json?.followers || 0)),
      following: Math.max(0, Number(json?.following || 0)),
      updatedAt: json?.updated_at ? String(json.updated_at) : null,
      profileUrl: String(json?.html_url || 'https://github.com/33EmrePelit33'),
    };
  } catch {
    return (
      previous || {
        checkedAt,
        reachable: false,
        publicRepos: 0,
        followers: 0,
        following: 0,
        updatedAt: null,
        profileUrl: 'https://github.com/33EmrePelit33',
      }
    );
  } finally {
    clearTimeout(timer);
  }
}
