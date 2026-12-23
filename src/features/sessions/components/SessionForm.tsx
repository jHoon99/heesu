"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button, Input, Select } from "@/design-system";
import type { ClassSummary } from "@/features/classes";
import {
  PART_LABELS,
  PARTS,
  sessionFormSchema,
  type SessionFormInput,
  type SessionFormOutput,
} from "../model/sessions";
import { usePreviousBook } from "../state/useSessions";

type FormValues = SessionFormInput & { classId: string };
const CLASS_REQUIRED = "반을 골라 주세요.";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const COLUMNS = [
  { key: "book", label: "교재" },
  { key: "content", label: "수업 내용" },
  { key: "homework", label: "숙제" },
] as const;

export function SessionForm({
  mode,
  classes,
  initial,
  busy,
  dateError,
  onSubmit,
  onCancel,
}: {
  mode: "new" | "edit";
  classes: ClassSummary[];
  initial: FormValues;
  busy: boolean;
  dateError?: string;
  onSubmit: (classId: string, values: SessionFormOutput) => Promise<void>;
  onCancel: () => void;
}) {
  const { classId: initialClassId, ...initialFields } = initial;
  const [classId, setClassId] = useState(initialClassId);
  const [classError, setClassError] = useState<string>();
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<SessionFormInput, unknown, SessionFormOutput>({
    resolver: zodResolver(sessionFormSchema),
    mode: "onSubmit",
    defaultValues: initialFields,
  });
  const date = useWatch({ control, name: "date" });
  const className = classes.find((c) => c.id === initialClassId)?.name ?? "";

  // 새 수업은 교재 칸을 직접 고치기 전까지 같은 반 직전 수업의 교재를 따라가요.
  const previous = usePreviousBook(
    mode === "new" && classId !== "" ? classId : null,
    mode === "new" && DATE_RE.test(date) ? date : null,
  );
  // dirtyFields는 값이 기본값과 같아지면 풀려서, 채워 준 교재를 지우면 다시 채워 버려요. 그래서 손댄 적이 있는지만 기억해요.
  const [bookTouched, setBookTouched] = useState(false);
  useEffect(() => {
    if (mode !== "new" || bookTouched || previous.data === undefined) return;
    for (const p of PARTS) setValue(`book.${p}`, previous.data?.[p] ?? "");
  }, [mode, bookTouched, previous.data, setValue]);

  const cellError = COLUMNS.flatMap((c) =>
    PARTS.map((p) => errors[c.key]?.[p]?.message),
  ).find((m) => m !== undefined);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        if (busy) {
          e.preventDefault();
          return;
        }
        void handleSubmit((values) => {
          if (classId === "") {
            setClassError(CLASS_REQUIRED);
            return Promise.resolve();
          }
          return onSubmit(classId, values);
        })(e);
      }}
      className="flex flex-col gap-5"
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        {mode === "new" ? (
          <Select
            size="md"
            label="반"
            required
            placeholder="반"
            options={classes.map((c) => ({ value: c.id, label: c.name }))}
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setClassError(undefined);
            }}
            error={classError}
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            <span className="text-label text-text">반</span>
            <p className="flex h-10 items-center text-body text-text">
              {className}
            </p>
          </div>
        )}
        <Input
          size="md"
          label="날짜"
          type="date"
          required
          error={errors.date?.message ?? dateError}
          {...register("date")}
        />
      </div>

      <div className="sm:overflow-x-auto">
        <table className="w-full border-collapse text-table max-sm:block sm:min-w-[640px] sm:table-fixed">
          <thead className="max-sm:hidden">
            <tr className="h-9 text-left text-caption text-text-muted">
              <th scope="col" className="w-24 font-medium" />
              <th scope="col" className="w-1/4 px-1 font-medium">
                교재
              </th>
              <th scope="col" className="px-1 font-medium">
                수업 내용
              </th>
              <th scope="col" className="px-1 font-medium">
                숙제
              </th>
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {PARTS.map((p) => (
              <tr key={p} className="align-top max-sm:mb-4 max-sm:block">
                <th
                  scope="row"
                  className="pt-3 text-left text-label font-semibold text-text max-sm:block max-sm:pt-0 max-sm:pb-1"
                >
                  {PART_LABELS[p]}
                </th>
                {COLUMNS.map((c) => (
                  <td key={c.key} className="p-1 max-sm:block">
                    <span className="text-caption text-text-muted sm:hidden">
                      {c.label}
                    </span>
                    <Input
                      size="md"
                      multiline={c.key !== "book"}
                      aria-label={`${PART_LABELS[p]} ${c.label}`}
                      aria-invalid={
                        errors[c.key]?.[p] !== undefined ? true : undefined
                      }
                      className={c.key !== "book" ? "min-h-20 py-2" : undefined}
                      {...register(`${c.key}.${p}`, {
                        onChange: () => {
                          if (c.key === "book") setBookTouched(true);
                        },
                      })}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cellError ? (
        <p role="alert" className="text-caption text-danger-700">
          {cellError}
        </p>
      ) : null}

      <Input
        size="md"
        label="학부모 코멘트"
        multiline
        error={errors.parentComment?.message}
        {...register("parentComment")}
      />
      <div className="flex gap-2">
        <Button type="submit" size="md" disabled={busy}>
          저장
        </Button>
        <Button variant="ghost" size="md" onClick={onCancel}>
          취소
        </Button>
      </div>
    </form>
  );
}
