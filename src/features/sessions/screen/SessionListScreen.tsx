"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { Button, MonthNav, buttonVariants } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import { useClasses } from "@/features/classes";
import {
  dayLabelOf,
  formatShortDate,
  parseMonth,
  PART_LABELS,
  PARTS,
  toLocalDateKey,
  type Session,
  type Trio,
} from "../model/sessions";
import { useMonthSessions } from "../state/useSessions";

const HEADERS = ["날짜", "교재", "수업 내용", "숙제"];
const monthPath = (month: string) =>
  `/admin/sessions?month=${encodeURIComponent(month)}`;

/** 채운 칸만 "VOCA day 1-3"처럼 한 줄씩. */
function TrioCell({ value }: { value: Trio }) {
  const lines = PARTS.filter((p) => (value[p] ?? "").trim() !== "");
  return (
    <td className="px-3 py-2 align-top">
      {lines.length === 0 ? (
        <span className="text-text-subtle">-</span>
      ) : (
        lines.map((p) => (
          <p key={p} className="truncate">
            <span className="mr-2 text-caption text-text-muted">
              {PART_LABELS[p]}
            </span>
            {value[p]}
          </p>
        ))
      )}
    </td>
  );
}

const Alert = ({ error }: { error: unknown }) => (
  <p
    role="alert"
    className="rounded-md bg-danger-50 px-3 py-2 text-body-sm text-danger-700"
  >
    {classifyError(error).message}
  </p>
);

export function SessionListScreen() {
  const router = useRouter();
  const month = parseMonth(
    useSearchParams().get("month"),
    toLocalDateKey(new Date()),
  );
  const classes = useClasses();
  const sessions = useMonthSessions(month);

  const open = (id: string) =>
    router.push(`/admin/sessions/edit?id=${encodeURIComponent(id)}`);

  let body;
  if (classes.isError && classes.data === undefined) {
    body = <Alert error={classes.error} />;
  } else if (sessions.isError && sessions.data === undefined) {
    body = <Alert error={sessions.error} />;
  } else if (classes.isPending || sessions.isPending) {
    body = (
      <p role="status" className="text-body text-text-muted">
        불러오는 중이에요.
      </p>
    );
  } else if (classes.data.length === 0) {
    body = (
      <Link
        href="/admin/classes/new"
        className={`${buttonVariants({ variant: "secondary", size: "md" })} self-start`}
      >
        반 추가
      </Link>
    );
  } else if (sessions.data.length === 0) {
    body = <p className="text-body text-text-muted">기록 없음</p>;
  } else {
    const byClass = new Map<string, Session[]>();
    for (const s of sessions.data) {
      byClass.set(s.classId, [...(byClass.get(s.classId) ?? []), s]);
    }
    body = classes.data
      .filter((c) => byClass.has(c.id))
      .map((c) => (
        <section key={c.id} className="flex flex-col gap-2">
          <h2 className="text-h3 text-text">{c.name}</h2>
          <div className="overflow-x-auto rounded-lg border border-border bg-bg-surface-raised">
            <table className="w-full min-w-[720px] table-fixed text-left text-table">
              <thead>
                <tr className="h-10 border-b border-border text-text-muted">
                  {HEADERS.map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={`px-3 font-medium ${i === 0 ? "w-24" : ""}`}
                    >
                      {h}
                    </th>
                  ))}
                  <th scope="col" className="w-8">
                    <span className="sr-only">열기</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(byClass.get(c.id) ?? []).map((s) => (
                  <tr
                    key={s.id}
                    tabIndex={0}
                    onClick={() => open(s.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") open(s.id);
                    }}
                    className="cursor-pointer border-b border-border text-text last:border-b-0 hover:bg-bg-subtle focus-visible:bg-bg-subtle"
                  >
                    <td className="px-3 py-2 align-top whitespace-nowrap">
                      {formatShortDate(s.date)} ({dayLabelOf(s.date)})
                    </td>
                    <TrioCell value={s.book} />
                    <TrioCell value={s.content} />
                    <TrioCell value={s.homework} />
                    <td className="w-8 pt-2 pr-2 align-top text-text-subtle">
                      <ChevronRight aria-hidden className="size-4" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-h2 text-text">수업일지</h1>
        <div className="flex items-center gap-3">
          <MonthNav
            value={month}
            onChange={(m) => router.replace(monthPath(m))}
          />
          <Button
            size="md"
            icon={Plus}
            onClick={() => router.push("/admin/sessions/new")}
          >
            수업 추가
          </Button>
        </div>
      </div>
      {body}
    </div>
  );
}
