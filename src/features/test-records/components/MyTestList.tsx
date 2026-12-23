"use client";

import { Button, Card } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import { formatShortDate } from "@/features/sessions";
import { TEST_KIND_LABELS } from "../model/testRecords";
import { useTestResults } from "../state/useTestRecords";

/** 학생 "기록": 내 테스트(날짜·종류·테스트명·점수, 최근 순). RLS가 내 것만 줘요. */
export function MyTestList({ studentId }: { studentId: string }) {
  const query = useTestResults(studentId);

  if (query.isError && query.data === undefined) {
    return (
      <Card>
        <div className="flex flex-col gap-3">
          <p role="alert" className="text-body text-danger-700">
            {classifyError(query.error).message}
          </p>
          <Button
            variant="secondary"
            block
            onClick={() => void query.refetch()}
          >
            다시 시도
          </Button>
        </div>
      </Card>
    );
  }
  if (query.data === undefined) {
    return <p className="text-body text-text-muted">불러오는 중이에요.</p>;
  }
  if (query.data.length === 0) {
    return (
      <Card>
        <p className="text-body text-text-muted">기록 없음</p>
      </Card>
    );
  }
  return (
    <Card>
      <table className="w-full text-left text-body">
        <thead>
          <tr className="border-b border-border text-caption text-text-muted">
            <th scope="col" className="pb-2 font-medium">
              날짜
            </th>
            <th scope="col" className="pb-2 font-medium">
              종류
            </th>
            <th scope="col" className="pb-2 font-medium">
              테스트명
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              점수
            </th>
          </tr>
        </thead>
        <tbody>
          {query.data.map((r) => (
            <tr key={r.id} className="border-b border-border last:border-b-0">
              <td className="hs-num py-3 pr-2 whitespace-nowrap text-text-muted tabular-nums">
                {formatShortDate(r.takenOn)}
              </td>
              <td className="py-3 pr-2 whitespace-nowrap">
                {TEST_KIND_LABELS[r.kind]}
              </td>
              <td className="py-3 pr-2 break-words">{r.title}</td>
              <td className="hs-num py-3 text-right tabular-nums">{r.score}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
