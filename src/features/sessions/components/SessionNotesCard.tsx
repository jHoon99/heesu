"use client";

import { Card } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import { useSessionNotes } from "../state/useSessions";
import { NoteInput } from "./NoteInput";

/** 수업 수정 화면 아래: 반 학생마다 한 줄 메모(퇴원생은 명단에서 빠져요). */
export function SessionNotesCard({
  sessionId,
  classId,
}: {
  sessionId: string;
  classId: string;
}) {
  const query = useSessionNotes(sessionId, classId);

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
    body = <p className="text-body-sm text-text-muted">학생 없음</p>;
  } else {
    body = (
      <table className="w-full text-table">
        <tbody>
          {query.data.map((r) => (
            <tr key={r.studentId}>
              <th
                scope="row"
                className="w-28 py-1 pr-3 text-left font-normal text-text"
              >
                {r.name}
              </th>
              <td className="py-1">
                <NoteInput
                  key={`${r.studentId}:${r.note ?? ""}`}
                  sessionId={sessionId}
                  studentId={r.studentId}
                  initial={r.note}
                  label={`${r.name} 메모`}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <Card tone="raised" className="max-w-[960px]" title="학생 메모">
      {body}
    </Card>
  );
}
