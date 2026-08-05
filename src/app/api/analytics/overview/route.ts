import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getDailyMetrics, getMyChannel } from "@/lib/youtube";
import { getDateRange } from "@/lib/dateRange";

export async function GET(request: NextRequest) {
  const session = await auth();

  if (!session?.accessToken) {
    return NextResponse.json({ error: "認証が必要です" }, { status: 401 });
  }

  const days = Number(request.nextUrl.searchParams.get("days") ?? "28");
  const { startDate, endDate } = getDateRange(days);

  try {
    const channel = await getMyChannel(session.accessToken);

    let revenueAvailable = true;
    const daily = await getDailyMetrics(
      session.accessToken,
      channel.id,
      startDate,
      endDate,
      true
    ).catch(async (err) => {
      revenueAvailable = false;
      console.warn("収益データの取得に失敗したため、収益なしで再試行します", err?.message);
      return getDailyMetrics(session.accessToken!, channel.id, startDate, endDate, false);
    });

    return NextResponse.json({
      channel,
      dateRange: { startDate, endDate },
      revenueAvailable,
      daily,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "YouTube データの取得に失敗しました" },
      { status: 502 }
    );
  }
}
