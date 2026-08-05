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

const RANGE_OPTIONS = [
  { label: "7日間", days: 7 },
  { label: "28日間", days: 28 },
  { label: "90日間", days: 90 },
];

export function DashboardClient() {
  const { data: session } = useSession();
  const [days, setDays] = useState(28);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [videosData, setVideosData] = useState<VideosResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const [overviewRes, videosRes]: [OverviewResponse, VideosResponse] = await Promise.all([
          fetch(`/api/analytics/overview?days=${days}`).then((r) => r.json()),
          fetch(`/api/analytics/videos?days=${days}&limit=10`).then((r) => r.json()),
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
  }, [days]);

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
            <p className="text-xs text-neutral-500">{session?.user?.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex rounded-full border border-neutral-800 p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                onClick={() => setDays(opt.days)}
                className={`rounded-full px-3 py-1 text-sm transition ${
                  days === opt.days
                    ? "bg-neutral-100 text-neutral-900"
                    : "text-neutral-400 hover:text-neutral-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => signOut()}
            className="text-sm text-neutral-400 hover:text-neutral-100"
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
        <div className="flex flex-1 items-center justify-center text-neutral-500">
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

          <section className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
            <h2 className="mb-4 text-sm font-medium text-neutral-300">視聴回数・総再生時間の推移</h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={overview.daily}>
                  <defs>
                    <linearGradient id="views" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#818cf8" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#818cf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                  <XAxis dataKey="date" stroke="#737373" fontSize={12} />
                  <YAxis stroke="#737373" fontSize={12} />
                  <Tooltip
                    contentStyle={{ background: "#171717", border: "1px solid #262626" }}
                    labelStyle={{ color: "#e5e5e5" }}
                  />
                  <Legend />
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

          <section className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
            <h2 className="mb-4 text-sm font-medium text-neutral-300">登録者数の増減</h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.daily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                  <XAxis dataKey="date" stroke="#737373" fontSize={12} />
                  <YAxis stroke="#737373" fontSize={12} />
                  <Tooltip
                    contentStyle={{ background: "#171717", border: "1px solid #262626" }}
                    labelStyle={{ color: "#e5e5e5" }}
                  />
                  <Legend />
                  <Bar dataKey="subscribersGained" name="増加" fill="#34d399" />
                  <Bar dataKey="subscribersLost" name="減少" fill="#f87171" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
            <h2 className="mb-4 text-sm font-medium text-neutral-300">動画別パフォーマンス(上位10本)</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-neutral-500">
                  <tr className="border-b border-neutral-800">
                    <th className="py-2 pr-4 font-normal">動画</th>
                    <th className="py-2 pr-4 font-normal">視聴回数</th>
                    <th className="py-2 pr-4 font-normal">平均視聴時間</th>
                    <th className="py-2 pr-4 font-normal">平均視聴率</th>
                    <th className="py-2 pr-4 font-normal">高評価</th>
                    <th className="py-2 pr-4 font-normal">コメント</th>
                  </tr>
                </thead>
                <tbody>
                  {videosData?.videos.map((video) => (
                    <tr key={video.videoId} className="border-b border-neutral-900">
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
                          <span className="line-clamp-2 max-w-xs">{video.title}</span>
                        </a>
                      </td>
                      <td className="py-3 pr-4">{formatNumber(video.views)}</td>
                      <td className="py-3 pr-4">{formatDuration(video.averageViewDuration)}</td>
                      <td className="py-3 pr-4">{video.averageViewPercentage.toFixed(1)}%</td>
                      <td className="py-3 pr-4">{formatNumber(video.likes)}</td>
                      <td className="py-3 pr-4">{formatNumber(video.comments)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {videosData?.videos.length === 0 && (
                <p className="py-6 text-center text-neutral-500">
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
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {sub && <p className="mt-1 text-xs text-neutral-500">{sub}</p>}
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
