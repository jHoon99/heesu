"use client";

import Link from "next/link";
import { Card } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import { pickTodayHomework } from "../model/homework";
import { useMyHomework, useSubmitHomework } from "../state/useHomework";
import { HomeworkItemRow } from "./HomeworkItemRow";

export function TodayHomeworkCard({ studentId }: { studentId: string }) {
  const homework = useMyHomework(studentId);
  const { submit, submittingIds } = useSubmitHomework(studentId);
  const items = pickTodayHomework(homework.data ?? []);
  return (
    <Card title="숙제">
      {homework.isError && homework.data === undefined ? (
        <p role="alert" className="text-body text-danger-700">
          {classifyError(homework.error).message}
        </p>
      ) : homework.data === undefined ? (
        <p className="text-body text-text-muted">불러오는 중이에요.</p>
      ) : items.length === 0 ? (
        <p className="text-body text-text-muted">숙제 없음</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((item) => (
            <li key={item.sessionId} className="min-w-0">
              <HomeworkItemRow
                item={item}
                onSubmit={submit}
                submitting={submittingIds.has(item.sessionId)}
              />
            </li>
          ))}
        </ul>
      )}
      <Link
        href="/s/homework"
        className="mt-4 inline-block text-label text-text-brand"
      >
        전체 보기
      </Link>
    </Card>
  );
}
