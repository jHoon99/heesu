"use client";

import { useState } from "react";
import { Card, MonthNav } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import {
  dayLabelOf,
  formatShortDate,
  PART_LABELS,
  PARTS,
  toLocalDateKey,
} from "../model/sessions";
import { useStudentLessons } from "../state/useSessions";
import { NoteInput } from "./NoteInput";

/** 학생 허브 "수업 일지" 탭: 고른 달의 수업마다 수업 내용·숙제와 이 학생 메모. */
export function StudentLessonsTab({ studentId }: { studentId: string }) {
  const [month, setMonth] = useState(() =>
    toLocalDateKey(new Date()).slice(0, 7),
  );
  const query = useStudentLessons(studentId, month);

  let body;
  if (query.isError && query.data === undefined) {
    body = (
      <p role="alert" className="text-body-sm text-danger-700">
        {classifyError(query.error).message}
      </p>
    );
  } else if (query.isPending || !query.isFetchedAfterMount) {
    body = (
      <p role="status" className="text-body-sm text-text-muted">
        불러오는 중이에요.
      </p>
    );
  } else if (query.data.length === 0) {
    body = <p className="text-body-sm text-text-muted">기록 없음</p>;
  } else {
    body = (
      <div className="flex flex-col">
        {query.data.map(({ session: s, className, note }) => (
          <div
            key={s.id}
            className="flex min-w-0 flex-col gap-2 border-b border-border py-3 last:border-b-0"
          >
            <p className="text-label text-text">
              {formatShortDate(s.date)} ({dayLabelOf(s.date)}) · {className}
            </p>
            <table className="w-full table-fixed text-table">
              <thead>
                <tr className="text-left text-caption text-text-muted">
                  <th scope="col" className="w-20 font-medium" />
                  <th scope="col" className="font-medium">
                    수업 내용
                  </th>
                  <th scope="col" className="font-medium">
                    숙제
                  </th>
                </tr>
              </thead>
              <tbody>
                {PARTS.map((p) => (
                  <tr key={p} className="align-top">
                    <th
                      scope="row"
                      className="py-0.5 text-left text-caption font-medium text-text-muted"
                    >
                      {PART_LABELS[p]}
                    </th>
                    <td className="py-0.5 pr-2 break-words whitespace-pre-line text-text">
                      {s.content[p] ?? "-"}
                    </td>
                    <td className="py-0.5 break-words whitespace-pre-line text-text">
                      {s.homework[p] ?? "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <NoteInput
              key={`${s.id}:${note ?? ""}`}
              sessionId={s.id}
              studentId={studentId}
              initial={note}
              label={`${formatShortDate(s.date)} 메모`}
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <Card
      tone="raised"
      title="수업 일지"
      actions={<MonthNav value={month} onChange={setMonth} />}
    >
      {body}
    </Card>
  );
}
