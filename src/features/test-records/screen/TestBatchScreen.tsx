"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Button,
  Card,
  Input,
  Modal,
  Select,
  buttonVariants,
  useToast,
} from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import { useClasses } from "@/features/classes";
import { toLocalDateKey } from "@/features/sessions";
import {
  average,
  batchHeadSchema,
  DUPLICATE_MESSAGE,
  parseBatchHead,
  planSave,
  TEST_KIND_LABELS,
  TEST_KINDS,
  type BatchHead,
  type BatchRow,
  type RowDraft,
} from "../model/testRecords";
import {
  useBatch,
  useDeleteBatch,
  useSaveBatch,
} from "../state/useTestRecords";

const listPath = (classId: string | null) =>
  classId
    ? `/admin/tests?class=${encodeURIComponent(classId)}`
    : "/admin/tests";

function BatchForm({
  classId,
  className,
  head,
  rows,
}: {
  classId: string;
  className: string;
  head: BatchHead | null;
  rows: BatchRow[];
}) {
  const router = useRouter();
  const toast = useToast();
  const save = useSaveBatch();
  const remove = useDeleteBatch();
  const [takenOn, setTakenOn] = useState(
    head?.takenOn ?? toLocalDateKey(new Date()),
  );
  const [kind, setKind] = useState<string>(head?.kind ?? "word");
  const [title, setTitle] = useState(head?.title ?? "");
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>(() =>
    Object.fromEntries(
      rows.map((r) => [
        r.studentId,
        { score: r.score === null ? "" : String(r.score), memo: r.memo ?? "" },
      ]),
    ),
  );
  const [headError, setHeadError] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const busy = save.isPending || remove.isPending;

  // 평균은 저장된 점수로 계산해요.
  const saved = rows.filter((r) => r.score !== null);
  const avg = average(saved.map((r) => r.score));
  const savedIds = rows.flatMap((r) => (r.id ? [r.id] : []));

  const setDraft = (studentId: string, patch: Partial<RowDraft>) =>
    setDrafts((d) => ({
      ...d,
      [studentId]: { score: "", memo: "", ...d[studentId], ...patch },
    }));

  const done = () => {
    toast.show({ tone: "success", message: "저장했어요." });
    router.push(listPath(classId));
  };

  const submit = () => {
    setFormError(null);
    const parsed = batchHeadSchema.safeParse({ takenOn, kind, title });
    const nextHeadError: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        nextHeadError[key] ??= issue.message;
      }
    }
    setHeadError(nextHeadError);
    const plan = planSave(rows, drafts);
    setRowErrors(plan.ok ? {} : plan.errors);
    if (!parsed.success) return;
    if (!plan.ok) {
      setFormError(plan.message);
      return;
    }
    save.mutate(
      {
        classId,
        head: parsed.data,
        save: plan.save,
        removeIds: plan.removeIds,
      },
      {
        onSuccess: done,
        onError: (error) =>
          setFormError(
            (error as { code?: string }).code === "23505"
              ? DUPLICATE_MESSAGE
              : classifyError(error).message,
          ),
      },
    );
  };

  const [confirmDelete, setConfirmDelete] = useState(false);
  const removeAll = () =>
    remove.mutate(savedIds, {
      onSuccess: () => {
        toast.show({ tone: "success", message: "삭제했어요." });
        router.push(listPath(classId));
      },
      onError: (error) => setFormError(classifyError(error).message),
    });

  return (
    <Card tone="raised">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid items-start gap-3 sm:grid-cols-[1fr_160px_140px_1.5fr]">
          <div className="flex flex-col gap-2">
            <span className="text-label text-text">반</span>
            <span className="flex h-10 items-center text-body text-text">
              {className}
            </span>
          </div>
          <Input
            size="md"
            label="날짜"
            type="date"
            value={takenOn}
            onChange={(e) => setTakenOn(e.target.value)}
            error={headError.takenOn}
          />
          <Select
            size="md"
            label="종류"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            options={TEST_KINDS.map((k) => ({
              value: k,
              label: TEST_KIND_LABELS[k],
            }))}
            error={headError.kind}
          />
          <Input
            size="md"
            label="테스트명"
            value={title}
            maxLength={40}
            onChange={(e) => setTitle(e.target.value)}
            error={headError.title}
          />
        </div>

        <p className="hs-num text-body-sm text-text-muted tabular-nums">
          평균 {avg ?? "-"} · 응시 {saved.length}명
        </p>

        {rows.length === 0 ? (
          <p className="text-body text-text-muted">학생 없음</p>
        ) : (
          <table className="w-full text-left text-table">
            <thead>
              <tr className="h-10 border-b border-border text-text-muted">
                <th scope="col" className="w-28 pr-3 font-medium sm:w-40">
                  이름
                </th>
                <th scope="col" className="w-20 pr-3 font-medium sm:w-28">
                  점수
                </th>
                <th scope="col" className="min-w-32 font-medium">
                  메모
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const draft = drafts[r.studentId] ?? { score: "", memo: "" };
                return (
                  <tr
                    key={r.studentId}
                    className="border-b border-border align-middle last:border-b-0"
                  >
                    <th scope="row" className="pr-3 font-normal">
                      {r.name}
                    </th>
                    <td className="py-1 pr-3">
                      <Input
                        aria-label={`${r.name} 점수`}
                        size="md"
                        inputMode="numeric"
                        maxLength={3}
                        value={draft.score}
                        onChange={(e) =>
                          setDraft(r.studentId, { score: e.target.value })
                        }
                        error={rowErrors[r.studentId]}
                      />
                    </td>
                    <td className="py-1">
                      <Input
                        aria-label={`${r.name} 메모`}
                        size="md"
                        maxLength={200}
                        value={draft.memo}
                        onChange={(e) =>
                          setDraft(r.studentId, { memo: e.target.value })
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {formError ? (
          <p role="alert" className="text-body-sm text-danger-700">
            {formError}
          </p>
        ) : null}

        <div className="flex items-center gap-2">
          <Button type="submit" disabled={busy} aria-busy={save.isPending}>
            저장
          </Button>
          <Link
            href={listPath(classId)}
            className={buttonVariants({ variant: "ghost", size: "md" })}
          >
            취소
          </Link>
          {savedIds.length > 0 ? (
            <Button
              variant="ghost"
              className="ml-auto"
              disabled={busy}
              aria-busy={remove.isPending}
              onClick={() => setConfirmDelete(true)}
            >
              삭제
            </Button>
          ) : null}
        </div>
      </form>
      <Modal
        open={confirmDelete}
        title="테스트 삭제"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              취소
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              aria-busy={remove.isPending}
              onClick={() => {
                setConfirmDelete(false);
                removeAll();
              }}
            >
              삭제
            </Button>
          </>
        }
      >
        <p className="text-body text-text">
          {savedIds.length}명의 점수를 지워요. 되돌릴 수 없어요.
        </p>
      </Modal>
    </Card>
  );
}

export function TestBatchScreen() {
  const search = useSearchParams();
  const wanted = search.get("class");
  const head = parseBatchHead(search);
  const classes = useClasses();
  const cls = classes.data?.find((c) => c.id === wanted) ?? null;
  const batch = useBatch(cls?.id ?? null, head);

  let body;
  if (classes.isError && classes.data === undefined) {
    body = (
      <p role="alert" className="text-body-sm text-danger-700">
        {classifyError(classes.error).message}
      </p>
    );
  } else if (classes.isPending) {
    body = (
      <p role="status" className="text-body text-text-muted">
        불러오는 중이에요.
      </p>
    );
  } else if (cls === null) {
    body = (
      <Link
        href="/admin/tests"
        className={`${buttonVariants({ variant: "secondary", size: "md" })} self-start`}
      >
        테스트 목록으로
      </Link>
    );
  } else if (batch.isError && batch.data === undefined) {
    body = (
      <p role="alert" className="text-body-sm text-danger-700">
        {classifyError(batch.error).message}
      </p>
    );
  } else if (batch.data === undefined || !batch.isFetchedAfterMount) {
    body = (
      <p role="status" className="text-body text-text-muted">
        불러오는 중이에요.
      </p>
    );
  } else {
    body = (
      <BatchForm
        key={`${cls.id}|${head?.takenOn}|${head?.kind}|${head?.title}`}
        classId={cls.id}
        className={cls.name}
        head={head}
        rows={batch.data}
      />
    );
  }

  return (
    <div className="flex max-w-[960px] flex-col gap-4">
      <h1 className="font-serif text-h2 text-text">
        {head ? "테스트 수정" : "테스트 추가"}
      </h1>
      {body}
    </div>
  );
}
