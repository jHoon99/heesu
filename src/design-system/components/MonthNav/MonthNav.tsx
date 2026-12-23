"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

/** `yyyy-MM`에서 n달 옮긴 달. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const index = y * 12 + (m - 1) + n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** "2026년 12월" */
export function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${y}년 ${m}월`;
}

export interface MonthNavProps {
  /** `yyyy-MM` */
  value: string;
  onChange: (month: string) => void;
}

const ARROW =
  "inline-flex size-9 cursor-pointer items-center justify-center rounded-md text-text-muted hover:bg-bg-subtle hover:text-text";

/** 달 고르기: 이전 달 · 달 이름 · 다음 달. */
export function MonthNav({ value, onChange }: MonthNavProps) {
  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        aria-label="이전 달"
        className={ARROW}
        onClick={() => onChange(shiftMonth(value, -1))}
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <span
        aria-live="polite"
        className="hs-num min-w-24 text-center text-label text-text"
      >
        {formatMonth(value)}
      </span>
      <button
        type="button"
        aria-label="다음 달"
        className={ARROW}
        onClick={() => onChange(shiftMonth(value, 1))}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
