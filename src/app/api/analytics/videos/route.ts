import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getMyChannel, getTopVideos } from "@/lib/youtube";
import { resolveDateRange } from "@/lib/dateRange";

export async function GET(request: NextRequest) {
  const session = await auth();

  if (!session?.accessToken) {
    return NextResponse.json({ error: "認証が必要です" }, { status: 401 });
  }

  const limit = Number(request.nextUrl.searchParams.get("limit") ?? "200");
  const { startDate, endDate } = resolveDateRange(
    request.nextUrl.searchParams.get("start"),
    request.nextUrl.searchParams.get("end")
  );

  try {
    const channel = await getMyChannel(session.accessToken);
    const { videos, revenueAvailable } = await getTopVideos(
      session.accessToken,
      channel.id,
      startDate,
      endDate,
      limit
    );

    return NextResponse.json({ dateRange: { startDate, endDate }, videos, revenueAvailable });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "動画パフォーマンスの取得に失敗しました" },
      { status: 502 }
    );
  }
}
