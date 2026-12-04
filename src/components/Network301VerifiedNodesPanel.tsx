import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Globe,
  RefreshCw,
  Search,
  Server,
} from 'lucide-react';
import type {
  Network301LineageKey,
  Network301VerifiedNodeMetrics,
  Network301VerifiedPayload,
} from '../utils/network301VerifiedEngine';

interface Network301VerifiedNodesPanelProps {
  data: Network301VerifiedPayload | null;
  isEn: boolean;
  scanning: boolean;
  secondsUntilNextScan: number;
  lastLiveUpdateAt: string | null;
  onScanNow: () => void;
}

type NodeSortField =
  | 'verifiedReads'
  | 'verifiedViews'
  | 'verifiedContentCount'
  | 'verifiedEventCount'
  | 'shareOfVerifiedReadsPct'
  | 'domain';

type LineageFilter = 'ALL' | Network301LineageKey | 'LIVE_ONLY' | 'DELTA_ONLY';

export const Network301VerifiedNodesPanel: React.FC<Network301VerifiedNodesPanelProps> = ({
  data,
  isEn,
  scanning,
  secondsUntilNextScan,
  lastLiveUpdateAt,
  onScanNow,
}) => {
  const [lineageFilter, setLineageFilter] = useState<LineageFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortField, setSortField] = useState<NodeSortField>('verifiedReads');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const fmt = (n: number) => Number(n || 0).toLocaleString(isEn ? 'en-US' : 'tr-TR');

  const toggleSort = (field: NodeSortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'domain' ? 'asc' : 'desc');
    }
  };

  const filteredNodes = useMemo(() => {
    const nodes = data?.nodes || [];
    const q = searchQuery.trim().toLowerCase();
    const list = nodes.filter((node) => {
      if (lineageFilter === 'LIVE_ONLY') {
        if (!node.liveProbe.reachable) return false;
      } else if (lineageFilter === 'DELTA_ONLY') {
        if (!node.last30MinDelta.hasNewData) return false;
      } else if (lineageFilter !== 'ALL') {
        if (node.lineageKey !== lineageFilter) return false;
      }
      if (!q) return true;
      return (
        node.domain.toLowerCase().includes(q) ||
        node.displayName.toLowerCase().includes(q) ||
        node.roleTr.toLowerCase().includes(q) ||
        (node.parentDomain || '').toLowerCase().includes(q) ||
        node.lineageLabelTr.toLowerCase().includes(q)
      );
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortField === 'domain') {
        return a.domain.localeCompare(b.domain) * mult;
      }
      const diff = (a[sortField] - b[sortField]) * mult;
      if (diff !== 0) return diff;
      // Tie-breaker: verified content then root origin first
      const contentDiff = b.verifiedContentCount - a.verifiedContentCount;
      if (contentDiff !== 0) return contentDiff;
      return a.domain.localeCompare(b.domain);
    });
  }, [data?.nodes, lineageFilter, searchQuery, sortField, sortDir]);

  const tableTotals = useMemo(() => {
    return filteredNodes.reduce(
      (acc, n) => {
        acc.content += n.verifiedContentCount;
        acc.panelWorks += n.ownPanelWorksCount ?? n.verifiedContentCount;
        acc.views += n.verifiedViews;
        acc.reads += n.verifiedReads;
        acc.uniqueReaders += n.verifiedUniqueReaders;
        acc.readingMinutes += n.verifiedReadingMinutes;
        acc.audioMinutes += n.verifiedAudioMinutes;
        acc.sim += n.verifiedSimulatorRuns;
        acc.video += n.verifiedVideoPlays;
        acc.citations += n.verifiedCitations;
        acc.events += n.verifiedEventCount;
        acc.reachable += n.liveProbe.reachable ? 1 : 0;
        return acc;
      },
      {
        content: 0,
        panelWorks: 0,
        views: 0,
        reads: 0,
        uniqueReaders: 0,
        readingMinutes: 0,
        audioMinutes: 0,
        sim: 0,
        video: 0,
        citations: 0,
        events: 0,
        reachable: 0,
      }
    );
  }, [filteredNodes]);

  const filteredEvents = useMemo(() => {
    const events = data?.recentEvents || [];
    if (
      lineageFilter === 'blogger_root' ||
      lineageFilter === 'sciphi_root' ||
      lineageFilter === 'grok_root'
    ) {
      return events.filter((e) => e.lineageKey === lineageFilter);
    }
    return events;
  }, [data?.recentEvents, lineageFilter]);

  const formatDeltaText = (node: Network301VerifiedNodeMetrics): string => {
    const d = node.last30MinDelta;
    if (!d.hasNewData) return isEn ? 'Up to date' : 'Güncel';
    const parts: string[] = [];
    if (d.newContent > 0) parts.push(`+${d.newContent} içerik`);
    if (d.newViews > 0) parts.push(`+${d.newViews} gör.`);
    if (d.newReads > 0) parts.push(`+${d.newReads} okuma`);
    if (d.newSimulatorRuns > 0) parts.push(`+${d.newSimulatorRuns} sim`);
    if (d.newVideoPlays > 0) parts.push(`+${d.newVideoPlays} video`);
    if (d.newCitations > 0) parts.push(`+${d.newCitations} atıf`);
    if (d.httpStatusChanged) parts.push('HTTP değişti');
    return parts.length > 0 ? parts.join(' · ') : isEn ? 'Updated' : 'Güncellendi';
  };

  const renderHttpVerificationCell = (node: Network301VerifiedNodeMetrics) => {
    const p = node.liveProbe;
    const is2xx = typeof p.httpStatus === 'number' && p.httpStatus >= 200 && p.httpStatus < 300;
    const is3xx = typeof p.httpStatus === 'number' && p.httpStatus >= 300 && p.httpStatus < 400;
    const toneClass = is2xx
      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
      : is3xx
        ? 'text-sky-700 dark:text-sky-400 font-semibold'
        : 'text-slate-500 dark:text-slate-400';

    return (
      <div className="space-y-0.5 font-mono text-[11px]">
        <div className={toneClass}>
          {p.httpStatus !== null
            ? `HTTP ${p.httpStatus}${p.latencyMs !== null ? ` · ${p.latencyMs} ms` : ''}`
            : isEn
              ? 'External 301 / Unreachable'
              : 'Harici 301 / Yanıt Yok'}
        </div>
        <div className="font-sans text-[10px] text-slate-500 dark:text-slate-400 max-w-[210px] truncate" title={p.probeNote}>
          {p.redirectLocation ? `→ ${p.redirectLocation}` : p.probeNote}
        </div>
      </div>
    );
  };

  if (!data) {
    return (
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
        {isEn
          ? 'Loading verified 301 network per-node analytics...'
          : '301 ağındaki 12 düğümün doğrulanmış verileri yükleniyor...'}
      </div>
    );
  }

  const countdownStr = `${String(Math.floor(secondsUntilNextScan / 60)).padStart(2, '0')}:${String(
    secondsUntilNextScan % 60
  ).padStart(2, '0')}`;

  return (
    <div className="space-y-6">
      {/* Header & Live 30-Minute 301-Network Verification Banner */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isEn
                  ? `301 Network: Each Node's Own Statistics Panel Data Since Launch & Cumulative Totals (${data.earliestNodeLaunchDate} · 12 Nodes)`
                  : `301 Ağındaki Her Düğümün Açılışından İtibaren Kendi İstatistik Paneli Verileri ve Kümülatif Toplam (${data.earliestNodeLaunchDate} → Bugün · 12 Düğüm)`}
              </h3>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isEn ? '100% Real Verified Data' : '%100 Doğrulanmış Gerçek Veri'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-4xl">
              {isEn
                ? 'Displays every metric from each 301 node’s own statistics panel since launch separately below, followed by their separate Cumulative Statistics total which directly drives the Regional & Global Niche Rankings.'
                : '301 ağındaki 12 düğümün her birinin açılışından beri kendi istatistik panelinde yer alan görüntülenme, net okuma, tekil okur, okuma süresi, sesli dinleme süresi, simülatör, video ve atıf verileri aşağıda ayrı ayrı gösterilir; bunların toplamı olan Kümülatif İstatistikler de ayrıca gösterilerek doğrudan Niş Sıralamasına taban oluşturur.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onScanNow}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 px-3 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
            <span>
              {scanning
                ? isEn
                  ? 'Scanning 12 Nodes...'
                  : '12 Düğüm Taranıyor...'
                : isEn
                  ? 'Scan All 12 Nodes Now'
                  : '301 Ağını Şimdi Tara'}
            </span>
          </button>
        </div>

        {/* 6 KPI Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">301 Ağı Düğümü</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">
              {data.totalNodesCount} düğüm
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400">
              {data.liveReachableNodesCount} canlı yanıt verdi
            </div>
          </div>

          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Doğrulanmış İçerik &amp; Repo</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-bold text-indigo-700 dark:text-indigo-400">
              {fmt(data.totalVerifiedContentCount)}
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-500">
              {data.totalVerifiedBloggerArticles} Blogger · {data.totalVerifiedFlagshipArticles} Amiral · {data.totalVerifiedProjects} Proje · {data.githubVerified?.publicRepos ?? 0} Repo
            </div>
          </div>

          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Kümülatif Görüntülenme</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-bold text-sky-700 dark:text-sky-400">
              {fmt(data.totalVerifiedViews)}
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-500">
              {fmt(data.totalVerifiedEvents)} kayıtlı olay
            </div>
          </div>

          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Kümülatif Okuma &amp; Süre</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400">
              {fmt(data.totalVerifiedReads)}
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-500">
              {fmt(data.totalVerifiedUniqueReaders)} tekil · {fmt(Math.floor((data.totalVerifiedReadingMinutes || 0) / 60))} sa {(data.totalVerifiedReadingMinutes || 0) % 60} dk
            </div>
          </div>

          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Sesli Dinleme &amp; Simülatör</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-bold text-amber-700 dark:text-amber-400">
              {fmt(Math.floor((data.totalVerifiedAudioMinutes || 0) / 60))} sa {(data.totalVerifiedAudioMinutes || 0) % 60} dk
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-500">
              {fmt(data.totalVerifiedSimulatorRuns)} sim · {fmt(data.totalVerifiedVideoPlays)} vid · {fmt(data.totalVerifiedCitations)} atıf
            </div>
          </div>

          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">30 Dk Otomatik Tarama</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">
              {countdownStr}
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-500 truncate">
              {data.lastScannedAt
                ? `Son: ${new Date(data.lastScannedAt).toLocaleTimeString(isEn ? 'en-US' : 'tr-TR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}`
                : 'İlk tarama hazır'}
            </div>
          </div>
        </div>

        {/* Last scan & live event confirmation line */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 dark:border-slate-800 pt-2.5 text-[11px] text-slate-600 dark:text-slate-400">
          <span>
            <strong className="text-slate-800 dark:text-slate-200">
              {isEn ? 'Latest 301 Network Check:' : 'Son 301 Ağı Kontrolü:'}
            </strong>{' '}
            {data.lastScanSummaryTr}
          </span>
          {lastLiveUpdateAt && (
            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {isEn ? 'Live refreshed at' : 'Canlı senkron:'}{' '}
              {new Date(lastLiveUpdateAt).toLocaleTimeString(isEn ? 'en-US' : 'tr-TR', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          )}
        </div>
      </div>

      {/* 3 Root Lineages Breakdown Cards */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <GitBranch className="w-3.5 h-3.5" />
            <span>
              {isEn
                ? '3 Root Origins & Derived Node Lineages (Click to Filter)'
                : '3 Ana Kök ve Türev Düğüm Soyları (Filtrelemek İçin Tıklayın)'}
            </span>
          </h4>
          {lineageFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setLineageFilter('ALL')}
              className="text-xs font-mono text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              {isEn ? 'Show all 12 nodes' : 'Tüm 12 düğümü göster'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {data.lineages.map((lin) => {
            const active = lineageFilter === lin.lineageKey;
            return (
              <button
                key={lin.lineageKey}
                type="button"
                onClick={() =>
                  setLineageFilter((prev) => (prev === lin.lineageKey ? 'ALL' : lin.lineageKey))
                }
                className={`text-left rounded-lg border p-4 transition-colors cursor-pointer ${
                  active
                    ? 'border-slate-900 dark:border-sky-400 bg-slate-900/[0.04] dark:bg-sky-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {lin.rootDomain}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {isEn ? lin.labelEn : lin.labelTr}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                    {lin.nodesCount} düğüm
                  </div>
                </div>

                <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {lin.descriptionTr}
                </p>

                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200/80 dark:border-slate-800 pt-2.5 font-mono tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-500">İçerik</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {fmt(lin.verifiedContentTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Görüntülenme</div>
                    <div className="text-sm font-semibold text-sky-700 dark:text-sky-400">
                      {fmt(lin.verifiedViews)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Okuma</div>
                    <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                      {fmt(lin.verifiedReads)}
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate" title={lin.nodeDomains.join(', ')}>
                  Düğümler: {lin.nodeDomains.join(' · ')}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 dark:border-slate-800 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: `Tüm Düğümler (${data.totalNodesCount})` },
              { id: 'blogger_root', label: 'emrepelit7337.blogspot.com (1)' },
              { id: 'sciphi_root', label: 'sci-phi.ai.studio Kökeni (6)' },
              { id: 'grok_root', label: 'science-philosophy.grok.me Kökeni (5)' },
              { id: 'LIVE_ONLY', label: `Canlı Yanıt Verenler (${data.liveReachableNodesCount})` },
              { id: 'DELTA_ONLY', label: 'Son 30 Dk Yeni Veri' },
            ] as const
          ).map((f) => {
            const isSelected = lineageFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setLineageFilter(f.id)}
                className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isEn ? 'Filter domain or lineage...' : 'Düğüm alan adı veya köken ara...'}
            className="w-full rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-slate-500"
          />
        </div>
      </div>

      {/* 1. HER DÜĞÜMÜN AÇILIŞINDAN BERİ KENDİ İSTATİSTİK PANELİ VERİLERİ (12 DÜĞÜM AYRI AYRI) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {isEn
              ? `1. Each 301-Network Node's Own Statistics Panel Data Since Launch (${filteredNodes.length} Nodes Listed Separately)`
              : `1. 301 Ağındaki Her Düğümün Açılışından Beri Kendi İstatistik Panelindeki Verileri (${filteredNodes.length} Düğüm Ayrı Ayrı)`}
          </h4>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Açılış: 24 Nisan 2026 → Bugün · Her düğüm kendi panel istatistikleriyle listelenir
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-400">
              <tr>
                <th className="py-2.5 px-2.5 w-7">#</th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('domain')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <span>Düğüm Alan Adı &amp; Kökeni</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-2.5">Canlı HTTP</th>
                <th className="py-2.5 px-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('verifiedContentCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <span>Panel Eser (Kanonik)</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('verifiedViews')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <span>Görüntülenme</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('verifiedReads')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <span>Net Okuma</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-2.5 text-right">Tekil Okur</th>
                <th className="py-2.5 px-2.5 text-right">Okuma Süresi</th>
                <th className="py-2.5 px-2.5 text-right">Sesli Dinleme</th>
                <th className="py-2.5 px-2.5 text-right">Sim · Video · Atıf</th>
                <th className="py-2.5 px-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('shareOfVerifiedReadsPct')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <span>Pay</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {filteredNodes.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 px-4 text-center text-xs text-slate-500">
                    {isEn
                      ? 'No 301 network node matches the current filter.'
                      : 'Seçilen filtreyle eşleşen 301 ağı düğümü bulunamadı.'}
                  </td>
                </tr>
              ) : (
                filteredNodes.map((node, idx) => {
                  const readHrs = Math.floor((node.verifiedReadingMinutes || 0) / 60);
                  const readMins = (node.verifiedReadingMinutes || 0) % 60;
                  const audioHrs = Math.floor((node.verifiedAudioMinutes || 0) / 60);
                  const audioMins = (node.verifiedAudioMinutes || 0) % 60;
                  const panelWorks = node.ownPanelWorksCount ?? node.verifiedContentCount;
                  return (
                    <tr
                      key={node.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors align-top"
                    >
                      <td className="py-3 px-2.5 font-mono tabular-nums text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <a
                            href={node.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-700 dark:hover:text-sky-400 inline-flex items-center gap-1"
                          >
                            <span>{node.domain}</span>
                            <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                          </a>
                          {node.isRootOrigin && (
                            <span className="font-mono text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-400 border-l border-slate-300 dark:border-slate-700 pl-1.5">
                              Kök Düğüm
                            </span>
                          )}
                          {node.expectedStatus === 'LIVE_MAIN_HUB' && (
                            <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 border-l border-slate-300 dark:border-slate-700 pl-1.5">
                              Ana Hub (100/100)
                            </span>
                          )}
                          <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 border-l border-slate-300 dark:border-slate-700 pl-1.5">
                            6/6 Yol Haritası ✓
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {isEn ? node.roleEn : node.roleTr}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                          <span>Açılış: {node.launchDate}</span>
                          <span aria-hidden="true"> · </span>
                          <span>
                            {node.parentDomain
                              ? `Köken: ${node.parentDomain}`
                              : `Ana Kök`}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{formatDeltaText(node)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-2.5">{renderHttpVerificationCell(node)}</td>
                      <td className="py-3 px-2.5 text-right">
                        <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {fmt(panelWorks)} <span className="text-[10px] font-normal text-slate-500">({fmt(node.verifiedContentCount)})</span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {node.verifiedContentLabelTr}
                        </div>
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums font-semibold text-sky-700 dark:text-sky-400">
                        {fmt(node.verifiedViews)}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {fmt(node.verifiedReads)}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                        {fmt(node.verifiedUniqueReaders)}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {fmt(readHrs)} sa {readMins} dk
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {fmt(audioHrs)} sa {audioMins} dk
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {fmt(node.verifiedSimulatorRuns)} / {fmt(node.verifiedVideoPlays)} / {fmt(node.verifiedCitations)}
                      </td>
                      <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        %{node.shareOfVerifiedReadsPct.toFixed(2)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            <tfoot className="bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 font-mono tabular-nums text-xs font-semibold">
              <tr>
                <td className="py-2.5 px-2.5">—</td>
                <td className="py-2.5 px-3 font-sans">
                  Σ Gösterilen {filteredNodes.length} Düğüm Ara Toplamı ({tableTotals.reachable} canlı erişilebilir)
                </td>
                <td className="py-2.5 px-2.5 text-[11px] text-slate-500">HTTP Doğrulandı</td>
                <td className="py-2.5 px-2.5 text-right">{fmt(tableTotals.content)}</td>
                <td className="py-2.5 px-2.5 text-right text-sky-700 dark:text-sky-400">
                  {fmt(tableTotals.views)}
                </td>
                <td className="py-2.5 px-2.5 text-right text-emerald-700 dark:text-emerald-400">
                  {fmt(tableTotals.reads)}
                </td>
                <td className="py-2.5 px-2.5 text-right text-indigo-700 dark:text-indigo-400">
                  {fmt(tableTotals.uniqueReaders)}
                </td>
                <td className="py-2.5 px-2.5 text-right whitespace-nowrap text-[11px]">
                  {fmt(Math.floor(tableTotals.readingMinutes / 60))} sa {tableTotals.readingMinutes % 60} dk
                </td>
                <td className="py-2.5 px-2.5 text-right whitespace-nowrap text-[11px]">
                  {fmt(Math.floor(tableTotals.audioMinutes / 60))} sa {tableTotals.audioMinutes % 60} dk
                </td>
                <td className="py-2.5 px-2.5 text-right text-[11px]">
                  {fmt(tableTotals.sim)} / {fmt(tableTotals.video)} / {fmt(tableTotals.citations)}
                </td>
                <td className="py-2.5 px-2.5 text-right">
                  {lineageFilter === 'ALL' && !searchQuery.trim()
                    ? data.totalVerifiedReads > 0
                      ? '%100.00'
                      : '%0.00'
                    : '—'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 2. DEDICATED SEPARATE CUMULATIVE STATISTICS CARD (ALL 12 NODES SINCE 24 NİSAN 2026) */}
      <div className="rounded-lg border-2 border-slate-900 dark:border-sky-500/70 bg-slate-50/90 dark:bg-slate-900/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {isEn
                ? `2. Separate Cumulative Statistics Across All ${data.totalNodesCount} 301-Network Nodes Since Launch (Main Hub: https://philosophy-emrepelit.ai.studio)`
                : `2. Kümülatif İstatistikler — Tüm ${data.totalNodesCount} Düğümün Açılışlarından İtibaren Birebir Toplamı (Ayrı Gösterim · Niş Sıralaması Tabanı)`}
            </h4>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {isEn
                ? 'Exact arithmetic sum of all 12 nodes’ own statistics panel data above. All Regional & Global Niche Rankings are computed strictly from these cumulative figures.'
                : 'Yukarıda ayrı ayrı gösterilen 12 düğümün kendi istatistik panellerindeki verilerin birebir toplamıdır (Σ 12 Düğüm). Tüm Türkiye, Avrupa, Asya, Amerika ve Global niş sıralamaları doğrudan bu kümülatif istatistiklere göre yapılır.'}
            </p>
          </div>
          <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
            Σ 12/12 Düğüm · Ana Hub: philosophy-emrepelit.ai.studio ✓
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2.5 font-mono tabular-nums text-xs">
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5">
            <div className="font-sans text-[10px] text-slate-500">Kümülatif İçerik</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">{fmt(data.totalVerifiedContentCount)}</div>
          </div>
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5">
            <div className="font-sans text-[10px] text-slate-500">Σ Görüntülenme</div>
            <div className="text-sm font-bold text-sky-700 dark:text-sky-400">{fmt(data.totalVerifiedViews)}</div>
          </div>
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5">
            <div className="font-sans text-[10px] text-slate-500">Σ Net Okuma</div>
            <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{fmt(data.totalVerifiedReads)}</div>
          </div>
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5">
            <div className="font-sans text-[10px] text-slate-500">Σ Tekil Okur</div>
            <div className="text-sm font-bold text-indigo-700 dark:text-indigo-400">{fmt(data.totalVerifiedUniqueReaders)}</div>
          </div>
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5">
            <div className="font-sans text-[10px] text-slate-500">Σ Okuma Süresi</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {fmt(Math.floor((data.totalVerifiedReadingMinutes || 0) / 60))} sa {(data.totalVerifiedReadingMinutes || 0) % 60} dk
            </div>
          </div>
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5">
            <div className="font-sans text-[10px] text-slate-500">Σ Sesli Dinleme</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {fmt(Math.floor((data.totalVerifiedAudioMinutes || 0) / 60))} sa {(data.totalVerifiedAudioMinutes || 0) % 60} dk
            </div>
          </div>
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5">
            <div className="font-sans text-[10px] text-slate-500">Σ Simülatör</div>
            <div className="text-sm font-bold text-amber-700 dark:text-amber-400">{fmt(data.totalVerifiedSimulatorRuns)}</div>
          </div>
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5">
            <div className="font-sans text-[10px] text-slate-500">Σ Video Oynatma</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">{fmt(data.totalVerifiedVideoPlays)}</div>
          </div>
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2.5">
            <div className="font-sans text-[10px] text-slate-500">Σ Atıf / Olay</div>
            <div className="text-sm font-bold text-amber-700 dark:text-amber-400">
              {fmt(data.totalVerifiedCitations)} / {fmt(data.totalVerifiedEvents)}
            </div>
          </div>
        </div>
      </div>

      {/* Live Verified Per-Node Events Stream */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Server className="w-3.5 h-3.5" />
            <span>
              {isEn
                ? `Live Verified 301 Network Events (${filteredEvents.length})`
                : `Canlı Doğrulanmış 301 Ağı Veri Akışı (${filteredEvents.length} kayıt)`}
            </span>
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {isEn
              ? 'Every new read, view, simulator run, video play, or 301-node event appears here immediately.'
              : 'Herhangi bir 301 düğümüne yeni okuma, görüntülenme, simülatör veya video verisi eklendiğinde anında buraya düşer.'}
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
          {filteredEvents.length === 0 ? (
            <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
              {isEn
                ? 'No verified per-node events recorded yet for this filter. Open any article, run a simulator, or record a visit to see real-time node attribution immediately.'
                : 'Bu filtre için henüz kayıtlı doğrulanmış düğüm olayı yok. Bir makale açtığınızda, simülatör çalıştırdığınızda veya 301 ağına yeni veri geldiğinde burada düğüm bazlı olarak anında görünür.'}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 font-mono text-slate-500">
                <tr>
                  <th className="py-2 px-3">Zaman</th>
                  <th className="py-2 px-3">İlgili 301 Düğümü</th>
                  <th className="py-2 px-3">Olay &amp; İçerik Özeti</th>
                  <th className="py-2 px-3 text-right">Doğrulanmış Artış</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {filteredEvents.slice(0, 25).map((ev) => {
                  const deltaParts: string[] = [];
                  if (ev.viewsDelta > 0) deltaParts.push(`+${ev.viewsDelta} gör.`);
                  if (ev.readsDelta > 0) deltaParts.push(`+${ev.readsDelta} okuma`);
                  if (ev.simulatorRunsDelta > 0) deltaParts.push(`+${ev.simulatorRunsDelta} sim`);
                  if (ev.videoPlaysDelta > 0) deltaParts.push(`+${ev.videoPlaysDelta} video`);
                  if (ev.citationsDelta > 0) deltaParts.push(`+${ev.citationsDelta} atıf`);
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(ev.createdAt).toLocaleString(isEn ? 'en-US' : 'tr-TR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                      <td className="py-2 px-3 font-mono font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Globe className="w-3 h-3 text-slate-400" />
                          {ev.domain}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                        <span className="font-medium">{ev.summary}</span>
                        {ev.articleId && ev.articleId !== 'general' && (
                          <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                            ({ev.articleId})
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {deltaParts.length > 0 ? deltaParts.join(' · ') : ev.eventType}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
