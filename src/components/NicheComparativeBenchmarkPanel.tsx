import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import type {
  BenchmarkRegionKey,
  BenchmarkSiteRow,
  NicheBenchmarkPayload,
} from '../utils/nicheBenchmarkEngine';

interface NicheComparativeBenchmarkPanelProps {
  isEn: boolean;
}

type SortKey =
  | 'compositeScore'
  | 'technicalInnovationScore'
  | 'monthlyReads'
  | 'domainAuthorityIndex'
  | 'worksCount'
  | 'languagesSupported'
  | 'interactiveSimulatorsCount'
  | 'academicIndexScore'
  | 'kvkkGdprPrivacyScore';

const REGION_ORDER: BenchmarkRegionKey[] = ['turkey', 'europe', 'asia', 'america', 'global'];
const THIRTY_MIN_SECONDS = 30 * 60;

export const NicheComparativeBenchmarkPanel: React.FC<NicheComparativeBenchmarkPanelProps> = ({
  isEn,
}) => {
  const [data, setData] = useState<NicheBenchmarkPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<BenchmarkRegionKey>('turkey');
  const [sortKey, setSortKey] = useState<SortKey>('compositeScore');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [secondsUntilPoll, setSecondsUntilPoll] = useState<number>(THIRTY_MIN_SECONDS);

  const loadBenchmark = useCallback(
    async (forceLiveRefresh = false) => {
      if (forceLiveRefresh) {
        setRefreshing(true);
      } else {
        setLoading((prev) => (data ? prev : true));
      }
      setError(null);
      try {
        const res = await fetch(
          forceLiveRefresh
            ? '/api/analytics/niche-benchmark/refresh'
            : '/api/analytics/niche-benchmark',
          {
            method: forceLiveRefresh ? 'POST' : 'GET',
            headers: { Accept: 'application/json' },
          }
        );
        if (!res.ok) {
          throw new Error(
            isEn
              ? `Benchmark service returned HTTP ${res.status}`
              : `Karşılaştırmalı analiz servisi HTTP ${res.status} döndürdü`
          );
        }
        const json: NicheBenchmarkPayload = await res.json();
        if (json && json.success) {
          setData(json);
          const nextMs = Date.parse(json.nextScheduledRefreshAt);
          if (Number.isFinite(nextMs)) {
            const diffSec = Math.max(30, Math.min(THIRTY_MIN_SECONDS, Math.round((nextMs - Date.now()) / 1000)));
            setSecondsUntilPoll(diffSec);
          } else {
            setSecondsUntilPoll(THIRTY_MIN_SECONDS);
          }
        } else {
          throw new Error(isEn ? 'Invalid benchmark response.' : 'Geçersiz analiz yanıtı.');
        }
      } catch (err: any) {
        setError(
          err?.message ||
            (isEn
              ? 'Failed to fetch niche comparative benchmark.'
              : 'Niş karşılaştırmalı analiz verisi alınamadı.')
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [data, isEn]
  );

  useEffect(() => {
    void loadBenchmark(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchronized 30-minute automatic polling loop
  useEffect(() => {
    const countdown = setInterval(() => {
      setSecondsUntilPoll((prev) => {
        if (prev <= 1) {
          void loadBenchmark(false);
          return THIRTY_MIN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(countdown);
  }, [loadBenchmark]);

  // Immediate live recalculation whenever ANY new verified data arrives on ANY 301 node
  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const handleLiveUpdate = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void loadBenchmark(false);
      }, 400);
    };
    window.addEventListener('sciphil:analytics-data-updated', handleLiveUpdate);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      window.removeEventListener('sciphil:analytics-data-updated', handleLiveUpdate);
    };
  }, [loadBenchmark]);

  const activeRegion = useMemo(() => {
    if (!data) return null;
    return data.regions[selectedRegion];
  }, [data, selectedRegion]);

  const sortedSites = useMemo<BenchmarkSiteRow[]>(() => {
    if (!activeRegion) return [];
    const copy = [...activeRegion.sites];
    copy.sort((a, b) => {
      const diff = Number(b[sortKey]) - Number(a[sortKey]);
      return sortDir === 'desc' ? diff : -diff;
    });
    return copy;
  }, [activeRegion, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const fmtNum = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'tr-TR');
  const fmtCompactReads = (n: number, isOwn: boolean) => {
    if (isOwn || n < 10000) return fmtNum(n);
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    return `${Math.round(n / 1000)}${isEn ? 'K' : 'B'}`;
  };
  const fmtCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };
  const fmtTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(isEn ? 'en-US' : 'tr-TR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 space-y-3">
        <div className="h-5 w-72 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-4 w-full max-w-2xl rounded bg-slate-100 dark:bg-slate-900 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-2">
          {REGION_ORDER.map((r) => (
            <div
              key={r}
              className="h-24 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & 30-Minute Auto-Update Control Strip */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isEn
                ? 'Regional & Global Niche Ranking (Real Measured Telemetry)'
                : 'Türkiye, Avrupa, Asya, Amerika ve Global Niş Sıralaması (Gerçek Veri Bazlı)'}
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {data?.nicheTitle ||
              'Bilim Felsefesi, Kuantum/Kozmoloji Araştırmaları & İnteraktif Simülasyon Arşivleri'}
          </p>
          {data && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                {isEn ? 'Own Site: 100% Real Measured Data' : 'Kendi Siteniz: %100 Gerçek Ölçülen Veri'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isEn ? 'Last checked:' : 'Son kontrol:'} {fmtTime(data.lastUpdatedAt)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isEn ? 'Next 30-min check:' : 'Sonraki 30 dk kontrolü:'} {fmtCountdown(secondsUntilPoll)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {data.globalExecutiveSummary.totalPeersTracked}{' '}
                {isEn ? 'niche peers' : 'niş rakip site'}
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadBenchmark(true)}
          className="inline-flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          {refreshing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>
            {refreshing
              ? isEn
                ? 'Checking Live...'
                : 'Canlı Kontrol Ediliyor...'
              : isEn
                ? 'Check & Refresh Now'
                : 'Şimdi Kontrol Et & Yenile'}
          </span>
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* 301 Network Cumulative Totals Feeding the Niche Ranking (All 12 Nodes Since Launch) */}
      {data && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {isEn
                  ? `Niche Ranking Basis: Cumulative Verified Totals Across All ${data.ownSiteSnapshot.total301NodesCount ?? 12} 301-Network Nodes Since Launch`
                  : `Niş Sıralaması Tabanı: Tüm ${data.ownSiteSnapshot.total301NodesCount ?? 12} 301 Düğümünün Açılıştan İtibaren Kümülatif Doğrulanmış Toplamı`}
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                {isEn
                  ? 'emrepelit7337.blogspot.com + sci-phi.ai.studio + science-philosophy.grok.me & all derived nodes · Recalculates automatically on every new verified record.'
                  : `emrepelit7337.blogspot.com + sci-phi.ai.studio + science-philosophy.grok.me ve türev düğümler (${data.ownSiteSnapshot.earliestLaunchDate || '24 Nisan 2026'}'dan beri) · Her yeni veride otomatik güncellenir.`}
              </p>
            </div>
            <span className="font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
              {data.ownSiteSnapshot.live301NodesCount ?? 4}/{data.ownSiteSnapshot.total301NodesCount ?? 12}{' '}
              {isEn ? 'live nodes' : 'canlı düğüm'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 font-mono tabular-nums">
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">301 Arşiv &amp; Repo</div>
              <div className="text-base font-bold text-slate-900 dark:text-white">
                {fmtNum(
                  data.ownSiteSnapshot.totalWorksAcross301Network ??
                    data.ownSiteSnapshot.totalArticles + data.ownSiteSnapshot.totalProjects
                )}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Kümülatif Görüntülenme</div>
              <div className="text-base font-bold text-sky-700 dark:text-sky-400">
                {fmtNum(data.ownSiteSnapshot.totalViews)}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Kümülatif Okuma</div>
              <div className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                {fmtNum(data.ownSiteSnapshot.totalReads)}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Tekil Okur &amp; Olay</div>
              <div className="text-base font-bold text-indigo-700 dark:text-indigo-400">
                {fmtNum(data.ownSiteSnapshot.totalUniqueReaders ?? 0)} / {fmtNum(data.ownSiteSnapshot.totalVerifiedEvents ?? 0)}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Sim · Video · Atıf</div>
              <div className="text-base font-bold text-amber-700 dark:text-amber-400">
                {fmtNum(data.ownSiteSnapshot.totalSimulatorRuns ?? 0)} · {fmtNum(data.ownSiteSnapshot.totalVideoPlays ?? 0)} · {fmtNum(data.ownSiteSnapshot.totalCitations)}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">301 Otorite &amp; Skor</div>
              <div className="text-base font-bold text-slate-900 dark:text-white">
                {data.ownSiteSnapshot.domainAuthorityIndex} / {data.ownSiteSnapshot.compositeScore.toFixed(1)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5-Region Executive Rank Strip (Overall Realistic Niche Rank + Technical/Innovation Sub-Rank) */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {REGION_ORDER.map((regionKey) => {
            const reg = data.regions[regionKey];
            const active = selectedRegion === regionKey;
            return (
              <button
                key={regionKey}
                type="button"
                onClick={() => setSelectedRegion(regionKey)}
                className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-slate-900 dark:border-slate-100 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                  <span className="truncate">{isEn ? reg.regionLabelEn : reg.regionLabelTr}</span>
                  <Globe className="w-3.5 h-3.5 opacity-70 shrink-0" />
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <div>
                    <span className="text-2xl font-bold">#{reg.ownRank}</span>
                    <span className="text-xs opacity-70"> / {reg.totalRanked}</span>
                  </div>
                  <span className="text-[11px] opacity-85">
                    {isEn ? 'Tech' : 'Teknik'} #{reg.ownTechnicalRank}
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-mono tabular-nums opacity-80">
                  {isEn ? 'Overall' : 'Genel'} {reg.ownCompositeScore.toFixed(1)} ·{' '}
                  {isEn ? 'Avg' : 'Ort.'} {reg.regionAverageScore.toFixed(1)}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Region Comparative Matrix */}
      {data && activeRegion && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isEn ? activeRegion.regionLabelEn : activeRegion.regionLabelTr} —{' '}
                {isEn
                  ? 'Niche Website Comparative Ranking'
                  : 'Kendi Nişindeki Web Siteleriyle Gerçekçi Sıralama'}
              </h4>
              <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                {isEn ? 'Overall Niche Rank:' : 'Genel Niş Sıranız:'} #{activeRegion.ownRank}/
                {activeRegion.totalRanked} ({activeRegion.ownCompositeScore.toFixed(1)}/100) ·{' '}
                {isEn ? 'Technical & Innovation:' : 'Teknik & İnovasyon:'} #
                {activeRegion.ownTechnicalRank}/{activeRegion.totalRanked} (
                {activeRegion.ownTechnicalScore.toFixed(1)}/100) ·{' '}
                {isEn ? 'Leader:' : 'Bölge Lideri:'} {activeRegion.leaderDomain} (
                {activeRegion.leaderScore.toFixed(1)})
              </div>
            </div>

            {/* Segmented Quick Region Filter */}
            <div className="flex flex-wrap items-center gap-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-1">
              {REGION_ORDER.map((rk) => {
                const reg = data.regions[rk];
                const isSel = selectedRegion === rk;
                return (
                  <button
                    key={rk}
                    type="button"
                    onClick={() => setSelectedRegion(rk)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSel
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {isEn ? reg.regionLabelEn : reg.regionLabelTr}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-3 whitespace-nowrap">#</th>
                  <th className="py-2.5 px-3 min-w-[230px]">
                    {isEn ? 'Website & Niche Scope' : 'Web Sitesi & Niş Odağı'}
                  </th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('domainAuthorityIndex')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>{isEn ? 'Authority' : 'Otorite'}</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('monthlyReads')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>{isEn ? 'Reads' : 'Okunma'}</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('worksCount')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>{isEn ? 'Archive' : 'Arşiv'}</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('languagesSupported')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>{isEn ? 'Langs' : 'Dil'}</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('interactiveSimulatorsCount')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>{isEn ? 'Sim / Code' : 'Simülatör'}</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('academicIndexScore')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>{isEn ? 'Academic' : 'Akademik'}</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('technicalInnovationScore')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>{isEn ? 'Tech Score' : 'Teknik / İnov.'}</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('compositeScore')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>{isEn ? 'Overall Rank' : 'Genel Endeks'}</span>
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {sortedSites.map((site, idx) => (
                  <tr
                    key={site.id}
                    className={
                      site.isOwnSite
                        ? 'bg-sky-50/80 dark:bg-sky-950/35 font-medium'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-900/50'
                    }
                  >
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <a
                          href={site.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-slate-900 dark:text-slate-100 hover:underline inline-flex items-center gap-1"
                        >
                          <span>{site.name}</span>
                          <ExternalLink className="w-3 h-3 opacity-50 shrink-0" />
                        </a>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{site.domain}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{site.country}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{site.dataSourceLabel}</span>
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {site.domainAuthorityIndex}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      <div>{fmtCompactReads(site.monthlyReads, site.isOwnSite)}</div>
                      <div className="text-[10px] text-slate-500">
                        {site.isOwnSite
                          ? isEn
                            ? 'measured'
                            : 'gerçek kayıt'
                          : isEn
                            ? 'est./mo'
                            : 'tahm./ay'}
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {fmtNum(site.worksCount)}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {site.languagesSupported}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {site.interactiveSimulatorsCount}
                      {site.openSourceCodeIncluded ? ' + Kod' : ''}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {site.academicIndexScore}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {site.technicalInnovationScore.toFixed(1)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        #{site.technicalInnovationRank}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex flex-col items-end gap-1 min-w-[92px]">
                        <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {site.compositeScore.toFixed(1)}
                          </span>
                          {!site.isOwnSite && (
                            <span
                              className={`text-[10px] ${
                                site.deltaVsOwnSite >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {site.deltaVsOwnSite >= 0
                                ? `+${site.deltaVsOwnSite.toFixed(1)}`
                                : site.deltaVsOwnSite.toFixed(1)}
                            </span>
                          )}
                        </div>
                        <div className="w-20 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full ${
                              site.isOwnSite
                                ? 'bg-sky-600 dark:bg-sky-400'
                                : 'bg-slate-500 dark:bg-slate-400'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(4, site.compositeScore))}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Competitive Strengths vs Growth Opportunities */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 space-y-2">
              <h5 className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                {isEn
                  ? `Verified Technical Advantages in ${activeRegion.regionLabelEn}`
                  : `${activeRegion.regionLabelTr} Nişinde Gerçek Teknik Üstünlükleriniz`}
              </h5>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-disc pl-4">
                {activeRegion.topStrengthsTr.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 space-y-2">
              <h5 className="text-xs font-semibold text-amber-800 dark:text-amber-400">
                {isEn
                  ? `Realistic Growth Targets in ${activeRegion.regionLabelEn}`
                  : `${activeRegion.regionLabelTr} Nişinde Üst Sıralara Çıkış Hedefleri`}
              </h5>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-disc pl-4">
                {activeRegion.growthOpportunitiesTr.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Transparent Formula & 30-Min Sync Methodology */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-3 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
            <div className="font-mono text-slate-800 dark:text-slate-200">
              {data.methodologyFormula}
            </div>
            <div>
              {isEn
                ? 'Your site row uses strictly real measured reads, corpus size, indexed browsers, and verified citations (zero fabricated traffic). Peer rows reflect public niche benchmarks; overall niche ranking weights real authority & traffic scale honestly, while Technical/Innovation Rank isolates multilingual, simulator, and privacy architecture.'
                : 'Kendi sitenizin satırı yalnızca gerçek ölçülen okuma sayısı, gerçek arşiv hacmi, 16 tarayıcı indeksi ve doğrulanmış atıflardan hesaplanır (sıfır tahmini trafik). Genel Niş Sıralaması alan adı otoritesi ve gerçek okur ölçeğini dürüstçe ağırlıklandırır; Teknik & İnovasyon Alt Sıralaması ise çok-dillilik, interaktif simülatör ve KVKK/GDPR mimarisini ölçer. Veriler her 30 dakikada bir otomatik kontrol edilir.'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
