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
  impressions: number;
  clickThroughRate: number;
  likes: number;
  comments: number;
  subscribersGained: number;
}

const VIDEO_METRICS_WITH_IMPRESSIONS = [
  "views",
  "estimatedMinutesWatched",
  "averageViewDuration",
  "averageViewPercentage",
  "impressions",
  "impressionClickThroughRate",
  "likes",
  "comments",
  "subscribersGained",
];

const VIDEO_METRICS_BASIC = [
  "views",
  "estimatedMinutesWatched",
  "averageViewDuration",
  "averageViewPercentage",
  "likes",
  "comments",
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

  let hasImpressions = true;
  const analyticsRes = await youtubeAnalytics.reports
    .query({
      ids: `channel==${channelId}`,
      startDate,
      endDate,
      metrics: VIDEO_METRICS_WITH_IMPRESSIONS.join(","),
      dimensions: "video",
      sort: "-views",
      maxResults,
    })
    .catch(async (err) => {
      hasImpressions = false;
      console.warn("インプレッション指標の取得に失敗したため、基本指標のみで再試行します", err?.message);
      return youtubeAnalytics.reports.query({
        ids: `channel==${channelId}`,
        startDate,
        endDate,
        metrics: VIDEO_METRICS_BASIC.join(","),
        dimensions: "video",
        sort: "-views",
        maxResults,
      });
    });

  const rows = analyticsRes.data.rows ?? [];
  if (rows.length === 0) return [];

  const videoIds = rows.map((row) => String(row[0]));

  const youtube = google.youtube({ version: "v3", auth: getAuthClient(accessToken) });
  const snippetById = new Map<string, { title?: string | null; thumbnails?: { medium?: { url?: string | null } | null; default?: { url?: string | null } | null } | null; publishedAt?: string | null } | undefined>();

  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const videosRes = await youtube.videos.list({
      part: ["snippet"],
      id: chunk,
    });
    for (const item of videosRes.data.items ?? []) {
      if (item.id) snippetById.set(item.id, item.snippet);
    }
  }

  return rows.map((row) => {
    const videoId = String(row[0]);
    const snippet = snippetById.get(videoId);
    const base = {
      videoId,
      title: snippet?.title ?? videoId,
      thumbnailUrl: snippet?.thumbnails?.medium?.url ?? snippet?.thumbnails?.default?.url ?? "",
      publishedAt: snippet?.publishedAt ?? "",
      views: Number(row[1] ?? 0),
      estimatedMinutesWatched: Number(row[2] ?? 0),
      averageViewDuration: Number(row[3] ?? 0),
      averageViewPercentage: Number(row[4] ?? 0),
    };

    if (hasImpressions) {
      return {
        ...base,
        impressions: Number(row[5] ?? 0),
        clickThroughRate: Number(row[6] ?? 0) * 100,
        likes: Number(row[7] ?? 0),
        comments: Number(row[8] ?? 0),
        subscribersGained: Number(row[9] ?? 0),
      };
    }

    return {
      ...base,
      impressions: 0,
      clickThroughRate: 0,
      likes: Number(row[5] ?? 0),
      comments: Number(row[6] ?? 0),
      subscribersGained: Number(row[7] ?? 0),
    };
  });
}
