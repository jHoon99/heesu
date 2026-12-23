"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { FileText, Plus } from "lucide-react";
import { classifyError } from "@/core/supabase/error";
import { saveErrorMessage } from "@/core/supabase/saveNotApplied";
import {
  Button,
  Input,
  Segmented,
  Select,
  Tabs,
  buttonVariants,
  useToast,
} from "@/design-system";
import { useClasses } from "@/features/classes";
import { formatSubmittedAt } from "@/features/homework";
import { buildNotice, defaultGreeting, joinNotices } from "@/features/guardian";
import {
  dayLabelOf,
  formatShortDate,
  isoDayOf,
  noteTextSchema,
  toLocalDateKey,
  useClassSessions,
  useStartSession,
} from "@/features/sessions";
import {
  legalWriteSchema,
  useSaveSiteContent,
  useSiteContent,
  type Legal,
} from "@/features/site-content";
import { AttendanceCell } from "../components/AttendanceCell";
import { GradeCell } from "../components/GradeCell";
import { NoticeModal, useCopy } from "../components/NoticeModal";
import {
  MARK_OPTIONS,
  nextAttempt,
  normalizeGrades,
  WORD_OPTIONS,
  type Grades,
  type Grid,
  type GridRow,
  type RowPatch,
} from "../model/grid";
import {
  useDeletePhrase,
  useGrid,
  usePhrases,
  useSaveRow,
} from "../state/useGrid";

const path = (classId: string, sessionId?: string) =>
  `/admin/attendance?class=${encodeURIComponent(classId)}${
    sessionId ? `&session=${encodeURIComponent(sessionId)}` : ""
  }`;

const HEADERS = [
  "이름",
  "출결",
  "단어",
  "문법",
  "독해",
  "내신",
  "과제 수행",
  "수업 태도",
  "메모",
  "안내문",
];

const Alert = ({ error }: { error: unknown }) => (
  <p
    role="alert"
    className="rounded-md bg-danger-50 px-3 py-2 text-body-sm text-danger-700"
  >
    {classifyError(error).message}
  </p>
);

const Loading = () => (
  <p role="status" className="text-body text-text-muted">
    불러오는 중이에요.
  </p>
);

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="text-body text-text-muted">{children}</p>
);

type Greeting = { academyName: string; greeting: string | null };

function noticeOf(grid: Grid, row: GridRow, g: Greeting): string {
  return buildNotice({
    academyName: g.academyName,
    greeting: g.greeting,
    date: grid.session.date,
    studentName: row.name,
    word: row.grades.word,
    wordAttempt: row.grades.wordAttempt,
    homeworkGrade: row.grades.homeworkGrade,
    homeworkText: row.grades.homeworkText,
    attitudeGrade: row.grades.attitudeGrade,
    attitudeText: row.grades.attitudeText,
    homework: grid.session.homework,
    parentComment: grid.session.parentComment,
  });
}

/** 안내문 첫 줄. 칸을 벗어나면 저장해요(site_content.legal). 비우면 기본 인사를 써요. */
function GreetingInput({
  legal,
  className,
}: {
  legal: Legal;
  className?: string;
}) {
  const toast = useToast();
  const save = useSaveSiteContent();
  const [draft, setDraft] = useState(legal.noticeGreeting ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className={className}>
      <Input
        size="md"
        aria-label="안내문 첫 줄"
        placeholder={defaultGreeting(legal.academyName ?? "")}
        maxLength={80}
        value={draft}
        error={error ?? undefined}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const parsed = legalWriteSchema.safeParse({
            academyName: legal.academyName ?? "",
            registrationNo: legal.registrationNo ?? "",
            subjects: legal.subjects ?? "",
            tuitionNotice: legal.tuitionNotice ?? "",
            noticeGreeting: draft,
          });
          if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? null);
            return;
          }
          setError(null);
          if (parsed.data.notice_greeting === legal.noticeGreeting) return;
          save.mutate(
            { key: "legal", value: parsed.data },
            {
              onSuccess: () => toast.show({ message: "저장했어요." }),
              onError: (e) =>
                toast.show({ tone: "danger", message: saveErrorMessage(e) }),
            },
          );
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </div>
  );
}

/** 원장만 보는 한 줄 메모. 칸을 벗어나면 저장해요. 저장된 값이 바뀌면 key로 새로 그려요. */
function MemoCell({
  name,
  value,
  onSave,
}: {
  name: string;
  value: string | null;
  onSave: (note: string | null) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <Input
      size="md"
      className="h-7 px-2 text-caption"
      aria-label={`${name} 메모`}
      maxLength={1000}
      value={draft}
      error={error ?? undefined}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const parsed = noteTextSchema.safeParse(draft);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? null);
          return;
        }
        setError(null);
        if (parsed.data !== value) onSave(parsed.data);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

function GridTable({
  grid,
  onNotice,
}: {
  grid: Grid;
  onNotice: (row: GridRow) => void;
}) {
  const save = useSaveRow(grid.session.id);
  const phrases = usePhrases().data ?? [];
  const deletePhrase = useDeletePhrase();
  const unmarked = grid.rows.filter((r) => r.att === "none");

  return (
    <div className="flex flex-col gap-2">
      {unmarked.length > 0 ? (
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() => {
            for (const r of unmarked)
              save.mutate({
                studentId: r.studentId,
                studentName: r.name,
                patch: { att: "present" },
                previous: { att: r.att },
              });
          }}
        >
          전원 출석
        </Button>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-border bg-bg-surface-raised">
        <table className="w-full min-w-[980px] border-collapse text-table">
          <thead>
            <tr className="h-10 border-b border-border text-left text-caption text-text-muted">
              {HEADERS.map((h, i) => (
                <th
                  key={h}
                  scope="col"
                  className={
                    i === 0
                      ? "sticky left-0 z-10 bg-bg-surface-raised px-2 font-medium"
                      : "px-2 font-medium"
                  }
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((row) => {
              const put = (patch: RowPatch, previous: RowPatch) =>
                save.mutate({
                  studentId: row.studentId,
                  studentName: row.name,
                  patch,
                  previous,
                });
              const setGrades = (next: Partial<Grades>) =>
                put(
                  { grades: normalizeGrades({ ...row.grades, ...next }) },
                  { grades: row.grades },
                );
              const g = row.grades;
              return (
                <tr
                  key={row.studentId}
                  className="border-b border-border align-top last:border-b-0"
                >
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-bg-surface-raised px-2 py-2 text-left font-normal whitespace-nowrap"
                  >
                    <div className="text-text">{row.name}</div>
                    <div className="text-caption text-text-muted">
                      {row.grade}
                    </div>
                    {row.submittedAt ? (
                      <div className="hs-num text-caption text-text-brand">
                        제출 {formatSubmittedAt(row.submittedAt)}
                      </div>
                    ) : null}
                  </th>
                  <td className="px-2 py-2">
                    <AttendanceCell
                      name={row.name}
                      value={row.att}
                      onChange={(att) => put({ att }, { att: row.att })}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex flex-col items-start gap-1">
                      <Segmented
                        ariaLabel={`${row.name} 단어`}
                        options={[...WORD_OPTIONS]}
                        value={g.word}
                        onChange={(word) =>
                          setGrades({ word, wordAttempt: null })
                        }
                      />
                      {g.word === "pass" ? (
                        <button
                          type="button"
                          aria-label={`${row.name} 단어 ${g.wordAttempt ?? 1}차, 누르면 다음 차수`}
                          onClick={() =>
                            setGrades({
                              wordAttempt: nextAttempt(g.wordAttempt),
                            })
                          }
                          className="hs-num h-7 cursor-pointer rounded-sm border border-border px-2 text-caption text-text hover:border-border-strong"
                        >
                          {g.wordAttempt ?? 1}차
                        </button>
                      ) : null}
                    </div>
                  </td>
                  {(
                    [
                      ["grammar", "문법"],
                      ["reading", "독해"],
                      ["exam", "내신"],
                    ] as const
                  ).map(([field, label]) => (
                    <td key={field} className="px-2 py-2">
                      <Segmented
                        ariaLabel={`${row.name} ${label}`}
                        options={[...MARK_OPTIONS]}
                        value={g[field]}
                        onChange={(v) => setGrades({ [field]: v })}
                      />
                    </td>
                  ))}
                  <td className="w-44 px-2 py-2">
                    <GradeCell
                      key={`${g.homeworkGrade}:${g.homeworkText ?? ""}`}
                      label={`${row.name} 과제 수행`}
                      kind="homework"
                      grade={g.homeworkGrade}
                      text={g.homeworkText}
                      phrases={phrases}
                      onChange={(homeworkGrade, homeworkText) =>
                        setGrades({ homeworkGrade, homeworkText })
                      }
                      onDeletePhrase={(id) => deletePhrase.mutate(id)}
                    />
                  </td>
                  <td className="w-44 px-2 py-2">
                    <GradeCell
                      key={`${g.attitudeGrade}:${g.attitudeText ?? ""}`}
                      label={`${row.name} 수업 태도`}
                      kind="attitude"
                      grade={g.attitudeGrade}
                      text={g.attitudeText}
                      phrases={phrases}
                      onChange={(attitudeGrade, attitudeText) =>
                        setGrades({ attitudeGrade, attitudeText })
                      }
                      onDeletePhrase={(id) => deletePhrase.mutate(id)}
                    />
                  </td>
                  <td className="w-56 px-2 py-2">
                    <MemoCell
                      key={row.note ?? ""}
                      name={row.name}
                      value={row.note}
                      onSave={(note) => put({ note }, { note: row.note })}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={FileText}
                      aria-label={`${row.name} 안내문`}
                      onClick={() => onNotice(row)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AttendanceScreen() {
  const router = useRouter();
  const toast = useToast();
  const copy = useCopy();
  const params = useSearchParams();
  const wanted = params.get("class");
  const wantedSession = params.get("session");
  const classes = useClasses();
  const list = classes.data ?? [];
  const known = list.find((c) => c.id === wanted);
  // 주소에 반이 없으면 오늘 시간표에 있는 반부터.
  const todayDay = isoDayOf(toLocalDateKey(new Date()));
  const selected =
    known ??
    list.find((c) => c.schedule.some((slot) => slot.day === todayDay)) ??
    list[0];
  const classId = selected?.id ?? null;
  const sessions = useClassSessions(classId);
  const start = useStartSession();
  const { content } = useSiteContent();
  const today = toLocalDateKey(new Date());
  const [noticeFor, setNoticeFor] = useState<string | null>(null);

  // 주소의 수업 → 오늘 수업 → 가장 최근 수업 순으로 골라요.
  const sessionList = sessions.data ?? [];
  const session =
    sessionList.find((s) => s.id === wantedSession) ??
    sessionList.find((s) => s.date === today) ??
    sessionList[0];
  const grid = useGrid(session?.id ?? null);

  useEffect(() => {
    if (wanted !== null && selected && !known) {
      router.replace(path(selected.id));
    }
  }, [wanted, selected, known, router]);

  const canAddToday =
    selected !== undefined &&
    sessions.data !== undefined &&
    !sessions.data.some((s) => s.date === today);

  function addToday() {
    if (!selected) return;
    start.mutate(
      { classId: selected.id, date: today },
      {
        onSuccess: (res) => router.replace(path(selected.id, res.id)),
        onError: (e) =>
          toast.show({ tone: "danger", message: saveErrorMessage(e) }),
      },
    );
  }

  const data = grid.data ?? null;
  const academyName = content.legal.academyName ?? "";
  const greeting: Greeting = {
    academyName,
    greeting: content.legal.noticeGreeting ?? null,
  };
  const noticeRow = data?.rows.find((r) => r.studentId === noticeFor);

  let body;
  if (classes.isError && classes.data === undefined) {
    body = <Alert error={classes.error} />;
  } else if (classes.isPending) {
    body = <Loading />;
  } else if (!selected) {
    body = (
      <Link
        href="/admin/classes/new"
        className={`${buttonVariants({ variant: "secondary", size: "md" })} self-start`}
      >
        반 추가
      </Link>
    );
  } else {
    let main;
    if (sessions.isError && sessions.data === undefined) {
      main = <Alert error={sessions.error} />;
    } else if (sessions.isPending) {
      main = <Loading />;
    } else if (!session) {
      main = <Empty>수업 없음</Empty>;
    } else if (grid.isError && grid.data === undefined) {
      main = <Alert error={grid.error} />;
    } else if (grid.data === undefined || !grid.isFetchedAfterMount) {
      main = <Loading />;
    } else if (data === null || data.rows.length === 0) {
      main = <Empty>학생 없음</Empty>;
    } else {
      main = (
        <GridTable grid={data} onNotice={(r) => setNoticeFor(r.studentId)} />
      );
    }
    body = (
      <>
        <div className="max-w-full overflow-x-auto">
          <Tabs
            ariaLabel="반"
            items={list.map((c) => ({
              value: c.id,
              label: c.name,
              count: c.memberCount,
            }))}
            value={selected.id}
            onChange={(id) => router.replace(path(id))}
          />
        </div>
        {session ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-40">
              <Select
                size="md"
                aria-label="수업 날짜"
                options={sessionList.map((s) => ({
                  value: s.id,
                  label: `${formatShortDate(s.date)} (${dayLabelOf(s.date)})`,
                }))}
                value={session.id}
                onChange={(e) =>
                  router.replace(path(selected.id, e.target.value))
                }
              />
            </div>
            <Link
              href={`/admin/sessions/edit?id=${encodeURIComponent(session.id)}`}
              className={buttonVariants({ variant: "ghost", size: "md" })}
            >
              수업일지
            </Link>
            <GreetingInput
              key={content.legal.noticeGreeting ?? ""}
              legal={content.legal}
              className="ml-auto w-72"
            />
            {data && data.rows.length > 0 ? (
              <Button
                variant="secondary"
                size="md"
                onClick={() =>
                  void copy(
                    joinNotices(
                      data.rows.map((r) => noticeOf(data, r, greeting)),
                    ),
                  )
                }
              >
                안내문 모두 복사
              </Button>
            ) : null}
          </div>
        ) : null}
        {main}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-h2 text-text">출결·숙제</h1>
        {canAddToday ? (
          <Button
            size="md"
            icon={Plus}
            onClick={addToday}
            disabled={start.isPending}
          >
            오늘 수업 추가
          </Button>
        ) : null}
      </div>
      {body}
      <NoticeModal
        title={noticeRow ? `${noticeRow.name} 안내문` : "안내문"}
        text={data && noticeRow ? noticeOf(data, noticeRow, greeting) : null}
        onClose={() => setNoticeFor(null)}
      />
    </div>
  );
}
