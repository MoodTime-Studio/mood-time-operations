const YOUTUBE_LAUNCH_DATE = "2005-02-14";

export function getDateRange(range: string) {
  const end = new Date();
  const endDate = formatDate(end);

  if (range === "all") {
    return { startDate: YOUTUBE_LAUNCH_DATE, endDate };
  }

  const days = Number(range);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));

  return {
    startDate: formatDate(start),
    endDate,
  };
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
