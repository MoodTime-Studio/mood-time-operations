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

  // Impressions/CTR live in a separate metric group that Analytics rejects
  // when combined with the metrics above, so they are fetched independently.
  const impressionsByVideoId = new Map<string, { impressions: number; clickThroughRate: number }>();
  try {
    const impressionsRes = await youtubeAnalytics.reports.query({
      ids: `channel==${channelId}`,
      startDate,
      endDate,
      metrics: "impressions,impressionClickThroughRate",
      dimensions: "video",
      maxResults,
    });
    for (const row of impressionsRes.data.rows ?? []) {
      impressionsByVideoId.set(String(row[0]), {
        impressions: Number(row[1] ?? 0),
        clickThroughRate: Number(row[2] ?? 0) * 100,
      });
    }
  } catch (err) {
    const gaxiosError = err as {
      message?: string;
      response?: { data?: unknown };
    };
    console.warn(
      "インプレッション/CTRの取得に失敗しました",
      gaxiosError?.message,
      JSON.stringify(gaxiosError?.response?.data)
    );
  }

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
    const impression = impressionsByVideoId.get(videoId);

    return {
      videoId,
      title: meta?.title ?? "(削除済みまたは非公開の動画)",
      thumbnailUrl: meta?.thumbnails?.medium?.url ?? meta?.thumbnails?.default?.url ?? "",
      publishedAt: meta?.publishedAt ?? "",
      views: Number(row[1] ?? 0),
      estimatedMinutesWatched: Number(row[2] ?? 0),
      averageViewDuration: Number(row[3] ?? 0),
      averageViewPercentage: Number(row[4] ?? 0),
      impressions: impression?.impressions ?? 0,
      clickThroughRate: impression?.clickThroughRate ?? 0,
      likes: meta?.likeCount ?? 0,
      comments: meta?.commentCount ?? 0,
      subscribersGained: Number(row[5] ?? 0),
    };
  });
}
