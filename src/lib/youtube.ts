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

export async function getTopVideos(
  accessToken: string,
  channelId: string,
  startDate: string,
  endDate: string,
  maxResults = 25
): Promise<VideoPerformance[]> {
  const youtubeAnalytics = google.youtubeAnalytics({
    version: "v2",
    auth: getAuthClient(accessToken),
  });

  const analyticsRes = await youtubeAnalytics.reports.query({
    ids: `channel==${channelId}`,
    startDate,
    endDate,
    metrics:
      "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,subscribersGained",
    dimensions: "video",
    sort: "-views",
    maxResults,
  });

  const rows = analyticsRes.data.rows ?? [];
  if (rows.length === 0) return [];

  const videoIds = rows.map((row) => String(row[0]));

  const youtube = google.youtube({ version: "v3", auth: getAuthClient(accessToken) });
  const videosRes = await youtube.videos.list({
    part: ["snippet"],
    id: videoIds,
  });

  const snippetById = new Map(
    (videosRes.data.items ?? []).map((item) => [item.id, item.snippet])
  );

  return rows.map((row) => {
    const videoId = String(row[0]);
    const snippet = snippetById.get(videoId);
    return {
      videoId,
      title: snippet?.title ?? videoId,
      thumbnailUrl: snippet?.thumbnails?.medium?.url ?? snippet?.thumbnails?.default?.url ?? "",
      publishedAt: snippet?.publishedAt ?? "",
      views: Number(row[1] ?? 0),
      estimatedMinutesWatched: Number(row[2] ?? 0),
      averageViewDuration: Number(row[3] ?? 0),
      averageViewPercentage: Number(row[4] ?? 0),
      likes: Number(row[5] ?? 0),
      comments: Number(row[6] ?? 0),
      subscribersGained: Number(row[7] ?? 0),
    };
  });
}
