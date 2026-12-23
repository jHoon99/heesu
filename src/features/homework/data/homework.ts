import { supabase } from "@/core/supabase/client";
import { toLocalDateKey } from "@/features/sessions";
import { SaveNotAppliedError } from "@/core/supabase/saveNotApplied";
import {
  buildHomeworkItems,
  HOMEWORK_SESSION_LIMIT,
  type HomeworkCheckRow,
  type HomeworkItem,
  type HomeworkSessionRow,
} from "../model/homework";

const SESSION_SELECT =
  "id, class_id, date, homework_word, homework_grammar, homework_reading, classes(name)";

export async function listMyHomework(
  studentId: string,
  today: string,
): Promise<HomeworkItem[]> {
  const sessionsRes = await supabase
    .from("sessions")
    .select(SESSION_SELECT)
    .or(
      "homework_word.not.is.null,homework_grammar.not.is.null,homework_reading.not.is.null",
    )
    .lte("date", today)
    .order("date", { ascending: false })
    .limit(HOMEWORK_SESSION_LIMIT);
  if (sessionsRes.error) throw sessionsRes.error;
  const sessions: HomeworkSessionRow[] = sessionsRes.data ?? [];

  const checksRes = await supabase
    .from("homework_checks")
    .select("session_id, submitted_at")
    .eq("student_id", studentId);
  if (checksRes.error) throw checksRes.error;
  const checks: HomeworkCheckRow[] = checksRes.data ?? [];

  const membersRes = await supabase
    .from("class_members")
    .select("class_id, created_at")
    .eq("student_id", studentId);
  if (membersRes.error) throw membersRes.error;
  const joinedOn = new Map<string, string>();
  for (const m of membersRes.data ?? []) {
    joinedOn.set(m.class_id, toLocalDateKey(new Date(m.created_at)));
  }
  return buildHomeworkItems(sessions, checks, today, joinedOn);
}

export async function submitHomework(sessionId: string): Promise<string> {
  const { data, error } = await supabase.rpc("submit_homework", {
    p_session_id: sessionId,
  });
  if (error) throw error;
  if (typeof data !== "string") throw new SaveNotAppliedError();
  return data;
}
