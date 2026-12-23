import { z } from "zod";
import { CONTROL_CHAR_MESSAGE, hasControlChars } from "@/core/text";

export const TEST_KINDS = ["word", "grammar", "reading", "mock"] as const;
export type TestKind = (typeof TEST_KINDS)[number];
export const TEST_KIND_LABELS: Record<TestKind, string> = {
  word: "단어",
  grammar: "문법",
  reading: "독해",
  mock: "모의고사",
};

export function parseKind(raw: string | null | undefined): TestKind | null {
  return TEST_KINDS.find((k) => k === raw) ?? null;
}

/** 점수는 100점 기준이에요. */
export type TestResult = {
  id: string;
  takenOn: string;
  kind: TestKind;
  title: string;
  score: number;
  memo: string | null;
};

/** 반에서 본 테스트 한 줄(학생 한 명). */
export type ClassTestRow = TestResult & { studentId: string };

/** 같은 반·날짜·종류·테스트명 묶음. */
export type BatchHead = { takenOn: string; kind: TestKind; title: string };
export type Batch = BatchHead & { count: number; average: number | null };

/** 반 학생 한 줄. id가 있으면 이미 저장된 점수예요. */
export type BatchRow = {
  studentId: string;
  name: string;
  id: string | null;
  score: number | null;
  memo: string | null;
};

/** 빈 점수는 빼고 낸 평균(소수 한 자리). 점수가 없으면 null. */
export function average(scores: readonly (number | null)[]): number | null {
  const filled = scores.filter((s): s is number => s !== null);
  if (filled.length === 0) return null;
  return (
    Math.round((filled.reduce((a, b) => a + b, 0) / filled.length) * 10) / 10
  );
}

export const sameBatch = (a: BatchHead, b: BatchHead) =>
  a.takenOn === b.takenOn && a.kind === b.kind && a.title === b.title;

/** 최신 날짜 먼저. 같은 날은 넣은 순서 그대로. */
export function groupBatches(rows: readonly ClassTestRow[]): Batch[] {
  const groups: { head: BatchHead; scores: number[] }[] = [];
  for (const r of rows) {
    const found = groups.find((g) => sameBatch(g.head, r));
    if (found) found.scores.push(r.score);
    else
      groups.push({
        head: { takenOn: r.takenOn, kind: r.kind, title: r.title },
        scores: [r.score],
      });
  }
  return groups
    .map((g) => ({
      ...g.head,
      count: g.scores.length,
      average: average(g.scores),
    }))
    .sort((a, b) => b.takenOn.localeCompare(a.takenOn));
}

export function batchPath(classId: string, head?: BatchHead): string {
  const q = new URLSearchParams({ class: classId });
  if (head) {
    q.set("date", head.takenOn);
    q.set("kind", head.kind);
    q.set("title", head.title);
  }
  return `/admin/tests/edit?${q.toString()}`;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 주소에서 묶음을 읽어요. 하나라도 빠지거나 틀리면 새 테스트로 봐요. */
export function parseBatchHead(q: URLSearchParams): BatchHead | null {
  const takenOn = q.get("date") ?? "";
  const kind = parseKind(q.get("kind"));
  const title = q.get("title") ?? "";
  if (!DATE_RE.test(takenOn) || kind === null || title.trim() === "")
    return null;
  return { takenOn, kind, title };
}

export const SCORE_MESSAGE = "점수는 0~100 사이 숫자로 입력해 주세요.";
export const MEMO_MESSAGE = "메모는 200자까지 쓸 수 있어요.";
export const NO_SCORE_MESSAGE = "점수를 한 명 이상 입력해 주세요.";
export const MEMO_ONLY_MESSAGE = "메모만 있는 줄에 점수를 입력해 주세요.";
export const DUPLICATE_MESSAGE =
  "같은 날짜·종류·테스트명이 이미 있어요. 목록에서 골라 고쳐 주세요.";

/** "" → null, "85" → 85, 그 밖은 "invalid". */
export function parseScore(raw: string): number | null | "invalid" {
  const v = raw.trim();
  if (v === "") return null;
  if (!/^\d{1,3}$/.test(v)) return "invalid";
  const n = Number(v);
  return n <= 100 ? n : "invalid";
}

export const batchHeadSchema = z.object({
  takenOn: z.string().regex(DATE_RE, "날짜를 골라 주세요."),
  kind: z.enum(TEST_KINDS, { error: "종류를 골라 주세요." }),
  title: z
    .string()
    .trim()
    .refine((v) => {
      const n = [...v].length;
      return n >= 1 && n <= 40;
    }, "테스트명을 1~40자로 입력해 주세요.")
    .refine((v) => !hasControlChars(v), CONTROL_CHAR_MESSAGE),
});

export type RowDraft = { score: string; memo: string };
export type RowToSave = {
  id: string | null;
  studentId: string;
  score: number;
  memo: string | null;
};

/**
 * 입력한 줄을 저장할 줄과 지울 줄로 나눠요.
 * 점수가 있는 줄은 저장, 점수를 비운 저장된 줄은 삭제. 틀린 칸이 있으면 학생별 오류를 돌려줘요.
 */
export function planSave(
  rows: readonly BatchRow[],
  drafts: Readonly<Record<string, RowDraft>>,
):
  | { ok: true; save: RowToSave[]; removeIds: string[] }
  | { ok: false; errors: Record<string, string>; message: string } {
  const errors: Record<string, string> = {};
  const save: RowToSave[] = [];
  const removeIds: string[] = [];
  for (const row of rows) {
    const draft = drafts[row.studentId] ?? { score: "", memo: "" };
    const score = parseScore(draft.score);
    const memo = draft.memo.trim();
    if (score === "invalid") errors[row.studentId] = SCORE_MESSAGE;
    else if ([...memo].length > 200) errors[row.studentId] = MEMO_MESSAGE;
    else if (hasControlChars(memo))
      errors[row.studentId] = CONTROL_CHAR_MESSAGE;
    else if (score === null && memo !== "")
      errors[row.studentId] = MEMO_ONLY_MESSAGE;
    else if (score === null) {
      if (row.id) removeIds.push(row.id);
    } else
      save.push({
        id: row.id,
        studentId: row.studentId,
        score,
        memo: memo === "" ? null : memo,
      });
  }
  const first = Object.values(errors)[0];
  if (first) return { ok: false, errors, message: first };
  if (save.length === 0)
    return { ok: false, errors: {}, message: NO_SCORE_MESSAGE };
  return { ok: true, save, removeIds };
}
