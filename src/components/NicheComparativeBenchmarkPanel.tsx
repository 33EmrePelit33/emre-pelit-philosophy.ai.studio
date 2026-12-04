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
  BenchmarkCohortKey,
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
const COHORT_ORDER: BenchmarkCohortKey[] = [
  'same_niche_same_age',
  'same_niche_different_age',
  'individual',
  'community',
];
const THIRTY_MIN_SECONDS = 30 * 60;

export const NicheComparativeBenchmarkPanel: React.FC<NicheComparativeBenchmarkPanelProps> = ({
  isEn,
}) => {
  const [data, setData] = useState<NicheBenchmarkPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<BenchmarkRegionKey>('turkey');
  const [selectedCohort, setSelectedCohort] = useState<BenchmarkCohortKey>('same_niche_same_age');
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

      {/* 301 Network Per-Node Breakdown & Cumulative Totals Feeding the Niche Ranking (All 12 Nodes Since Launch) */}
      {data && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {isEn
                  ? `Niche Ranking Basis: Each 301 Node's Own Statistics Since Launch & Cumulative Total (${data.ownSiteSnapshot.total301NodesCount ?? 12} Nodes)`
                  : `Niş Sıralaması Tabanı: 301 Ağındaki Her Düğümün Açılışından Beri Kendi İstatistik Paneli Verileri ve Kümülatif Toplam (${data.ownSiteSnapshot.total301NodesCount ?? 12} Düğüm)`}
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                {isEn
                  ? 'All Regional & Global Niche Rankings below are calculated directly from the Cumulative Statistics (the exact sum of all 12 nodes’ own panel statistics since launch).'
                  : `Aşağıdaki Türkiye, Avrupa, Asya, Amerika ve Global niş sıralamalarının tamamı, 12 düğümün açılışlarından (${data.ownSiteSnapshot.earliestLaunchDate || '24 Nisan 2026'}) itibaren kendi istatistik panellerindeki verilerin toplamı olan Kümülatif İstatistiklere göre yapılır.`}
              </p>
            </div>
            <span className="font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
              {data.ownSiteSnapshot.live301NodesCount ?? 4}/{data.ownSiteSnapshot.total301NodesCount ?? 12}{' '}
              {isEn ? 'live nodes' : 'canlı düğüm'} · Σ 12 Düğüm = Kümülatif Taban
            </span>
          </div>

          {/* Per-Node Individual Table inside Niche Benchmark Tab */}
          {data.ownSiteSnapshot.perNodeBreakdown && data.ownSiteSnapshot.perNodeBreakdown.length > 0 && (
            <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
              <table className="w-full text-left border-collapse text-[11px] font-mono tabular-nums">
                <thead className="bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-1.5 px-2.5">#</th>
                    <th className="py-1.5 px-2.5">301 Düğümü (Kendi İstatistik Paneli)</th>
                    <th className="py-1.5 px-2.5">Açılış</th>
                    <th className="py-1.5 px-2.5 text-right">Panel Eser (Kanonik)</th>
                    <th className="py-1.5 px-2.5 text-right">Görüntülenme</th>
                    <th className="py-1.5 px-2.5 text-right">Net Okuma</th>
                    <th className="py-1.5 px-2.5 text-right">Tekil Okur</th>
                    <th className="py-1.5 px-2.5 text-right">Okuma Süresi</th>
                    <th className="py-1.5 px-2.5 text-right">Sesli Dinleme</th>
                    <th className="py-1.5 px-2.5 text-right">Simülatör</th>
                    <th className="py-1.5 px-2.5 text-right">Pay (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {data.ownSiteSnapshot.perNodeBreakdown.map((n, idx) => (
                    <tr key={n.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="py-1.5 px-2.5 text-slate-400">{idx + 1}</td>
                      <td className="py-1.5 px-2.5 font-semibold text-slate-900 dark:text-slate-100">
                        {n.domain}
                        {n.expectedStatus === 'LIVE_MAIN_HUB' && (
                          <span className="ml-1.5 text-[10px] text-emerald-700 dark:text-emerald-400">[ANA HUB]</span>
                        )}
                      </td>
                      <td className="py-1.5 px-2.5 text-slate-500">{n.launchDate}</td>
                      <td className="py-1.5 px-2.5 text-right">
                        {fmtNum(n.ownPanelWorksCount)} ({fmtNum(n.verifiedContentCount)})
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-sky-700 dark:text-sky-400 font-semibold">
                        {fmtNum(n.verifiedViews)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-emerald-700 dark:text-emerald-400 font-semibold">
                        {fmtNum(n.verifiedReads)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-indigo-700 dark:text-indigo-400">
                        {fmtNum(n.verifiedUniqueReaders)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                        {fmtNum(Math.floor((n.verifiedReadingMinutes || 0) / 60))} sa {(n.verifiedReadingMinutes || 0) % 60} dk
                      </td>
                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                        {fmtNum(Math.floor((n.verifiedAudioMinutes || 0) / 60))} sa {(n.verifiedAudioMinutes || 0) % 60} dk
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-amber-700 dark:text-amber-400">
                        {fmtNum(n.verifiedSimulatorRuns)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right">
                        %{n.shareOfVerifiedReadsPct.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-900 text-white dark:bg-slate-800 font-bold">
                    <td className="py-2 px-2.5">Σ</td>
                    <td className="py-2 px-2.5 font-sans" colSpan={2}>
                      KÜMÜLATİF İSTATİSTİKLER (12 DÜĞÜMÜN TOPLAMI · NİŞ SIRALAMASI TABANI)
                    </td>
                    <td className="py-2 px-2.5 text-right">
                      {fmtNum(
                        data.ownSiteSnapshot.totalWorksAcross301Network ??
                          data.ownSiteSnapshot.totalArticles + data.ownSiteSnapshot.totalProjects
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-right text-sky-300">
                      {fmtNum(data.ownSiteSnapshot.totalViews)}
                    </td>
                    <td className="py-2 px-2.5 text-right text-emerald-300">
                      {fmtNum(data.ownSiteSnapshot.totalReads)}
                    </td>
                    <td className="py-2 px-2.5 text-right text-indigo-300">
                      {fmtNum(data.ownSiteSnapshot.totalUniqueReaders ?? 0)}
                    </td>
                    <td className="py-2 px-2.5 text-right whitespace-nowrap">
                      {fmtNum(Math.floor((data.ownSiteSnapshot.totalReadingMinutes ?? 0) / 60))} sa{' '}
                      {(data.ownSiteSnapshot.totalReadingMinutes ?? 0) % 60} dk
                    </td>
                    <td className="py-2 px-2.5 text-right whitespace-nowrap">
                      {fmtNum(Math.floor((data.ownSiteSnapshot.totalAudioMinutes ?? 0) / 60))} sa{' '}
                      {(data.ownSiteSnapshot.totalAudioMinutes ?? 0) % 60} dk
                    </td>
                    <td className="py-2 px-2.5 text-right text-amber-300">
                      {fmtNum(data.ownSiteSnapshot.totalSimulatorRuns ?? 0)}
                    </td>
                    <td className="py-2 px-2.5 text-right text-emerald-300">%100.00</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Separate Cumulative KPI Strip Feeding the Niche Ranking */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 font-mono tabular-nums">
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Kümülatif Arşiv &amp; Repo</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {fmtNum(
                  data.ownSiteSnapshot.totalWorksAcross301Network ??
                    data.ownSiteSnapshot.totalArticles + data.ownSiteSnapshot.totalProjects
                )}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Σ Kümülatif Görüntülenme</div>
              <div className="text-sm font-bold text-sky-700 dark:text-sky-400">
                {fmtNum(data.ownSiteSnapshot.totalViews)}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Σ Kümülatif Net Okuma</div>
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {fmtNum(data.ownSiteSnapshot.totalReads)}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Σ Kümülatif Tekil Okur</div>
              <div className="text-sm font-bold text-indigo-700 dark:text-indigo-400">
                {fmtNum(data.ownSiteSnapshot.totalUniqueReaders ?? 0)}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Σ Okuma Süresi</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {fmtNum(Math.floor((data.ownSiteSnapshot.totalReadingMinutes ?? 0) / 60))} sa{' '}
                {(data.ownSiteSnapshot.totalReadingMinutes ?? 0) % 60} dk
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Σ Sesli Dinleme</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {fmtNum(Math.floor((data.ownSiteSnapshot.totalAudioMinutes ?? 0) / 60))} sa{' '}
                {(data.ownSiteSnapshot.totalAudioMinutes ?? 0) % 60} dk
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">Σ Sim · Video · Atıf</div>
              <div className="text-sm font-bold text-amber-700 dark:text-amber-400">
                {fmtNum(data.ownSiteSnapshot.totalSimulatorRuns ?? 0)} · {fmtNum(data.ownSiteSnapshot.totalVideoPlays ?? 0)} · {fmtNum(data.ownSiteSnapshot.totalCitations)}
              </div>
            </div>
            <div className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2">
              <div className="font-sans text-[10px] text-slate-500">301 Otorite &amp; Skor</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {data.ownSiteSnapshot.domainAuthorityIndex} / {data.ownSiteSnapshot.compositeScore.toFixed(1)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4-Boyutlu Kohort Kıyaslaması & Metrik Metrik Net Sıralama (Aynı Niş Aynı Yaş, Aynı Niş Farklı Yaş, Bireysel, Topluluk) */}
      {data && data.cohorts && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isEn
                  ? '4-Cohort & Metric-by-Metric Net Ranking (Based on 12-Node Cumulative Totals)'
                  : 'Kümülatif Toplam Bazlı 4 Boyutlu Kıyaslama ve Metrik Metrik Net Sıralama (Aynı Niş Aynı Yaş · Aynı Niş Farklı Yaş · Bireysel · Topluluk)'}
              </h4>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {isEn
                  ? 'Compares the 301 network cumulative totals against peers across Same Niche Same Age (2023–2026), Same Niche Different Age (1917–2022), Individual Researcher, and Community/Institutional cohorts.'
                  : '301 ağındaki 12 düğümün kümülatif toplamı baz alınarak; Aynı Niş Aynı Yaş (2023–2026), Aynı Niş Farklı Yaş (1917–2022), Bireysel (Tek Yazar/Araştırmacı) ve Topluluk (Çok Yazarlı/Kurumsal) kategorilerinde metrik metrik kıyaslama ve net sıralama.'}
              </p>
            </div>
            <span className="font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-400">
              Σ 12 Düğüm Kümülatif Skoru: {data.ownSiteSnapshot.compositeScore.toFixed(1)}/100 · Teknik: {data.ownSiteSnapshot.technicalInnovationScore.toFixed(1)}/100
            </span>
          </div>

          {/* 4 Cohort Net Ranking Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {COHORT_ORDER.map((ck) => {
              const c = data.cohorts[ck];
              if (!c) return null;
              const isSelected = selectedCohort === ck;
              return (
                <button
                  key={ck}
                  type="button"
                  onClick={() => setSelectedCohort(ck)}
                  className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-slate-900 dark:border-sky-400 bg-slate-900 text-white dark:bg-slate-900 dark:text-white ring-1 ring-slate-900 dark:ring-sky-400'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider opacity-80">
                      {c.cohortBadgeTr}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-emerald-500 dark:text-emerald-400 font-semibold">
                      Teknik #{c.ownTechnicalRank}/{c.totalRanked}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold line-clamp-1">
                    {isEn ? c.cohortLabelEn : c.cohortLabelTr}
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <div>
                      <span className="text-xs opacity-75 mr-1">Net Sıra:</span>
                      <span className="text-2xl font-bold">#{c.ownNetRank}</span>
                      <span className="text-xs opacity-75"> / {c.totalRanked}</span>
                    </div>
                    <span className="text-[11px] opacity-85">
                      {c.aheadOfCohortAvgBy >= 0
                        ? `Ort. +${c.aheadOfCohortAvgBy.toFixed(1)}`
                        : `Ort. ${c.aheadOfCohortAvgBy.toFixed(1)}`}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono tabular-nums opacity-80 truncate">
                    Lider: {c.leaderDomain} ({c.leaderScore.toFixed(1)}) · Kohort Ort: {c.cohortAverageScore.toFixed(1)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Metric-by-Metric Comparison Table Across All 4 Cohorts & Overall */}
          {data.metricByMetricComparison && data.metricByMetricComparison.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {isEn
                    ? 'Metric-by-Metric Comparison & Net Ranking Table (12 Metrics × 4 Cohorts + Overall)'
                    : 'Metrik Metrik Kıyaslama ve Net Sıralama Tablosu (Kümülatif Toplam Bazında 12 Metrik × 4 Boyut + Genel Sıralama)'}
                </h5>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Her hücrede: Net Sıralama (#Sıra/Toplam) · Kohort Ortalaması · Kohort Lideri
                </span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-[11px] font-mono tabular-nums">
                  <thead className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 px-3 font-sans font-semibold">Kıyaslanan Metrik (301 Ağı Kümülatif)</th>
                      <th className="py-2 px-2.5 text-right font-sans font-semibold">301 Kümülatif Değer (Σ 12 Düğüm)</th>
                      <th className="py-2 px-2.5 text-center font-sans font-semibold">Aynı Niş · Aynı Yaş (2023–2026)</th>
                      <th className="py-2 px-2.5 text-center font-sans font-semibold">Aynı Niş · Farklı Yaş (1917–2022)</th>
                      <th className="py-2 px-2.5 text-center font-sans font-semibold">Bireysel (Tek Yazar / Araştırmacı)</th>
                      <th className="py-2 px-2.5 text-center font-sans font-semibold">Topluluk &amp; Kurumsal (Çok Yazarlı)</th>
                      <th className="py-2 px-2.5 text-center font-sans font-semibold">Tüm Niş Genel Net Sıra</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {data.metricByMetricComparison.map((row) => {
                      const isOverallScore = row.metricKey === 'composite_niche_score';
                      const renderCell = (cell: typeof row.sameNicheSameAge) => (
                        <div className="flex flex-col items-center">
                          <span
                            className={`font-bold ${
                              cell.rank === 1
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : cell.rank <= 3
                                  ? 'text-sky-700 dark:text-sky-400'
                                  : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            #{cell.rank} / {cell.totalRanked}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            Ort: {fmtCompactReads(Math.round(cell.peerAverage), false)} · Lider: {cell.leaderDomain}
                          </span>
                        </div>
                      );
                      return (
                        <tr
                          key={row.metricKey}
                          className={
                            isOverallScore
                              ? 'bg-slate-900/5 dark:bg-sky-950/40 font-semibold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                          }
                        >
                          <td className="py-2 px-3 font-sans text-slate-900 dark:text-slate-100">
                            {isEn ? row.metricLabelEn : row.metricLabelTr}
                          </td>
                          <td className="py-2 px-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {row.ownFormattedValue}
                          </td>
                          <td className="py-2 px-2.5 text-center">{renderCell(row.sameNicheSameAge)}</td>
                          <td className="py-2 px-2.5 text-center">{renderCell(row.sameNicheDifferentAge)}</td>
                          <td className="py-2 px-2.5 text-center">{renderCell(row.individualCohort)}</td>
                          <td className="py-2 px-2.5 text-center">{renderCell(row.communityCohort)}</td>
                          <td className="py-2 px-2.5 text-center">{renderCell(row.overallAllPeers)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Selected Cohort Peer Table */}
          {data.cohorts[selectedCohort] && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {isEn
                      ? `${data.cohorts[selectedCohort].cohortLabelEn} — Net Ranking Table`
                      : `${data.cohorts[selectedCohort].cohortLabelTr} — Kohort İçi Net Sıralama Tablosu`}
                  </h5>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {isEn
                      ? data.cohorts[selectedCohort].cohortDescriptionEn
                      : data.cohorts[selectedCohort].cohortDescriptionTr}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {COHORT_ORDER.map((ck) => {
                    const c = data.cohorts[ck];
                    return (
                      <button
                        key={ck}
                        type="button"
                        onClick={() => setSelectedCohort(ck)}
                        className={`rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          selectedCohort === ck
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {c.cohortBadgeTr} (#{c.ownNetRank}/{c.totalRanked})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-[11px] font-mono tabular-nums">
                  <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 px-2.5">Net Sıra</th>
                      <th className="py-2 px-3 font-sans">Platform / Niş Odağı</th>
                      <th className="py-2 px-2.5 text-center">Kuruluş / Yaş</th>
                      <th className="py-2 px-2.5 text-center">Tür</th>
                      <th className="py-2 px-2.5 text-right">Otorite</th>
                      <th className="py-2 px-2.5 text-right">Okuma</th>
                      <th className="py-2 px-2.5 text-right">Arşiv</th>
                      <th className="py-2 px-2.5 text-right">Dil / Simülatör</th>
                      <th className="py-2 px-2.5 text-right">Teknik Sıra</th>
                      <th className="py-2 px-2.5 text-right">Genel Bileşik Skor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                    {data.cohorts[selectedCohort].sites.map((site) => (
                      <tr
                        key={`${selectedCohort}-${site.id}`}
                        className={
                          site.isOwnSite
                            ? 'bg-sky-50/90 dark:bg-sky-950/40 font-semibold'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                        }
                      >
                        <td className="py-2 px-2.5 font-bold text-slate-900 dark:text-slate-100">
                          #{site.rank}
                        </td>
                        <td className="py-2 px-3 font-sans">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {site.name}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {site.domain} · {site.country}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          {site.foundedYear} ({site.ageCohort === 'same_age' ? 'Aynı Yaş' : 'Farklı Yaş'})
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          {site.operatorType === 'individual' ? 'Bireysel' : 'Topluluk/Kurum'}
                        </td>
                        <td className="py-2 px-2.5 text-right">{site.domainAuthorityIndex}/100</td>
                        <td className="py-2 px-2.5 text-right">{fmtNum(site.monthlyReads)}</td>
                        <td className="py-2 px-2.5 text-right">{fmtNum(site.worksCount)}</td>
                        <td className="py-2 px-2.5 text-right">
                          {site.languagesSupported} dil / {site.interactiveSimulatorsCount} sim
                        </td>
                        <td className="py-2 px-2.5 text-right text-emerald-700 dark:text-emerald-400">
                          #{site.technicalInnovationRank} ({site.technicalInnovationScore.toFixed(1)})
                        </td>
                        <td className="py-2 px-2.5 text-right font-bold text-slate-900 dark:text-white">
                          {site.compositeScore.toFixed(1)}/100
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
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
