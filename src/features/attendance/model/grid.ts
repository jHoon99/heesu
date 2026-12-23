import type { Attendance } from "@/design-system";
import type { Session } from "@/features/sessions";

export type WordResult = "pass" | "fail";
export type Mark = "o" | "tri" | "x";
export type Grade = "A" | "B" | "C" | "F";

/** 한 수업 × 한 학생의 숙제 결과와 등급(homework_grades 한 행). */
export type Grades = {
  word: WordResult | null;
  /** 통과일 때만 1~5 */
  wordAttempt: number | null;
  grammar: Mark | null;
  reading: Mark | null;
  /** 내신대비 숙제 */
  exam: Mark | null;
  homeworkGrade: Grade | null;
  homeworkText: string | null;
  attitudeGrade: Grade | null;
  attitudeText: string | null;
};

export const EMPTY_GRADES: Grades = {
  word: null,
  wordAttempt: null,
  grammar: null,
  reading: null,
  exam: null,
  homeworkGrade: null,
  homeworkText: null,
  attitudeGrade: null,
  attitudeText: null,
};

export const MARK_OPTIONS = [
  { value: "o", label: "O", tone: "success" },
  { value: "tri", label: "△", tone: "warning" },
  { value: "x", label: "X", tone: "danger" },
] as const;

export const GRADE_OPTIONS = [
  { value: "A", label: "A" },
  { value: "B", label: "B" },
  { value: "C", label: "C" },
  { value: "F", label: "F" },
] as const;

export const WORD_OPTIONS = [
  { value: "pass", label: "통과", tone: "success" },
  { value: "fail", label: "미통과", tone: "danger" },
] as const;

export const MARK_LABELS: Record<Mark, string> = { o: "O", tri: "△", x: "X" };

export const MAX_ATTEMPT = 5;
export const PHRASE_MAX = 80;
export const PHRASE_LIST_SIZE = 10;

/** DB check와 같은 규칙으로 맞춰요: 차수는 통과일 때만(기본 1), 설명은 등급이 있을 때만. */
export function normalizeGrades(g: Grades): Grades {
  return {
    ...g,
    wordAttempt: g.word === "pass" ? (g.wordAttempt ?? 1) : null,
    homeworkText: g.homeworkGrade === null ? null : g.homeworkText,
    attitudeText: g.attitudeGrade === null ? null : g.attitudeText,
  };
}

/** 1 → 2 → … → 5 → 1 */
export function nextAttempt(n: number | null): number {
  return ((n ?? 1) % MAX_ATTEMPT) + 1;
}

/** "1차 통과" / "미통과" / 기록 없으면 null. */
export function wordLabel(
  g: Pick<Grades, "word" | "wordAttempt">,
): string | null {
  if (g.word === "pass") return `${g.wordAttempt ?? 1}차 통과`;
  if (g.word === "fail") return "미통과";
  return null;
}

export type GridRow = {
  studentId: string;
  name: string;
  /** 학년(중1…) */
  grade: string;
  att: Attendance;
  grades: Grades;
  /** 원장만 보는 한 줄 메모 */
  note: string | null;
  /** 학생이 "제출했어요"를 누른 시각 */
  submittedAt: string | null;
};

export type Grid = { session: Session; className: string; rows: GridRow[] };

export type RowPatch = Partial<Pick<GridRow, "att" | "grades" | "note">>;

export function buildGrid(input: {
  session: Session;
  className: string;
  members: { id: string; name: string; grade: string; status: string }[];
  attendance: { student_id: string; status: Attendance }[];
  grades: ({ student_id: string } & Grades)[];
  notes: { student_id: string; note: string | null }[];
  submitted: { student_id: string; submitted_at: string | null }[];
}): Grid {
  const att = new Map(input.attendance.map((r) => [r.student_id, r.status]));
  const grades = new Map(input.grades.map((r) => [r.student_id, r]));
  const notes = new Map(input.notes.map((r) => [r.student_id, r.note]));
  const submitted = new Map(
    input.submitted.map((r) => [r.student_id, r.submitted_at]),
  );
  const rows = input.members
    .filter((m) => m.status === "active")
    .sort((a, b) => a.name.localeCompare(b.name, "ko"))
    .map((m) => {
      const g = grades.get(m.id);
      return {
        studentId: m.id,
        name: m.name,
        grade: m.grade,
        att: att.get(m.id) ?? "none",
        grades: g
          ? {
              word: g.word,
              wordAttempt: g.wordAttempt,
              grammar: g.grammar,
              reading: g.reading,
              exam: g.exam,
              homeworkGrade: g.homeworkGrade,
              homeworkText: g.homeworkText,
              attitudeGrade: g.attitudeGrade,
              attitudeText: g.attitudeText,
            }
          : EMPTY_GRADES,
        note: notes.get(m.id) ?? null,
        submittedAt: submitted.get(m.id) ?? null,
      };
    });
  return { session: input.session, className: input.className, rows };
}

export function patchRow(grid: Grid, studentId: string, patch: RowPatch): Grid {
  return {
    ...grid,
    rows: grid.rows.map((r) =>
      r.studentId === studentId ? { ...r, ...patch } : r,
    ),
  };
}

export type Phrase = {
  id: string;
  kind: "homework" | "attitude";
  grade: Grade;
  text: string;
};

/** 그 종류·등급으로 전에 쓴 문구, 최근 사용순 10개(입력은 이미 최근순). */
export function phrasesFor(
  all: Phrase[],
  kind: Phrase["kind"],
  grade: Grade | null,
): Phrase[] {
  if (grade === null) return [];
  return all
    .filter((p) => p.kind === kind && p.grade === grade)
    .slice(0, PHRASE_LIST_SIZE);
}

const SEOUL_TIME = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** 제출 시각을 서울 시간 "11/4 15:30"으로 보여줘요. */
export function formatSubmittedAt(iso: string): string {
  const p = Object.fromEntries(
    SEOUL_TIME.formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  );
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`;
}
