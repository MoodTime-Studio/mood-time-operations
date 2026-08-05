const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const YOUTUBE_LAUNCH_DATE = "2005-02-14";

export interface DateRange {
  startDate: string;
  endDate: string;
}

export function isValidDate(value: string | null): value is string {
  return !!value && DATE_PATTERN.test(value);
}

export function resolveDateRange(startParam: string | null, endParam: string | null): DateRange {
  if (isValidDate(startParam) && isValidDate(endParam)) {
    return { startDate: startParam, endDate: endParam };
  }

  return presetRange(28);
}

export function presetRange(days: number): DateRange {
  const end = new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));

  return {
    startDate: formatDate(start),
    endDate: formatDate(end),
  };
}

export function allTimeRange(): DateRange {
  return { startDate: YOUTUBE_LAUNCH_DATE, endDate: formatDate(new Date()) };
}

export function yearRange(year: number): DateRange {
  const now = new Date();
  const isCurrentYear = year === now.getUTCFullYear();
  return {
    startDate: `${year}-01-01`,
    endDate: isCurrentYear ? formatDate(now) : `${year}-12-31`,
  };
}

export function monthRange(year: number, month: number): DateRange {
  const now = new Date();
  const start = new Date(Date.UTC(year, month - 1, 1));
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0));
  const isOngoingMonth = lastDayOfMonth.getTime() > now.getTime();

  return {
    startDate: formatDate(start),
    endDate: isOngoingMonth ? formatDate(now) : formatDate(lastDayOfMonth),
  };
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function previousPeriodRange(range: DateRange): DateRange {
  const start = new Date(`${range.startDate}T00:00:00Z`);
  const end = new Date(`${range.endDate}T00:00:00Z`);
  const lengthMs = end.getTime() - start.getTime();
  const prevEnd = new Date(start.getTime() - 24 * 60 * 60 * 1000);
  const prevStart = new Date(prevEnd.getTime() - lengthMs);

  return { startDate: formatDate(prevStart), endDate: formatDate(prevEnd) };
}
