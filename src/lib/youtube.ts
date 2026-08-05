import { google } from "googleapis";

function getAuthClient(accessToken: string) {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return auth;
}

export interface ChannelSummary {
  id: string;
  title: string;
  thumbnailUrl: string;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
}

export async function getMyChannel(accessToken: string): Promise<ChannelSummary> {
  const youtube = google.youtube({ version: "v3", auth: getAuthClient(accessToken) });
  const res = await youtube.channels.list({
    part: ["snippet", "statistics"],
    mine: true,
  });

  const channel = res.data.items?.[0];
  if (!channel || !channel.id) {
    throw new Error("チャンネル情報を取得できませんでした");
  }

  return {
    id: channel.id,
    title: channel.snippet?.title ?? "",
    thumbnailUrl: channel.snippet?.thumbnails?.default?.url ?? "",
    subscriberCount: Number(channel.statistics?.subscriberCount ?? 0),
    viewCount: Number(channel.statistics?.viewCount ?? 0),
    videoCount: Number(channel.statistics?.videoCount ?? 0),
  };
}

export interface DailyMetric {
  date: string;
  views: number;
  estimatedMinutesWatched: number;
  averageViewDuration: number;
  subscribersGained: number;
  subscribersLost: number;
  estimatedRevenue: number;
}

export async function getDailyMetrics(
  accessToken: string,
  channelId: string,
  startDate: string,
  endDate: string,
  includeRevenue: boolean
): Promise<DailyMetric[]> {
  const youtubeAnalytics = google.youtubeAnalytics({
    version: "v2",
    auth: getAuthClient(accessToken),
  });

  const metrics = [
    "views",
    "estimatedMinutesWatched",
    "averageViewDuration",
    "subscribersGained",
    "subscribersLost",
    ...(includeRevenue ? ["estimatedRevenue"] : []),
  ];

  const res = await youtubeAnalytics.reports.query({
    ids: `channel==${channelId}`,
    startDate,
    endDate,
    metrics: metrics.join(","),
    dimensions: "day",
    sort: "day",
    ...(includeRevenue ? { currency: "JPY" } : {}),
  });

  const rows = res.data.rows ?? [];
  return rows.map((row) => ({
    date: String(row[0]),
    views: Number(row[1] ?? 0),
    estimatedMinutesWatched: Number(row[2] ?? 0),
    averageViewDuration: Number(row[3] ?? 0),
    subscribersGained: Number(row[4] ?? 0),
    subscribersLost: Number(row[5] ?? 0),
    estimatedRevenue: includeRevenue ? Number(row[6] ?? 0) : 0,
  }));
}

export interface VideoPerformance {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  publishedAt: string;
  views: number;
  estimatedMinutesWatched: number;
  averageViewDuration: number;
  averageViewPercentage: number;
  likes: number;
  comments: number;
  subscribersGained: number;
}

const VIDEO_METRICS_BASIC = [
  "views",
  "estimatedMinutesWatched",
  "averageViewDuration",
  "averageViewPercentage",
  "subscribersGained",
];

export async function getTopVideos(
  accessToken: string,
  channelId: string,
  startDate: string,
  endDate: string,
  maxResults = 200
): Promise<VideoPerformance[]> {
  const youtubeAnalytics = google.youtubeAnalytics({
    version: "v2",
    auth: getAuthClient(accessToken),
  });

  const analyticsRes = await youtubeAnalytics.reports.query({
    ids: `channel==${channelId}`,
    startDate,
    endDate,
    metrics: VIDEO_METRICS_BASIC.join(","),
    dimensions: "video",
    sort: "-views",
    maxResults,
  });

  const rows = analyticsRes.data.rows ?? [];
  if (rows.length === 0) return [];

  const videoIds = rows.map((row) => String(row[0]));

  const youtube = google.youtube({ version: "v3", auth: getAuthClient(accessToken) });
  type VideoMeta = {
    title?: string | null;
    thumbnails?: { medium?: { url?: string | null } | null; default?: { url?: string | null } | null } | null;
    publishedAt?: string | null;
    likeCount: number;
    commentCount: number;
  };
  const metaById = new Map<string, VideoMeta>();

  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const videosRes = await youtube.videos.list({
      part: ["snippet", "statistics"],
      id: chunk,
    });
    for (const item of videosRes.data.items ?? []) {
      if (!item.id) continue;
      metaById.set(item.id, {
        title: item.snippet?.title,
        thumbnails: item.snippet?.thumbnails,
        publishedAt: item.snippet?.publishedAt,
        likeCount: Number(item.statistics?.likeCount ?? 0),
        commentCount: Number(item.statistics?.commentCount ?? 0),
      });
    }
  }

  return rows.map((row) => {
    const videoId = String(row[0]);
    const meta = metaById.get(videoId);

    return {
      videoId,
      title: meta?.title ?? "(削除済みまたは非公開の動画)",
      thumbnailUrl: meta?.thumbnails?.medium?.url ?? meta?.thumbnails?.default?.url ?? "",
      publishedAt: meta?.publishedAt ?? "",
      views: Number(row[1] ?? 0),
      estimatedMinutesWatched: Number(row[2] ?? 0),
      averageViewDuration: Number(row[3] ?? 0),
      averageViewPercentage: Number(row[4] ?? 0),
      likes: meta?.likeCount ?? 0,
      comments: meta?.commentCount ?? 0,
      subscribersGained: Number(row[5] ?? 0),
    };
  });
}

export interface TrafficSourceBreakdown {
  source: string;
  sourceLabel: string;
  views: number;
  estimatedMinutesWatched: number;
}

const TRAFFIC_SOURCE_LABELS: Record<string, string> = {
  ADVERTISING: "広告",
  ANNOTATION: "アノテーション",
  CAMPAIGN_CARD: "キャンペーンカード",
  END_SCREEN: "終了画面",
  EXT_URL: "外部サイト・アプリ",
  HASHTAGS: "ハッシュタグページ",
  LIVE_REDIRECT: "ライブ配信のリダイレクト",
  NOTIFICATION: "通知",
  NO_LINK_EMBEDDED: "埋め込みプレーヤー",
  NO_LINK_OTHER: "その他(直接アクセス等)",
  PLAYLIST: "再生リスト",
  PROMOTED: "プロモーション",
  RELATED_VIDEO: "関連動画",
  SUBSCRIBER: "登録チャンネルページ・フィード",
  SOUND_PAGE: "サウンドページ",
  SHORTS: "Shorts フィード",
  YT_CHANNEL: "チャンネルページ",
  YT_OTHER_PAGE: "YouTubeのその他のページ",
  YT_PLAYLIST_PAGE: "再生リストページ",
  YT_SEARCH: "YouTube検索",
};

export async function getTrafficSources(
  accessToken: string,
  channelId: string,
  startDate: string,
  endDate: string
): Promise<TrafficSourceBreakdown[]> {
  const youtubeAnalytics = google.youtubeAnalytics({
    version: "v2",
    auth: getAuthClient(accessToken),
  });

  const res = await youtubeAnalytics.reports.query({
    ids: `channel==${channelId}`,
    startDate,
    endDate,
    metrics: "views,estimatedMinutesWatched",
    dimensions: "insightTrafficSourceType",
    sort: "-views",
    maxResults: 15,
  });

  const rows = res.data.rows ?? [];
  return rows.map((row) => {
    const source = String(row[0]);
    return {
      source,
      sourceLabel: TRAFFIC_SOURCE_LABELS[source] ?? source,
      views: Number(row[1] ?? 0),
      estimatedMinutesWatched: Number(row[2] ?? 0),
    };
  });
}

export interface CountryBreakdown {
  countryCode: string;
  countryName: string;
  views: number;
  estimatedMinutesWatched: number;
}

const regionNames =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["ja"], { type: "region" })
    : null;

export async function getCountryBreakdown(
  accessToken: string,
  channelId: string,
  startDate: string,
  endDate: string
): Promise<CountryBreakdown[]> {
  const youtubeAnalytics = google.youtubeAnalytics({
    version: "v2",
    auth: getAuthClient(accessToken),
  });

  const res = await youtubeAnalytics.reports.query({
    ids: `channel==${channelId}`,
    startDate,
    endDate,
    metrics: "views,estimatedMinutesWatched",
    dimensions: "country",
    sort: "-views",
    maxResults: 10,
  });

  const rows = res.data.rows ?? [];
  return rows.map((row) => {
    const countryCode = String(row[0]);
    let countryName = countryCode;
    try {
      countryName = regionNames?.of(countryCode) ?? countryCode;
    } catch {
      countryName = countryCode;
    }
    return {
      countryCode,
      countryName,
      views: Number(row[1] ?? 0),
      estimatedMinutesWatched: Number(row[2] ?? 0),
    };
  });
}
