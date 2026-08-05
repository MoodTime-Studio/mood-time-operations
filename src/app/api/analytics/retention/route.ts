import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getMyChannel, getVideoRetention } from "@/lib/youtube";
import { resolveDateRange } from "@/lib/dateRange";

export async function GET(request: NextRequest) {
  const session = await auth();

  if (!session?.accessToken) {
    return NextResponse.json({ error: "認証が必要です" }, { status: 401 });
  }

  const videoId = request.nextUrl.searchParams.get("videoId");
  if (!videoId) {
    return NextResponse.json({ error: "videoId が必要です" }, { status: 400 });
  }

  const { startDate, endDate } = resolveDateRange(
    request.nextUrl.searchParams.get("start"),
    request.nextUrl.searchParams.get("end")
  );

  try {
    const channel = await getMyChannel(session.accessToken);
    const points = await getVideoRetention(
      session.accessToken,
      channel.id,
      videoId,
      startDate,
      endDate
    );

    return NextResponse.json({ points });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "視聴維持率の取得に失敗しました" },
      { status: 502 }
    );
  }
}
