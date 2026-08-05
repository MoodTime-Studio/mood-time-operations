"use client";

import { useEffect, useMemo, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChannelSummary, DailyMetric, VideoPerformance } from "@/lib/youtube";
import { presetRange, type DateRange } from "@/lib/dateRange";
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
];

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

  const totals = useMemo(() => {
    if (!overview) return null;
    return overview.daily.reduce(
      (acc, day) => ({
        views: acc.views + day.views,
        minutesWatched: acc.minutesWatched + day.estimatedMinutesWatched,
        subscribersGained: acc.subscribersGained + day.subscribersGained,
        subscribersLost: acc.subscribersLost + day.subscribersLost,
        revenue: acc.revenue + day.estimatedRevenue,
      }),
      { views: 0, minutesWatched: 0, subscribersGained: 0, subscribersLost: 0, revenue: 0 }
    );
  }, [overview]);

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
            <KpiCard label="視聴回数" value={formatNumber(totals.views)} />
            <KpiCard
              label="総再生時間"
              value={`${formatNumber(Math.round(totals.minutesWatched / 60))} 時間`}
            />
            <KpiCard
              label="登録者増減"
              value={`${totals.subscribersGained - totals.subscribersLost >= 0 ? "+" : ""}${formatNumber(
                totals.subscribersGained - totals.subscribersLost
              )}`}
              sub={`獲得 ${formatNumber(totals.subscribersGained)} / 減少 ${formatNumber(totals.subscribersLost)}`}
            />
            <KpiCard
              label="推定収益"
              value={overview.revenueAvailable ? formatYen(totals.revenue) : "取得不可"}
              sub={overview.revenueAvailable ? undefined : "収益データへのアクセス権がありません"}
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
                  <XAxis
                    dataKey="date"
                    stroke="#d4d4d8"
                    fontSize={12}
                    tickFormatter={formatAxisDate}
                  />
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
                  <XAxis
                    dataKey="date"
                    stroke="#d4d4d8"
                    fontSize={12}
                    tickFormatter={formatAxisDate}
                  />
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

          <section className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-neutral-200">
                動画別パフォーマンス
                {videosData && `(${videosData.videos.length}本)`}
              </h2>
              <div className="flex flex-wrap gap-2">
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
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-neutral-300">
                  <tr className="border-b border-neutral-700">
                    <th className="py-2 pr-4 font-medium">動画</th>
                    {VIDEO_COLUMNS.filter((col) => visibleColumns.has(col.key)).map((col) => (
                      <th key={col.key} className="py-2 pr-4 font-medium">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {videosData?.videos.map((video, i) => (
                    <tr
                      key={video.videoId}
                      className={`border-b border-neutral-800 ${i % 2 === 1 ? "bg-neutral-950/50" : ""}`}
                    >
                      <td className="py-3 pr-4">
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
                              className="h-10 w-16 rounded object-cover"
                            />
                          )}
                          <span className="line-clamp-2 max-w-xs text-neutral-100">
                            {video.title}
                          </span>
                        </a>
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

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 shadow-sm">
      <p className="text-xs text-neutral-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-white">{value}</p>
      {sub && <p className="mt-1 text-xs text-neutral-400">{sub}</p>}
    </div>
  );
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
