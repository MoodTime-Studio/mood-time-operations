import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getMyChannel, getPlaylistBreakdown, getTopVideos } from "@/lib/youtube";
import { resolveDateRange } from "@/lib/dateRange";

export async function GET(request: NextRequest) {
  const session = await auth();

  if (!session?.accessToken) {
    return NextResponse.json({ error: "認証が必要です" }, { status: 401 });
  }

  const { startDate, endDate } = resolveDateRange(
    request.nextUrl.searchParams.get("start"),
    request.nextUrl.searchParams.get("end")
  );

  try {
    const channel = await getMyChannel(session.accessToken);
    const { videos } = await getTopVideos(session.accessToken, channel.id, startDate, endDate);
    const playlists = await getPlaylistBreakdown(session.accessToken, videos);

    return NextResponse.json({ playlists });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "再生リスト別データの取得に失敗しました" },
      { status: 502 }
    );
  }
}
