import { z } from "zod";
import type { Attendance } from "@/design-system";
import { buildNotice } from "./notice";

export const GUARDIAN_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const GUARDIAN_LINK_ERROR =
  "링크가 만료되었거나 올바르지 않아요. 학원에 새 링크를 요청해 주세요.";

export function readTokenFromHash(hash: string): string | null {
  const t = new URLSearchParams(hash.replace(/^#/, "")).get("t");
  return t !== null && GUARDIAN_TOKEN_RE.test(t) ? t : null;
}

export function guardianUrl(origin: string, token: string): string {
  return `${origin}/g#t=${token}`;
}

export type GuardianRecord = {
  date: string;
  className: string;
  attendance: Attendance;
  /** 과제 수행 등급(A/B/C/F) */
  homeworkGrade: string | null;
};

export type GuardianTest = {
  date: string;
  kind: "word" | "grammar" | "reading" | "mock";
  title: string;
  /** 100점 기준 */
  score: number;
};

export type GuardianView = {
  name: string;
  today: string;
  /** 가장 최근 수업 날의 안내문(반마다 하나). 원장이 보내는 글과 같아요. */
  notices: { date: string; className: string; text: string }[];
  records: GuardianRecord[];
  tests: GuardianTest[];
};

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = z.string().nullable();

const viewSchema = z.object({
  name: z.string(),
  today: dateKey,
  academy_name: z.string().default(""),
  greeting: z.string().default(""),
  notices: z
    .array(
      z.object({
        date: dateKey,
        class_name: z.string(),
        word: z.enum(["pass", "fail"]).nullable(),
        word_attempt: z.number().int().nullable(),
        homework_grade: text,
        homework_text: text,
        attitude_grade: text,
        attitude_text: text,
        homework_word: text,
        homework_grammar: text,
        homework_reading: text,
        parent_comment: text,
      }),
    )
    .default([]),
  records: z.array(
    z.object({
      date: dateKey,
      class_name: z.string(),
      attendance: z.enum(["none", "present", "late", "absent", "makeup"]),
      homework_grade: text,
    }),
  ),
  tests: z.array(
    z.object({
      date: dateKey,
      kind: z.enum(["word", "grammar", "reading", "mock"]),
      title: z.string(),
      score: z.number().int(),
    }),
  ),
});

export function parseGuardianView(raw: unknown): GuardianView {
  const v = viewSchema.parse(raw);
  return {
    name: v.name,
    today: v.today,
    notices: v.notices.map((n) => ({
      date: n.date,
      className: n.class_name,
      text: buildNotice({
        academyName: v.academy_name,
        greeting: v.greeting,
        date: n.date,
        studentName: v.name,
        word: n.word,
        wordAttempt: n.word_attempt,
        homeworkGrade: n.homework_grade,
        homeworkText: n.homework_text,
        attitudeGrade: n.attitude_grade,
        attitudeText: n.attitude_text,
        homework: {
          word: n.homework_word,
          grammar: n.homework_grammar,
          reading: n.homework_reading,
        },
        parentComment: n.parent_comment,
      }),
    })),
    records: v.records.map((r) => ({
      date: r.date,
      className: r.class_name,
      attendance: r.attendance,
      homeworkGrade: r.homework_grade,
    })),
    tests: v.tests.map((t) => ({
      date: t.date,
      kind: t.kind,
      title: t.title,
      score: t.score,
    })),
  };
}

export function isGuardianLinkError(e: unknown): boolean {
  return (
    typeof e === "object" && e !== null && "code" in e && e.code === "P0001"
  );
}
