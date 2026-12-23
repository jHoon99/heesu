"use client";

import { Card } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import { formatShortDate } from "@/features/sessions";
import { TEST_KIND_LABELS } from "../model/testRecords";
import { useTestResults } from "../state/useTestRecords";

const HEADERS = ["날짜", "종류", "테스트명", "점수", "메모"];

/** 학생 상세 "테스트" 탭: 읽기만. 입력은 테스트 메뉴에서 반 단위로 해요. */
export function StudentTestsTab({ studentId }: { studentId: string }) {
  const query = useTestResults(studentId);
  return (
    <Card tone="raised" title="테스트">
      {query.isError && query.data === undefined ? (
        <p role="alert" className="text-body-sm text-danger-700">
          {classifyError(query.error).message}
        </p>
      ) : query.data === undefined ? (
        <p role="status" className="text-body text-text-muted">
          불러오는 중이에요.
        </p>
      ) : query.data.length === 0 ? (
        <p className="text-body text-text-muted">기록 없음</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-table">
            <thead>
              <tr className="h-10 border-b border-border text-text-muted">
                {HEADERS.map((h) => (
                  <th key={h} scope="col" className="pr-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {query.data.map((r) => (
                <tr
                  key={r.id}
                  className="h-10 border-b border-border last:border-b-0"
                >
                  <td className="pr-3 whitespace-nowrap">
                    {formatShortDate(r.takenOn)}
                  </td>
                  <td className="pr-3 whitespace-nowrap">
                    {TEST_KIND_LABELS[r.kind]}
                  </td>
                  <td className="pr-3 break-words">{r.title}</td>
                  <td className="hs-num pr-3 tabular-nums">{r.score}</td>
                  <td className="break-words text-text-muted">
                    {r.memo ?? ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
