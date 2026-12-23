"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, Tabs, buttonVariants } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import { useClasses } from "@/features/classes";
import { dayLabelOf, formatShortDate } from "@/features/sessions";
import {
  batchPath,
  groupBatches,
  TEST_KIND_LABELS,
} from "../model/testRecords";
import { useClassTests } from "../state/useTestRecords";

const HEADERS = ["날짜", "종류", "테스트명", "응시", "평균"];
const listPath = (classId: string) =>
  `/admin/tests?class=${encodeURIComponent(classId)}`;

const Alert = ({ error }: { error: unknown }) => (
  <p
    role="alert"
    className="rounded-md bg-danger-50 px-3 py-2 text-body-sm text-danger-700"
  >
    {classifyError(error).message}
  </p>
);

export function TestListScreen() {
  const router = useRouter();
  const wanted = useSearchParams().get("class");
  const classes = useClasses();
  const list = classes.data ?? [];
  const classId = list.find((c) => c.id === wanted)?.id ?? list[0]?.id ?? null;
  const tests = useClassTests(classId);

  useEffect(() => {
    if (classId !== null && wanted !== classId)
      router.replace(listPath(classId));
  }, [classId, wanted, router]);

  let body;
  if (classes.isError && classes.data === undefined) {
    body = <Alert error={classes.error} />;
  } else if (classes.isPending) {
    body = (
      <p role="status" className="text-body text-text-muted">
        불러오는 중이에요.
      </p>
    );
  } else if (classId === null) {
    body = (
      <Link
        href="/admin/classes/new"
        className={`${buttonVariants({ variant: "secondary", size: "md" })} self-start`}
      >
        반 추가
      </Link>
    );
  } else {
    const batches = tests.data ? groupBatches(tests.data) : [];
    body = (
      <>
        <Tabs
          ariaLabel="반"
          items={list.map((c) => ({ value: c.id, label: c.name }))}
          value={classId}
          onChange={(id) => router.replace(listPath(id))}
        />
        {tests.isError && tests.data === undefined ? (
          <Alert error={tests.error} />
        ) : tests.data === undefined ? (
          <p role="status" className="text-body text-text-muted">
            불러오는 중이에요.
          </p>
        ) : batches.length === 0 ? (
          <p className="text-body text-text-muted">기록 없음</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-bg-surface-raised">
            <table className="w-full min-w-[560px] text-left text-table">
              <thead>
                <tr className="h-10 border-b border-border text-text-muted">
                  {HEADERS.map((h) => (
                    <th key={h} scope="col" className="px-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => {
                  const open = () => router.push(batchPath(classId, b));
                  return (
                    <tr
                      key={`${b.takenOn}|${b.kind}|${b.title}`}
                      tabIndex={0}
                      onClick={open}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") open();
                      }}
                      className="h-10 cursor-pointer border-b border-border text-text last:border-b-0 hover:bg-bg-subtle focus-visible:bg-bg-subtle"
                    >
                      <td className="px-3 whitespace-nowrap">
                        {formatShortDate(b.takenOn)} ({dayLabelOf(b.takenOn)})
                      </td>
                      <td className="px-3 whitespace-nowrap">
                        {TEST_KIND_LABELS[b.kind]}
                      </td>
                      <td className="px-3 break-words">{b.title}</td>
                      <td className="hs-num px-3 tabular-nums">{b.count}명</td>
                      <td className="hs-num px-3 tabular-nums">
                        {b.average ?? "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex max-w-[960px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-h2 text-text">테스트</h1>
        {classId !== null ? (
          <Button size="md" onClick={() => router.push(batchPath(classId))}>
            <Plus size={18} aria-hidden="true" />
            테스트 추가
          </Button>
        ) : null}
      </div>
      {body}
    </div>
  );
}
