"use client";

import { useRef, useState } from "react";
import { StatusChip, type Attendance } from "@/design-system";
import { Floating } from "./Floating";

/** 고르는 목록. 보강(makeup)은 예전 기록에만 남아 있고 새로 고르지는 않아요. */
const CHOICES: Attendance[] = ["present", "late", "absent"];

/** 출결 칸: 누르면 출석·지각·결석이 펼쳐지고, 고른 것을 다시 누르면 지워요. */
export function AttendanceCell({
  name,
  value,
  onChange,
}: {
  name: string;
  value: Attendance;
  onChange: (next: Attendance) => void;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <span ref={anchor} className="inline-flex">
        <StatusChip
          size="sm"
          status={value}
          ariaLabel={`${name} 출결`}
          onClick={() => setOpen((v) => !v)}
        />
      </span>
      <Floating
        anchor={anchor}
        open={open}
        onClose={() => setOpen(false)}
        label={`${name} 출결 고르기`}
      >
        <div className="flex gap-1">
          {CHOICES.map((c) => (
            <StatusChip
              key={c}
              size="sm"
              status={c}
              ariaLabel={c === value ? "지우기:" : undefined}
              onClick={() => {
                setOpen(false);
                onChange(c === value ? "none" : c);
              }}
            />
          ))}
        </div>
      </Floating>
    </>
  );
}
