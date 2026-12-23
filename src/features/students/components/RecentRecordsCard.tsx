"use client";

import { useState } from "react";
import { Card, MonthNav, StatusChip } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import {
  MARK_LABELS,
  useStudentRecords,
  wordLabel,
} from "@/features/attendance";
import { formatShortDate, toLocalDateKey } from "@/features/sessions";

const HEADERS = [
  "날짜",
  "반",
  "출결",
  "단어",
  "문법",
  "독해",
  "내신",
  "과제",
  "태도",
];

export function RecentRecordsCard({ studentId }: { studentId: string }) {
  const [month, setMonth] = useState(() =>
    toLocalDateKey(new Date()).slice(0, 7),
  );
  const records = useStudentRecords(studentId, month);

  return (
    <Card
      tone="raised"
      title="출결·숙제"
      actions={<MonthNav value={month} onChange={setMonth} />}
    >
      {records.isError && records.data === undefined ? (
        <p role="alert" className="text-body-sm text-danger-700">
          {classifyError(records.error).message}
        </p>
      ) : records.isPending ? (
        <p role="status" className="text-body text-text-muted">
          불러오는 중이에요.
        </p>
      ) : records.data.length === 0 ? (
        <p className="text-body text-text-muted">기록 없음</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-table">
            <thead>
              <tr className="h-10 border-b border-border text-text-muted">
                {HEADERS.map((h) => (
                  <th key={h} scope="col" className="pr-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.data.map((r) => (
                <tr
                  key={r.sessionId}
                  className="h-10 border-b border-border last:border-b-0"
                >
                  <td className="pr-2 whitespace-nowrap">
                    {formatShortDate(r.date)}
                  </td>
                  <td className="pr-2">{r.className}</td>
                  <td className="pr-2">
                    <StatusChip status={r.att} size="sm" />
                  </td>
                  <td className="pr-2 whitespace-nowrap">
                    {wordLabel(r.grades) ?? "-"}
                  </td>
                  {(["grammar", "reading", "exam"] as const).map((f) => (
                    <td key={f} className="pr-2">
                      {r.grades[f] ? MARK_LABELS[r.grades[f]] : "-"}
                    </td>
                  ))}
                  <td className="pr-2">{r.grades.homeworkGrade ?? "-"}</td>
                  <td>{r.grades.attitudeGrade ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
