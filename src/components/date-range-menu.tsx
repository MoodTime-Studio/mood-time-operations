"use client";

import { useState } from "react";
import {
  allTimeRange,
  formatDate,
  monthRange,
  presetRange,
  yearRange,
  type DateRange,
} from "@/lib/dateRange";

const PRESETS = [
  { label: "過去7日間", days: 7 },
  { label: "過去28日間", days: 28 },
  { label: "過去90日間", days: 90 },
  { label: "過去365日間", days: 365 },
];

const YEAR_COUNT = 5;
const MONTH_COUNT = 12;

interface DateRangeMenuProps {
  label: string;
  onSelect: (range: DateRange, label: string) => void;
}

export function DateRangeMenu({ label, onSelect }: DateRangeMenuProps) {
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const years = Array.from({ length: YEAR_COUNT }, (_, i) => currentYear - i);
  const months = Array.from({ length: MONTH_COUNT }, (_, i) => {
    const date = new Date(Date.UTC(currentYear, now.getUTCMonth() - i, 1));
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
  });

  function choose(range: DateRange, chosenLabel: string) {
    onSelect(range, chosenLabel);
    setOpen(false);
    setCustomOpen(false);
  }

  function applyCustom() {
    if (!customStart || !customEnd) return;
    const range =
      customStart <= customEnd
        ? { startDate: customStart, endDate: customEnd }
        : { startDate: customEnd, endDate: customStart };
    choose(range, `${range.startDate} 〜 ${range.endDate}`);
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full border border-neutral-700 bg-neutral-900 px-4 py-1.5 text-sm font-medium text-neutral-200 hover:border-neutral-500"
      >
        {label}
        <span aria-hidden className="text-neutral-500">
          ▾
        </span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-2 max-h-[70vh] w-56 overflow-y-auto rounded-lg border border-neutral-700 bg-neutral-900 py-2 text-sm shadow-xl">
            {PRESETS.map((p) => (
              <MenuItem
                key={p.days}
                onClick={() => choose(presetRange(p.days), p.label)}
              >
                {p.label}
              </MenuItem>
            ))}
            <MenuItem onClick={() => choose(allTimeRange(), "全期間")}>全期間</MenuItem>

            <Divider />
            {years.map((y) => (
              <MenuItem key={y} onClick={() => choose(yearRange(y), `${y}年`)}>
                {y}年
              </MenuItem>
            ))}

            <Divider />
            {months.map(({ year, month }) => (
              <MenuItem
                key={`${year}-${month}`}
                onClick={() => choose(monthRange(year, month), `${year}年${month}月`)}
              >
                {year}年{month}月
              </MenuItem>
            ))}

            <Divider />
            <MenuItem onClick={() => setCustomOpen((o) => !o)}>カスタム</MenuItem>
            {customOpen && (
              <div className="space-y-2 px-4 py-2">
                <label className="block text-xs text-neutral-400">
                  開始日
                  <input
                    type="date"
                    value={customStart}
                    max={formatDate(now)}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="mt-1 w-full rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-neutral-100"
                  />
                </label>
                <label className="block text-xs text-neutral-400">
                  終了日
                  <input
                    type="date"
                    value={customEnd}
                    max={formatDate(now)}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="mt-1 w-full rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-neutral-100"
                  />
                </label>
                <button
                  onClick={applyCustom}
                  disabled={!customStart || !customEnd}
                  className="w-full rounded bg-indigo-500 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                >
                  適用
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function MenuItem({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="block w-full px-4 py-2 text-left text-neutral-200 hover:bg-neutral-800"
    >
      {children}
    </button>
  );
}

function Divider() {
  return <div className="my-2 border-t border-neutral-800" />;
}
