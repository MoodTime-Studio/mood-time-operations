export function getDateRange(days: number) {
  const end = new Date();
  end.setUTCDate(end.getUTCDate() - 1); // Analytics data typically lags by ~1-2 days
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));

  return {
    startDate: formatDate(start),
    endDate: formatDate(end),
  };
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
