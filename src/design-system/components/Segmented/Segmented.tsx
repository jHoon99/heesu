"use client";

import type { ReactNode } from "react";
import { cn } from "../../cn";

type Tone = "brand" | "success" | "warning" | "danger";

const SELECTED: Record<Tone, string> = {
  brand: "border-primary bg-primary text-text-on-brand",
  success: "border-success-700 bg-success-50 text-success-700",
  warning: "border-warning-700 bg-warning-50 text-warning-700",
  danger: "border-danger-700 bg-danger-50 text-danger-700",
};

export interface SegmentedProps<T extends string> {
  options: { value: T; label: ReactNode; tone?: Tone }[];
  value: T | null;
  /** 고른 칸을 다시 누르면 null(해제). */
  onChange: (value: T | null) => void;
  /** 묶음 이름(예: "김하늘 문법"). 버튼 이름은 "김하늘 문법 O"처럼 읽혀요. */
  ariaLabel: string;
  disabled?: boolean;
}

/** 표 칸 안에서 하나를 고르는 작은 버튼 묶음(O/△/X, A/B/C/F). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled,
}: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={ariaLabel} className="inline-flex gap-0.5">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => onChange(selected ? null : o.value)}
            className={cn(
              "h-7 min-w-7 cursor-pointer rounded-sm border px-1.5 text-caption whitespace-nowrap transition-colors duration-(--dur-instant) ease-out disabled:cursor-not-allowed",
              selected
                ? cn(SELECTED[o.tone ?? "brand"], "font-semibold")
                : "border-border bg-transparent text-text-subtle hover:border-border-strong hover:text-text",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
