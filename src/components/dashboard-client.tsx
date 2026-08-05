"use client";

import { useEffect, useMemo, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  ChannelSummary,
  CountryBreakdown,
  DailyMetric,
  PlaylistBreakdown,
  RetentionPoint,
  TrafficSourceBreakdown,
  VideoPerformance,
} from "@/lib/youtube";
import { presetRange, previousPeriodRange, type DateRange } from "@/lib/dateRange";
import { DateRangeMenu } from "@/components/date-range-menu";

interface OverviewResponse {
  channel: ChannelSummary;
  dateRange: { startDate: string; endDate: string };
  revenueAvailable: boolean;
  daily: DailyMetric[];
  error?: string;
}

interface VideosResponse {
  dateRange: { startDate: string; endDate: string };
  videos: VideoPerformance[];
  revenueAvailable: boolean;
  error?: string;
}

interface TrafficSourcesResponse {
  sources: TrafficSourceBreakdown[];
  error?: string;
}

interface CountriesResponse {
  countries: CountryBreakdown[];
  error?: string;
}

interface RetentionResponse {
  points: RetentionPoint[];
  error?: string;
}

interface PlaylistsResponse {
  playlists: PlaylistBreakdown[];
  error?: string;
}

interface ColumnConfig {
  key: keyof VideoPerformance | "title";
  label: string;
  default: boolean;
  format: (video: VideoPerformance) => string;
}

const VIDEO_COLUMNS: ColumnConfig[] = [
  { key: "views", label: "視聴回数", default: true, format: (v) => formatNumber(v.views) },
  {
    key: "averageViewDuration",
    label: "平均視聴時間",
    default: true,
    format: (v) => formatDuration(v.averageViewDuration),
  },
  {
    key: "averageViewPercentage",
    label: "平均視聴率",
    default: true,
    format: (v) => `${v.averageViewPercentage.toFixed(1)}%`,
  },
  { key: "likes", label: "高評価(累計)", default: false, format: (v) => formatNumber(v.likes) },
  {
    key: "comments",
    label: "コメント(累計)",
    default: false,
    format: (v) => formatNumber(v.comments),
  },
  {
    key: "estimatedRevenue",
    label: "推定収益",
    default: false,
    format: (v) => formatYen(v.estimatedRevenue),
  },
];

type Totals = {
  views: number;
  minutesWatched: number;
  subscribersGained: number;
  subscribersLost: number;
  revenue: number;
};

function sumDaily(daily: DailyMetric[]): Totals {
  return daily.reduce(
    (acc, day) => ({
      views: acc.views + day.views,
      minutesWatched: acc.minutesWatched + day.estimatedMinutesWatched,
      subscribersGained: acc.subscribersGained + day.subscribersGained,
      subscribersLost: acc.subscribersLost + day.subscribersLost,
      revenue: acc.revenue + day.estimatedRevenue,
    }),
    { views: 0, minutesWatched: 0, subscribersGained: 0, subscribersLost: 0, revenue: 0 }
  );
}

export function DashboardClient() {
  const { data: session } = useSession();
  const [dateRange, setDateRange] = useState<DateRange>(() => presetRange(28));
  const [rangeLabel, setRangeLabel] = useState("過去28日間");
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [videosData, setVideosData] = useState<VideosResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibleColumns, setVisibleColumns] = useState<Set<string>>(
    new Set(VIDEO_COLUMNS.filter((c) => c.default).map((c) => c.key))
  );

  const [showComparison, setShowComparison] = useState(false);
  const [previousOverview, setPreviousOverview] = useState<OverviewResponse | null>(null);

  const [showTrafficSources, setShowTrafficSources] = useState(false);
  const [trafficSources, setTrafficSources] = useState<TrafficSourceBreakdown[] | null>(null);
  const [trafficLoading, setTrafficLoading] = useState(false);

  const [showCountries, setShowCountries] = useState(false);
  const [countries, setCountries] = useState<CountryBreakdown[] | null>(null);
  const [countriesLoading, setCountriesLoading] = useState(false);

  const [videoSearch, setVideoSearch] = useState("");
  const [sortKey, setSortKey] = useState<ColumnConfig["key"]>("views");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [showWeekday, setShowWeekday] = useState(false);

  const [showTrending, setShowTrending] = useState(false);
  const [previousVideos, setPreviousVideos] = useState<VideoPerformance[] | null>(null);

  const [showPlaylists, setShowPlaylists] = useState(false);
  const [playlists, setPlaylists] = useState<PlaylistBreakdown[] | null>(null);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);

  const [retentionVideo, setRetentionVideo] = useState<VideoPerformance | null>(null);
  const [retentionPoints, setRetentionPoints] = useState<RetentionPoint[] | null>(null);
  const [retentionLoading, setRetentionLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const params = `start=${dateRange.startDate}&end=${dateRange.endDate}`;
        const [overviewRes, videosRes]: [OverviewResponse, VideosResponse] = await Promise.all([
          fetch(`/api/analytics/overview?${params}`).then((r) => r.json()),
          fetch(`/api/analytics/videos?${params}`).then((r) => r.json()),
        ]);
        if (cancelled) return;
        if (overviewRes.error) throw new Error(overviewRes.error);
        if (videosRes.error) throw new Error(videosRes.error);
        setOverview(overviewRes);
        setVideosData(videosRes);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "データの取得に失敗しました");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [dateRange]);

  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (!showComparison) {
        setPreviousOverview(null);
        return;
      }

      const prev = previousPeriodRange(dateRange);

      fetch(`/api/analytics/overview?start=${prev.startDate}&end=${prev.endDate}`)
        .then((r) => r.json())
        .then((res: OverviewResponse) => {
          if (!cancelled && !res.error) setPreviousOverview(res);
        })
        .catch(() => {
          /* comparison is a nice-to-have; ignore failures silently */
        });
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [showComparison, dateRange]);

  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (!showTrafficSources) {
        setTrafficSources(null);
        return;
      }

      setTrafficLoading(true);

      fetch(`/api/analytics/traffic-sources?start=${dateRange.startDate}&end=${dateRange.endDate}`)
        .then((r) => r.json())
        .then((res: TrafficSourcesResponse) => {
          if (!cancelled && !res.error) setTrafficSources(res.sources);
        })
        .finally(() => {
          if (!cancelled) setTrafficLoading(false);
        });
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [showTrafficSources, dateRange]);

  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (!showCountries) {
        setCountries(null);
        return;
      }

      setCountriesLoading(true);

      fetch(`/api/analytics/countries?start=${dateRange.startDate}&end=${dateRange.endDate}`)
        .then((r) => r.json())
        .then((res: CountriesResponse) => {
          if (!cancelled && !res.error) setCountries(res.countries);
        })
        .finally(() => {
          if (!cancelled) setCountriesLoading(false);
        });
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [showCountries, dateRange]);

  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (!showTrending) {
        setPreviousVideos(null);
        return;
      }

      const prev = previousPeriodRange(dateRange);

      fetch(`/api/analytics/videos?start=${prev.startDate}&end=${prev.endDate}`)
        .then((r) => r.json())
        .then((res: VideosResponse) => {
          if (!cancelled && !res.error) setPreviousVideos(res.videos);
        })
        .catch(() => {
          /* trending highlight is a nice-to-have; ignore failures silently */
        });
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [showTrending, dateRange]);

  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (!showPlaylists) {
        setPlaylists(null);
        return;
      }

      setPlaylistsLoading(true);

      fetch(`/api/analytics/playlists?start=${dateRange.startDate}&end=${dateRange.endDate}`)
        .then((r) => r.json())
        .then((res: PlaylistsResponse) => {
          if (!cancelled && !res.error) setPlaylists(res.playlists);
        })
        .finally(() => {
          if (!cancelled) setPlaylistsLoading(false);
        });
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [showPlaylists, dateRange]);

  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (!retentionVideo) {
        setRetentionPoints(null);
        return;
      }

      setRetentionLoading(true);

      fetch(
        `/api/analytics/retention?videoId=${retentionVideo.videoId}&start=${dateRange.startDate}&end=${dateRange.endDate}`
      )
        .then((r) => r.json())
        .then((res: RetentionResponse) => {
          if (!cancelled && !res.error) setRetentionPoints(res.points);
        })
        .finally(() => {
          if (!cancelled) setRetentionLoading(false);
        });
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [retentionVideo, dateRange]);

  const totals = useMemo(() => (overview ? sumDaily(overview.daily) : null), [overview]);
  const previousTotals = useMemo(
    () => (previousOverview ? sumDaily(previousOverview.daily) : null),
    [previousOverview]
  );

  const displayedVideos = useMemo(() => {
    if (!videosData) return [];
    const search = videoSearch.trim().toLowerCase();
    const filtered = search
      ? videosData.videos.filter((v) => v.title.toLowerCase().includes(search))
      : videosData.videos;

    return [...filtered].sort((a, b) => {
      let result: number;
      if (sortKey === "title") {
        result = a.title.localeCompare(b.title, "ja");
      } else {
        result = Number(a[sortKey] ?? 0) - Number(b[sortKey] ?? 0);
      }
      return sortDir === "asc" ? result : -result;
    });
  }, [videosData, videoSearch, sortKey, sortDir]);

  const weekdayStats = useMemo(() => {
    if (!overview) return null;
    const buckets = WEEKDAY_JA.map((label, day) => ({ day, label, views: 0, count: 0 }));
    for (const d of overview.daily) {
      const day = new Date(`${d.date}T00:00:00Z`).getUTCDay();
      buckets[day].views += d.views;
      buckets[day].count += 1;
    }
    return buckets.map((b) => ({
      label: b.label,
      day: b.day,
      averageViews: b.count > 0 ? b.views / b.count : 0,
    }));
  }, [overview]);

  const trendingByVideoId = useMemo(() => {
    const map = new Map<string, number | null>();
    if (!previousVideos) return map;
    const prevByVideoId = new Map(previousVideos.map((v) => [v.videoId, v.views]));
    for (const video of videosData?.videos ?? []) {
      const prevViews = prevByVideoId.get(video.videoId) ?? 0;
      map.set(video.videoId, calcDelta(video.views, prevViews) ?? null);
    }
    return map;
  }, [previousVideos, videosData]);

  function toggleColumn(key: string) {
    setVisibleColumns((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function toggleSort(key: ColumnConfig["key"]) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  function handleExportCsv() {
    const columns = VIDEO_COLUMNS.filter((col) => visibleColumns.has(col.key));
    const headers = ["動画タイトル", "動画URL", ...columns.map((c) => c.label)];
    const rows = displayedVideos.map((v) => [
      v.title,
      `https://www.youtube.com/watch?v=${v.videoId}`,
      ...columns.map((c) => c.format(v)),
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `video-performance-${dateRange.startDate}_${dateRange.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {overview?.channel.thumbnailUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={overview.channel.thumbnailUrl}
              alt=""
              className="h-10 w-10 rounded-full"
            />
          )}
          <div>
            <h1 className="text-lg font-semibold">
              {overview?.channel.title ?? "MOODTIME Analytics"}
            </h1>
            <p className="text-xs text-neutral-400">{session?.user?.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <DateRangeMenu
            label={rangeLabel}
            onSelect={(range, label) => {
              setDateRange(range);
              setRangeLabel(label);
            }}
          />
          <button
            onClick={() => signOut()}
            className="text-sm text-neutral-300 hover:text-white"
          >
            ログアウト
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        <ToggleButton active={showComparison} onClick={() => setShowComparison((v) => !v)}>
          前期間と比較
        </ToggleButton>
        <ToggleButton
          active={showTrafficSources}
          onClick={() => setShowTrafficSources((v) => !v)}
        >
          トラフィックソース
        </ToggleButton>
        <ToggleButton active={showCountries} onClick={() => setShowCountries((v) => !v)}>
          地域別
        </ToggleButton>
        <ToggleButton active={showWeekday} onClick={() => setShowWeekday((v) => !v)}>
          曜日別パフォーマンス
        </ToggleButton>
        <ToggleButton active={showTrending} onClick={() => setShowTrending((v) => !v)}>
          急上昇ハイライト
        </ToggleButton>
        <ToggleButton active={showPlaylists} onClick={() => setShowPlaylists((v) => !v)}>
          再生リスト別
        </ToggleButton>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900 bg-red-950/50 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading && !overview && (
        <div className="flex flex-1 items-center justify-center text-neutral-400">
          読み込み中...
        </div>
      )}

      {overview && totals && (
        <>
          <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <KpiCard
              label="視聴回数"
              value={formatNumber(totals.views)}
              delta={showComparison ? calcDelta(totals.views, previousTotals?.views) : undefined}
            />
            <KpiCard
              label="総再生時間"
              value={`${formatNumber(Math.round(totals.minutesWatched / 60))} 時間`}
              delta={
                showComparison
                  ? calcDelta(totals.minutesWatched, previousTotals?.minutesWatched)
                  : undefined
              }
            />
            <KpiCard
              label="登録者増減"
              value={`${totals.subscribersGained - totals.subscribersLost >= 0 ? "+" : ""}${formatNumber(
                totals.subscribersGained - totals.subscribersLost
              )}`}
              sub={`獲得 ${formatNumber(totals.subscribersGained)} / 減少 ${formatNumber(totals.subscribersLost)}`}
              delta={
                showComparison
                  ? calcDelta(
                      totals.subscribersGained - totals.subscribersLost,
                      previousTotals
                        ? previousTotals.subscribersGained - previousTotals.subscribersLost
                        : undefined
                    )
                  : undefined
              }
            />
            <KpiCard
              label="推定収益"
              value={overview.revenueAvailable ? formatYen(totals.revenue) : "取得不可"}
              sub={overview.revenueAvailable ? undefined : "収益データへのアクセス権がありません"}
              delta={
                showComparison && overview.revenueAvailable
                  ? calcDelta(totals.revenue, previousTotals?.revenue)
                  : undefined
              }
            />
          </section>

          <section className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
            <h2 className="mb-4 text-sm font-medium text-neutral-200">視聴回数・総再生時間の推移</h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={overview.daily}>
                  <defs>
                    <linearGradient id="views" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#818cf8" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#818cf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                  <XAxis dataKey="date" fontSize={12} tick={WeekdayAxisTick} />
                  <YAxis stroke="#d4d4d8" fontSize={12} />
                  <Tooltip
                    contentStyle={{ background: "#171717", border: "1px solid #52525b" }}
                    labelStyle={{ color: "#f4f4f5" }}
                    itemStyle={{ color: "#f4f4f5" }}
                    labelFormatter={(label) => formatTooltipDate(String(label))}
                  />
                  <Legend wrapperStyle={{ color: "#e4e4e7" }} />
                  <Area
                    type="monotone"
                    dataKey="views"
                    name="視聴回数"
                    stroke="#818cf8"
                    fill="url(#views)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
            <h2 className="mb-4 text-sm font-medium text-neutral-200">登録者数の増減</h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.daily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                  <XAxis dataKey="date" fontSize={12} tick={WeekdayAxisTick} />
                  <YAxis stroke="#d4d4d8" fontSize={12} />
                  <Tooltip
                    contentStyle={{ background: "#171717", border: "1px solid #52525b" }}
                    labelStyle={{ color: "#f4f4f5" }}
                    itemStyle={{ color: "#f4f4f5" }}
                    labelFormatter={(label) => formatTooltipDate(String(label))}
                  />
                  <Legend wrapperStyle={{ color: "#e4e4e7" }} />
                  <Bar dataKey="subscribersGained" name="増加" fill="#34d399" />
                  <Bar dataKey="subscribersLost" name="減少" fill="#f87171" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {showWeekday && weekdayStats && (
            <section className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
              <h2 className="mb-4 text-sm font-medium text-neutral-200">
                曜日別パフォーマンス(1日あたりの平均視聴回数)
              </h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekdayStats}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                    <XAxis dataKey="label" stroke="#d4d4d8" fontSize={12} />
                    <YAxis stroke="#d4d4d8" fontSize={12} />
                    <Tooltip
                      contentStyle={{ background: "#171717", border: "1px solid #52525b" }}
                      labelStyle={{ color: "#f4f4f5" }}
                      itemStyle={{ color: "#f4f4f5" }}
                    />
                    <Bar dataKey="averageViews" name="平均視聴回数">
                      {weekdayStats.map((entry) => (
                        <Cell key={entry.day} fill={weekdayBarColor(entry.day)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {showTrafficSources && (
            <section className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
              <h2 className="mb-4 text-sm font-medium text-neutral-200">トラフィックソース</h2>
              {trafficLoading && <p className="text-sm text-neutral-400">読み込み中...</p>}
              {!trafficLoading && trafficSources && (
                <BreakdownList
                  items={trafficSources.map((s) => ({ label: s.sourceLabel, views: s.views }))}
                />
              )}
              {!trafficLoading && trafficSources?.length === 0 && (
                <p className="text-sm text-neutral-400">この期間のデータがありません</p>
              )}
            </section>
          )}

          {showCountries && (
            <section className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
              <h2 className="mb-4 text-sm font-medium text-neutral-200">地域別(上位10ヶ国)</h2>
              {countriesLoading && <p className="text-sm text-neutral-400">読み込み中...</p>}
              {!countriesLoading && countries && (
                <BreakdownList
                  items={countries.map((c) => ({ label: c.countryName, views: c.views }))}
                />
              )}
              {!countriesLoading && countries?.length === 0 && (
                <p className="text-sm text-neutral-400">この期間のデータがありません</p>
              )}
            </section>
          )}

          {showPlaylists && (
            <section className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
              <h2 className="mb-4 text-sm font-medium text-neutral-200">再生リスト別</h2>
              {playlistsLoading && <p className="text-sm text-neutral-400">読み込み中...</p>}
              {!playlistsLoading && playlists && (
                <BreakdownList
                  items={playlists.map((p) => ({
                    label: `${p.title}(${p.videoCount}本)`,
                    views: p.views,
                  }))}
                />
              )}
              {!playlistsLoading && playlists?.length === 0 && (
                <p className="text-sm text-neutral-400">
                  この期間に視聴された、再生リストに含まれる動画がありません
                </p>
              )}
            </section>
          )}

          {retentionVideo && (
            <section className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-sm font-medium text-neutral-200">
                  視聴維持率:{" "}
                  <span className="text-neutral-100">{retentionVideo.title}</span>
                </h2>
                <button
                  onClick={() => setRetentionVideo(null)}
                  className="text-xs text-neutral-400 hover:text-white"
                >
                  閉じる ✕
                </button>
              </div>
              {retentionLoading && <p className="text-sm text-neutral-400">読み込み中...</p>}
              {!retentionLoading && retentionPoints && retentionPoints.length > 0 && (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={retentionPoints.map((p) => ({
                        elapsedSeconds:
                          retentionVideo.durationSeconds > 0
                            ? Math.round(p.elapsedVideoTimeRatio * retentionVideo.durationSeconds)
                            : Math.round(p.elapsedVideoTimeRatio * 100),
                        retention: Math.round(p.audienceWatchRatio * 1000) / 10,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" />
                      <XAxis
                        dataKey="elapsedSeconds"
                        stroke="#d4d4d8"
                        fontSize={12}
                        tickFormatter={
                          retentionVideo.durationSeconds > 0
                            ? formatDuration
                            : (v: number) => `${v}%`
                        }
                        label={{
                          value:
                            retentionVideo.durationSeconds > 0 ? "再生位置" : "動画の経過位置",
                          position: "insideBottom",
                          offset: -5,
                          fill: "#a3a3a3",
                        }}
                      />
                      <YAxis stroke="#d4d4d8" fontSize={12} unit="%" />
                      <Tooltip
                        contentStyle={{ background: "#171717", border: "1px solid #52525b" }}
                        labelStyle={{ color: "#f4f4f5" }}
                        itemStyle={{ color: "#f4f4f5" }}
                        formatter={(value) => [`${value}%`, "視聴維持率"]}
                        labelFormatter={(label) =>
                          retentionVideo.durationSeconds > 0
                            ? `再生位置 ${formatDuration(Number(label))}`
                            : `動画の${label}%地点`
                        }
                      />
                      <Line
                        type="monotone"
                        dataKey="retention"
                        stroke="#818cf8"
                        dot={false}
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
              {!retentionLoading && retentionPoints?.length === 0 && (
                <p className="text-sm text-neutral-400">
                  この動画・期間の視聴維持率データがありません
                </p>
              )}
            </section>
          )}

          <section className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-neutral-200">
                動画別パフォーマンス
                {videosData && `(${videosData.videos.length}本)`}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {VIDEO_COLUMNS.map((col) => (
                  <button
                    key={col.key}
                    onClick={() => toggleColumn(col.key)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      visibleColumns.has(col.key)
                        ? "border-indigo-500 bg-indigo-500 text-white"
                        : "border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200"
                    }`}
                  >
                    {col.label}
                  </button>
                ))}
                <button
                  onClick={handleExportCsv}
                  className="rounded-full border border-neutral-700 px-3 py-1 text-xs font-medium text-neutral-300 hover:border-neutral-500 hover:text-white"
                >
                  CSVをエクスポート
                </button>
              </div>
            </div>
            <input
              type="text"
              value={videoSearch}
              onChange={(e) => setVideoSearch(e.target.value)}
              placeholder="動画タイトルで検索..."
              className="mb-4 w-full max-w-sm rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-1.5 text-sm text-neutral-100 placeholder:text-neutral-500"
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-neutral-300">
                  <tr className="border-b border-neutral-700">
                    <SortableHeader
                      label="動画"
                      active={sortKey === "title"}
                      dir={sortDir}
                      onClick={() => toggleSort("title")}
                    />
                    {VIDEO_COLUMNS.filter((col) => visibleColumns.has(col.key)).map((col) => (
                      <SortableHeader
                        key={col.key}
                        label={col.label}
                        active={sortKey === col.key}
                        dir={sortDir}
                        onClick={() => toggleSort(col.key)}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayedVideos.map((video, i) => (
                    <tr
                      key={video.videoId}
                      className={`border-b border-neutral-800 ${i % 2 === 1 ? "bg-neutral-950/50" : ""}`}
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <a
                            href={`https://www.youtube.com/watch?v=${video.videoId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-3 hover:underline"
                          >
                            {video.thumbnailUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={video.thumbnailUrl}
                                alt=""
                                className="h-10 w-16 shrink-0 rounded object-cover"
                              />
                            )}
                            <span className="line-clamp-2 max-w-xs text-neutral-100">
                              {video.title}
                            </span>
                          </a>
                          {showTrending && <TrendingBadge delta={trendingByVideoId.get(video.videoId)} />}
                          <button
                            onClick={() => setRetentionVideo(video)}
                            className="shrink-0 whitespace-nowrap text-xs text-indigo-400 hover:text-indigo-300"
                          >
                            維持率
                          </button>
                        </div>
                      </td>
                      {VIDEO_COLUMNS.filter((col) => visibleColumns.has(col.key)).map((col) => (
                        <td key={col.key} className="py-3 pr-4 text-neutral-200">
                          {col.format(video)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {videosData && videosData.videos.length > 0 && displayedVideos.length === 0 && (
                <p className="py-6 text-center text-neutral-400">
                  検索条件に一致する動画がありません
                </p>
              )}
              {videosData?.videos.length === 0 && (
                <p className="py-6 text-center text-neutral-400">
                  この期間の動画データがありません
                </p>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function ToggleButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
        active
          ? "border-indigo-500 bg-indigo-500 text-white"
          : "border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-neutral-500 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function SortableHeader({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: "asc" | "desc";
  onClick: () => void;
}) {
  return (
    <th className="py-2 pr-4 font-medium">
      <button
        onClick={onClick}
        className={`flex items-center gap-1 hover:text-white ${active ? "text-white" : ""}`}
      >
        {label}
        {active && <span aria-hidden>{dir === "asc" ? "▲" : "▼"}</span>}
      </button>
    </th>
  );
}

function BreakdownList({ items }: { items: { label: string; views: number }[] }) {
  const total = items.reduce((sum, item) => sum + item.views, 0);
  return (
    <div className="space-y-2">
      {items.map((item) => {
        const pct = total > 0 ? (item.views / total) * 100 : 0;
        return (
          <div key={item.label} className="flex items-center gap-3 text-sm">
            <span className="w-40 shrink-0 truncate text-neutral-300">{item.label}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-800">
              <div
                className="h-full rounded-full bg-indigo-500"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-20 shrink-0 text-right text-neutral-200">
              {formatNumber(item.views)}
            </span>
            <span className="w-14 shrink-0 text-right text-neutral-500">{pct.toFixed(1)}%</span>
          </div>
        );
      })}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  delta,
}: {
  label: string;
  value: string;
  sub?: string;
  delta?: number | null;
}) {
  return (
    <div className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
      <p className="text-xs text-neutral-400">{label}</p>
      <p className="mt-1 flex items-center gap-2 text-2xl font-semibold text-white">
        {value}
        {delta !== undefined && <DeltaBadge delta={delta} />}
      </p>
      {sub && <p className="mt-1 text-xs text-neutral-400">{sub}</p>}
    </div>
  );
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) {
    return (
      <span className="rounded-full bg-neutral-700 px-2 py-0.5 text-xs font-medium text-neutral-200">
        新規
      </span>
    );
  }

  const positive = delta >= 0;
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        positive ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"
      }`}
    >
      {positive ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}%
    </span>
  );
}

function calcDelta(current: number, previous: number | undefined): number | null | undefined {
  if (previous === undefined) return undefined;
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("ja-JP").format(Math.round(value));
}

function formatYen(value: number): string {
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
  }).format(value);
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"];

function formatAxisDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAY_JA[d.getUTCDay()]})`;
}

function formatTooltipDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日(${WEEKDAY_JA[d.getUTCDay()]})`;
}

const SATURDAY_COLOR = "#60a5fa";
const SUNDAY_COLOR = "#f87171";

function weekdayAxisColor(day: number): string {
  if (day === 6) return SATURDAY_COLOR;
  if (day === 0) return SUNDAY_COLOR;
  return "#d4d4d8";
}

function weekdayBarColor(day: number): string {
  if (day === 6) return SATURDAY_COLOR;
  if (day === 0) return SUNDAY_COLOR;
  return "#818cf8";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function WeekdayAxisTick(props: any) {
  const { x = 0, y = 0, payload } = props;
  if (!payload) return null;
  const day = new Date(`${payload.value}T00:00:00Z`).getUTCDay();
  return (
    <text x={x} y={Number(y) + 12} textAnchor="middle" fontSize={12} fill={weekdayAxisColor(day)}>
      {formatAxisDate(payload.value)}
    </text>
  );
}

function TrendingBadge({ delta }: { delta: number | null | undefined }) {
  if (delta === undefined) return null;
  if (delta === null) {
    return (
      <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-400">
        🔥 NEW
      </span>
    );
  }
  if (delta < 30) return null;
  return (
    <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-400">
      🔥 +{delta.toFixed(0)}%
    </span>
  );
}
