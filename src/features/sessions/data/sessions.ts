import { supabase } from "@/core/supabase/client";
import { SaveNotAppliedError } from "@/core/supabase/saveNotApplied";
import {
  monthRange,
  parseSessionRow,
  SESSION_COLUMNS,
  type RosterNote,
  type Session,
  type SessionFormOutput,
  type StudentLesson,
  type Trio,
} from "../model/sessions";

export async function listClassSessions(
  classId: string,
  limit = 500,
): Promise<Session[]> {
  const { data, error } = await supabase
    .from("sessions")
    .select(SESSION_COLUMNS)
    .eq("class_id", classId)
    .order("date", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data.map(parseSessionRow);
}

/** 그 달의 모든 반 수업(날짜순). */
export async function listMonthSessions(month: string): Promise<Session[]> {
  const { from, to } = monthRange(month);
  const { data, error } = await supabase
    .from("sessions")
    .select(SESSION_COLUMNS)
    .gte("date", from)
    .lt("date", to)
    .order("date", { ascending: true });
  if (error) throw error;
  return data.map(parseSessionRow);
}

export async function getSession(id: string): Promise<Session | null> {
  const { data, error } = await supabase
    .from("sessions")
    .select(SESSION_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? parseSessionRow(data) : null;
}

/** 같은 반의 그 날짜 전 마지막 수업 교재. 없으면 null. */
export async function getPreviousBook(
  classId: string,
  date: string,
): Promise<Trio | null> {
  const { data, error } = await supabase
    .from("sessions")
    .select("book_word, book_grammar, book_reading")
    .eq("class_id", classId)
    .lt("date", date)
    .order("date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data
    ? {
        word: data.book_word,
        grammar: data.book_grammar,
        reading: data.book_reading,
      }
    : null;
}

function bookFields(book: Trio) {
  return {
    book_word: book.word,
    book_grammar: book.grammar,
    book_reading: book.reading,
  };
}

function fields(input: SessionFormOutput) {
  return {
    date: input.date,
    ...bookFields(input.book),
    content_word: input.content.word,
    content_grammar: input.content.grammar,
    content_reading: input.content.reading,
    homework_word: input.homework.word,
    homework_grammar: input.homework.grammar,
    homework_reading: input.homework.reading,
    parent_comment: input.parentComment,
  };
}

export async function createSession(
  classId: string,
  input: SessionFormOutput,
): Promise<string> {
  const { data, error } = await supabase
    .from("sessions")
    .insert({ class_id: classId, ...fields(input) })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

export async function updateSession(
  id: string,
  input: SessionFormOutput,
): Promise<void> {
  const { data, error } = await supabase
    .from("sessions")
    .update(fields(input))
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (data.length === 0) throw new SaveNotAppliedError();
}

/** 수업 시작: 그날 수업이 없으면 직전 수업 교재를 채워 만들고, 이미 있으면 그 수업을 돌려줘요. */
export async function startSession(
  classId: string,
  date: string,
): Promise<{ id: string; created: boolean }> {
  const book = await getPreviousBook(classId, date);
  const { data, error } = await supabase
    .from("sessions")
    .insert({ class_id: classId, date, ...(book ? bookFields(book) : {}) })
    .select("id")
    .single();
  if (!error) return { id: data.id, created: true };
  if ((error as { code?: unknown }).code !== "23505") throw error;
  const existing = await supabase
    .from("sessions")
    .select("id")
    .eq("class_id", classId)
    .eq("date", date)
    .maybeSingle();
  if (existing.error) throw existing.error;
  if (!existing.data) throw error;
  return { id: existing.data.id, created: false };
}

/** 수업 한 번의 반 명단(퇴원생 제외)과 학생별 메모. */
export async function listSessionNotes(
  sessionId: string,
  classId: string,
): Promise<RosterNote[]> {
  const [roster, notes] = await Promise.all([
    supabase
      .from("class_roster")
      .select("student_id, name")
      .eq("class_id", classId)
      .order("name"),
    supabase
      .from("lesson_notes")
      .select("student_id, note")
      .eq("session_id", sessionId),
  ]);
  if (roster.error) throw roster.error;
  if (notes.error) throw notes.error;
  const byStudent = new Map(notes.data.map((n) => [n.student_id, n.note]));
  return roster.data.flatMap((r) =>
    r.student_id === null
      ? []
      : [
          {
            studentId: r.student_id,
            name: r.name ?? "",
            note: byStudent.get(r.student_id) ?? null,
          },
        ],
  );
}

/** 학생 메모 저장(있으면 고치기). */
export async function saveLessonNote(
  sessionId: string,
  studentId: string,
  note: string | null,
): Promise<void> {
  const { data, error } = await supabase
    .from("lesson_notes")
    .upsert(
      { session_id: sessionId, student_id: studentId, note },
      { onConflict: "session_id,student_id" },
    )
    .select("session_id");
  if (error) throw error;
  if (data.length === 0) throw new SaveNotAppliedError();
}

/** 학생이 지금 속한 반의 그 달 수업(최신 순)과 그 학생 메모. */
export async function listStudentLessons(
  studentId: string,
  month: string,
): Promise<StudentLesson[]> {
  const members = await supabase
    .from("class_members")
    .select("class_id")
    .eq("student_id", studentId);
  if (members.error) throw members.error;
  const classIds = members.data.map((m) => m.class_id);
  if (classIds.length === 0) return [];

  const { from, to } = monthRange(month);
  const { data, error } = await supabase
    .from("sessions")
    .select(`${SESSION_COLUMNS}, classes(name), lesson_notes(note)`)
    .in("class_id", classIds)
    .eq("lesson_notes.student_id", studentId)
    .gte("date", from)
    .lt("date", to)
    .order("date", { ascending: false });
  if (error) throw error;
  return data.map((s) => ({
    session: parseSessionRow(s),
    className: s.classes?.name ?? "",
    note: s.lesson_notes[0]?.note ?? null,
  }));
}
