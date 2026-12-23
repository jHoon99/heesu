import { addDays, format, getISODay, isValid, parseISO } from "date-fns";
import { z } from "zod";
import { CONTROL_CHAR_MESSAGE, hasControlChars } from "@/core/text";
import { DAY_LABELS, type ScheduleSlot } from "@/features/classes";

/** 단어·문법·독해 세 칸(교재·수업 내용·숙제가 같은 모양). */
export type Trio = {
  word: string | null;
  grammar: string | null;
  reading: string | null;
};

export const PARTS = ["word", "grammar", "reading"] as const;
export type Part = (typeof PARTS)[number];
/** 원장 엑셀의 세로 라벨 그대로. */
export const PART_LABELS: Record<Part, string> = {
  word: "VOCA",
  grammar: "Grammar",
  reading: "Reading",
};

export type Session = {
  id: string;
  classId: string;
  date: string;
  book: Trio;
  content: Trio;
  homework: Trio;
  /** 반 전체 공통, 안내문 [comment] 칸 */
  parentComment: string | null;
};

export const SESSION_COLUMNS =
  "id, class_id, date, book_word, book_grammar, book_reading, content_word, content_grammar, content_reading, homework_word, homework_grammar, homework_reading, parent_comment";

function textOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function trio(r: Record<string, unknown>, prefix: string): Trio {
  return {
    word: textOrNull(r[`${prefix}_word`]),
    grammar: textOrNull(r[`${prefix}_grammar`]),
    reading: textOrNull(r[`${prefix}_reading`]),
  };
}

export function parseSessionRow(row: unknown): Session {
  const r = (row ?? {}) as Record<string, unknown>;
  return {
    id: String(r.id),
    classId: String(r.class_id),
    date: String(r.date),
    book: trio(r, "book"),
    content: trio(r, "content"),
    homework: trio(r, "homework"),
    parentComment: textOrNull(r.parent_comment),
  };
}

export function hasText(t: Trio): boolean {
  return PARTS.some((p) => (t[p] ?? "").trim() !== "");
}

const ACADEMY_TIME_ZONE = "Asia/Seoul";
const zoneFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: ACADEMY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** 학원(서울) 기준 날짜 `yyyy-MM-dd`. 브라우저 시간대나 UTC에 기대지 않아요. */
export function toLocalDateKey(d: Date): string {
  const part = (type: string) =>
    zoneFormat.formatToParts(d).find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** ISO 요일 1(월)~7(일). */
export function isoDayOf(dateKey: string): number {
  return getISODay(parseISO(dateKey));
}

export function formatShortDate(dateKey: string): string {
  const d = parseISO(dateKey);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function dayLabelOf(dateKey: string): string {
  return DAY_LABELS[isoDayOf(dateKey) - 1] ?? "";
}

/** 수업 날짜 다음 날부터 7일 안에서 시간표 요일이 처음 오는 날. 시간표가 비면 null. */
export function nextScheduleDate(
  schedule: ScheduleSlot[],
  dateKey: string,
): string | null {
  if (schedule.length === 0) return null;
  const days = new Set(schedule.map((s) => s.day));
  const base = parseISO(dateKey);
  for (let n = 1; n <= 7; n += 1) {
    const next = addDays(base, n);
    if (days.has(getISODay(next))) return format(next, "yyyy-MM-dd");
  }
  return null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDateKey = (v: string) => DATE_RE.test(v) && isValid(parseISO(v));

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** 주소의 `month=` 값. 없거나 틀리면 오늘이 속한 달 `yyyy-MM`. */
export function parseMonth(raw: string | null, todayKey: string): string {
  return raw !== null && MONTH_RE.test(raw) ? raw : todayKey.slice(0, 7);
}

/** 그 달의 첫날과 다음 달 첫날(`date >= from and date < to`). */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const next =
    m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { from: `${month}-01`, to: `${next}-01` };
}

function longText(max: number, tooLong: string) {
  return z
    .string()
    .trim()
    .max(max, tooLong)
    .refine(
      (v) => !hasControlChars(v, { multiline: true }),
      CONTROL_CHAR_MESSAGE,
    )
    .transform((v) => (v === "" ? null : v));
}

const cell = () => longText(2000, "한 칸은 2000자까지 쓸 수 있어요.");
const trioSchema = () =>
  z.object({ word: cell(), grammar: cell(), reading: cell() });

export const sessionFormSchema = z.object({
  date: z.string().refine(isDateKey, "수업 날짜를 골라 주세요."),
  book: trioSchema(),
  content: trioSchema(),
  homework: trioSchema(),
  parentComment: longText(1000, "학부모 코멘트는 1000자까지 쓸 수 있어요."),
});

export type SessionFormInput = z.input<typeof sessionFormSchema>;
export type SessionFormOutput = z.output<typeof sessionFormSchema>;

export const noteTextSchema = z
  .string()
  .trim()
  .max(1000, "메모는 1000자까지 쓸 수 있어요.")
  .refine((v) => !hasControlChars(v, { multiline: true }), CONTROL_CHAR_MESSAGE)
  .transform((v) => (v === "" ? null : v));

/** 수업 한 번의 반 명단 한 줄: 학생과 그 수업의 메모. */
export type RosterNote = {
  studentId: string;
  name: string;
  note: string | null;
};

/** 학생 한 명이 들은 수업 한 번과 그 학생 메모. */
export type StudentLesson = {
  session: Session;
  className: string;
  note: string | null;
};
