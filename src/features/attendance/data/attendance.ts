import { supabase } from "@/core/supabase/client";
import { SaveNotAppliedError } from "@/core/supabase/saveNotApplied";
import type { Attendance } from "@/design-system";
import {
  monthRange,
  parseSessionRow,
  SESSION_COLUMNS,
} from "@/features/sessions";
import {
  buildGrid,
  EMPTY_GRADES,
  normalizeGrades,
  type Grades,
  type Grid,
  type Phrase,
} from "../model/grid";

const ROW_COLUMNS = "session_id, student_id, status";
const GRADE_COLUMNS =
  "session_id, student_id, word, word_attempt, grammar, reading, exam, homework_grade, homework_text, attitude_grade, attitude_text";

type GradeRow = {
  word: Grades["word"];
  word_attempt: number | null;
  grammar: Grades["grammar"];
  reading: Grades["reading"];
  exam: Grades["exam"];
  homework_grade: Grades["homeworkGrade"];
  homework_text: string | null;
  attitude_grade: Grades["attitudeGrade"];
  attitude_text: string | null;
};

function toGrades(r: GradeRow): Grades {
  return {
    word: r.word,
    wordAttempt: r.word_attempt,
    grammar: r.grammar,
    reading: r.reading,
    exam: r.exam,
    homeworkGrade: r.homework_grade,
    homeworkText: r.homework_text,
    attitudeGrade: r.attitude_grade,
    attitudeText: r.attitude_text,
  };
}

/** 수업 한 번의 격자: 반 명단(재원생) × 출결·숙제 결과·등급·메모. 수업이 없으면 null. */
export async function getGrid(sessionId: string): Promise<Grid | null> {
  const sessionRes = await supabase
    .from("sessions")
    .select(`${SESSION_COLUMNS}, classes(name)`)
    .eq("id", sessionId)
    .maybeSingle();
  if (sessionRes.error) throw sessionRes.error;
  if (!sessionRes.data) return null;
  const session = parseSessionRow(sessionRes.data);
  const [roster, att, grades, notes, checks] = await Promise.all([
    // class_roster는 퇴원생을 이미 뺀 보기예요.
    supabase
      .from("class_roster")
      .select("student_id, name, grade, status")
      .eq("class_id", session.classId),
    supabase.from("attendance").select(ROW_COLUMNS).eq("session_id", sessionId),
    supabase
      .from("homework_grades")
      .select(GRADE_COLUMNS)
      .eq("session_id", sessionId),
    supabase
      .from("lesson_notes")
      .select("student_id, note")
      .eq("session_id", sessionId),
    supabase
      .from("homework_checks")
      .select("student_id, submitted_at")
      .eq("session_id", sessionId),
  ]);
  if (roster.error) throw roster.error;
  if (att.error) throw att.error;
  if (grades.error) throw grades.error;
  if (notes.error) throw notes.error;
  if (checks.error) throw checks.error;
  return buildGrid({
    session,
    className: sessionRes.data.classes?.name ?? "",
    members: roster.data.map((r) => ({
      id: r.student_id ?? "",
      name: r.name ?? "",
      grade: r.grade ?? "",
      status: r.status ?? "",
    })),
    attendance: att.data,
    grades: grades.data.map((g) => ({
      student_id: g.student_id,
      ...toGrades(g),
    })),
    notes: notes.data,
    submitted: checks.data,
  });
}

// 같은 값의 키로 upsert하므로 키 이동 금지 트리거에 걸리지 않아요.
const ON_CONFLICT = { onConflict: "session_id,student_id" } as const;

function check(res: { data: unknown[] | null; error: unknown }): void {
  if (res.error) throw res.error;
  if (!res.data || res.data.length === 0) throw new SaveNotAppliedError();
}

export async function setAttendance(
  sessionId: string,
  studentId: string,
  status: Attendance,
): Promise<void> {
  check(
    await supabase
      .from("attendance")
      .upsert(
        { session_id: sessionId, student_id: studentId, status },
        ON_CONFLICT,
      )
      .select("session_id"),
  );
}

/** 숙제 결과·등급 한 행을 통째로 저장해요(칸을 비우면 null). */
export async function saveGrades(
  sessionId: string,
  studentId: string,
  grades: Grades,
): Promise<void> {
  const g = normalizeGrades(grades);
  check(
    await supabase
      .from("homework_grades")
      .upsert(
        {
          session_id: sessionId,
          student_id: studentId,
          word: g.word,
          word_attempt: g.wordAttempt,
          grammar: g.grammar,
          reading: g.reading,
          exam: g.exam,
          homework_grade: g.homeworkGrade,
          homework_text: g.homeworkText,
          attitude_grade: g.attitudeGrade,
          attitude_text: g.attitudeText,
        },
        ON_CONFLICT,
      )
      .select("session_id"),
  );
}

/** 등급 설명 문구 전부, 최근 사용순. 원장 혼자 쓰는 작은 목록이에요. */
export async function listPhrases(): Promise<Phrase[]> {
  const { data, error } = await supabase
    .from("grade_phrases")
    .select("id, kind, grade, text")
    .order("used_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function deletePhrase(id: string): Promise<void> {
  check(
    await supabase.from("grade_phrases").delete().eq("id", id).select("id"),
  );
}

export type DayProgress = Record<
  string,
  { sessionId: string; entered: number; total: number }
>;

/** 그 날짜 수업마다 반의 재원생 수(total)와 출결을 넣은 재원생 수(entered). */
export async function getDayProgress(date: string): Promise<DayProgress> {
  const { data: sessions, error } = await supabase
    .from("sessions")
    .select("id, class_id")
    .eq("date", date);
  if (error) throw error;
  if (sessions.length === 0) return {};
  const [rosterRes, attRes] = await Promise.all([
    supabase
      .from("class_roster")
      .select("class_id, student_id, status")
      .in(
        "class_id",
        sessions.map((s) => s.class_id),
      ),
    supabase
      .from("attendance")
      .select(ROW_COLUMNS)
      .in(
        "session_id",
        sessions.map((s) => s.id),
      )
      .neq("status", "none"),
  ]);
  if (rosterRes.error) throw rosterRes.error;
  if (attRes.error) throw attRes.error;
  const active = new Map<string, Set<string>>();
  for (const r of rosterRes.data) {
    if (r.status !== "active" || !r.class_id || !r.student_id) continue;
    const set = active.get(r.class_id) ?? new Set<string>();
    set.add(r.student_id);
    active.set(r.class_id, set);
  }
  const result: DayProgress = {};
  for (const s of sessions) {
    const members = active.get(s.class_id) ?? new Set<string>();
    const entered = new Set(
      attRes.data
        .filter((a) => a.session_id === s.id && members.has(a.student_id))
        .map((a) => a.student_id),
    ).size;
    result[s.class_id] = { sessionId: s.id, entered, total: members.size };
  }
  return result;
}

export type StudentRecord = {
  sessionId: string;
  date: string;
  className: string;
  att: Attendance;
  grades: Grades;
  /** 학생이 숙제를 제출한 시각(ISO) */
  submittedAt: string | null;
};

/** 그 학생이 지금 속한 반들의 그 달 수업(날짜 내림차순)과 그 학생의 출결·숙제 결과. */
export async function listStudentRecords(
  studentId: string,
  month: string,
): Promise<StudentRecord[]> {
  const { data: memberships, error } = await supabase
    .from("class_members")
    .select("class_id, classes(name)")
    .eq("student_id", studentId);
  if (error) throw error;
  if (memberships.length === 0) return [];
  const classNames = new Map(
    memberships.map((m) => [m.class_id, m.classes?.name ?? ""]),
  );
  const { from, to } = monthRange(month);
  const { data: sessions, error: sessionsError } = await supabase
    .from("sessions")
    .select("id, class_id, date")
    .in("class_id", [...classNames.keys()])
    .gte("date", from)
    .lt("date", to)
    .order("date", { ascending: false });
  if (sessionsError) throw sessionsError;
  if (sessions.length === 0) return [];
  const ids = sessions.map((s) => s.id);
  const [attRes, gradeRes, hwRes] = await Promise.all([
    supabase
      .from("attendance")
      .select(ROW_COLUMNS)
      .eq("student_id", studentId)
      .in("session_id", ids),
    supabase
      .from("homework_grades")
      .select(GRADE_COLUMNS)
      .eq("student_id", studentId)
      .in("session_id", ids),
    supabase
      .from("homework_checks")
      .select("session_id, submitted_at")
      .eq("student_id", studentId)
      .in("session_id", ids),
  ]);
  if (attRes.error) throw attRes.error;
  if (gradeRes.error) throw gradeRes.error;
  if (hwRes.error) throw hwRes.error;
  const att = new Map(attRes.data.map((r) => [r.session_id, r.status]));
  const grades = new Map(gradeRes.data.map((r) => [r.session_id, r]));
  const hw = new Map(hwRes.data.map((r) => [r.session_id, r.submitted_at]));
  return sessions.map((s) => {
    const g = grades.get(s.id);
    return {
      sessionId: s.id,
      date: s.date,
      className: classNames.get(s.class_id) ?? "",
      att: att.get(s.id) ?? "none",
      grades: g ? toGrades(g) : EMPTY_GRADES,
      submittedAt: hw.get(s.id) ?? null,
    };
  });
}
