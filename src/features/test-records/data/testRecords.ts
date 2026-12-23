import { supabase } from "@/core/supabase/client";
import { SaveNotAppliedError } from "@/core/supabase/saveNotApplied";
import {
  parseKind,
  type BatchHead,
  type BatchRow,
  type ClassTestRow,
  type RowToSave,
  type TestResult,
} from "../model/testRecords";

const COLUMNS = "id, student_id, taken_on, kind, title, score, memo";
/** 반 하나의 목록에서 읽는 최대 줄 수(학생 수 × 테스트 수). */
const CLASS_ROW_LIMIT = 2000;

type Row = {
  id: string;
  student_id: string;
  taken_on: string;
  kind: string;
  title: string;
  score: number;
  memo: string | null;
};

const toRow = (r: Row): ClassTestRow => ({
  id: r.id,
  studentId: r.student_id,
  takenOn: r.taken_on,
  kind: parseKind(r.kind) ?? "word",
  title: r.title,
  score: r.score,
  memo: r.memo,
});

export async function listTestResults(
  studentId: string,
): Promise<TestResult[]> {
  const { data, error } = await supabase
    .from("test_results")
    .select(COLUMNS)
    .eq("student_id", studentId)
    .order("taken_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(toRow);
}

export async function listClassTests(classId: string): Promise<ClassTestRow[]> {
  const { data, error } = await supabase
    .from("test_results")
    .select(COLUMNS)
    .eq("class_id", classId)
    .order("taken_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(CLASS_ROW_LIMIT);
  if (error) throw error;
  return data.map(toRow);
}

/** 반 학생 전원 + 이 묶음에 저장된 점수. 반을 나간 학생의 저장된 줄도 남겨 보여 줘요. */
export async function getBatch(
  classId: string,
  head: BatchHead | null,
): Promise<BatchRow[]> {
  const [roster, saved] = await Promise.all([
    // class_roster는 퇴원생을 이미 뺀 보기예요.
    supabase
      .from("class_roster")
      .select("student_id, name")
      .eq("class_id", classId),
    head
      ? supabase
          .from("test_results")
          .select("id, student_id, score, memo, students(name)")
          .eq("class_id", classId)
          .eq("taken_on", head.takenOn)
          .eq("kind", head.kind)
          .eq("title", head.title)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (roster.error) throw roster.error;
  if (saved.error) throw saved.error;
  const savedBy = new Map(saved.data.map((r) => [r.student_id, r]));
  const rows = new Map<string, BatchRow>();
  for (const m of roster.data) {
    if (m.student_id === null || m.name === null) continue;
    rows.set(m.student_id, {
      studentId: m.student_id,
      name: m.name,
      id: null,
      score: null,
      memo: null,
    });
  }
  for (const r of savedBy.values()) {
    rows.set(r.student_id, {
      studentId: r.student_id,
      name: rows.get(r.student_id)?.name ?? r.students?.name ?? "",
      id: r.id,
      score: r.score,
      memo: r.memo,
    });
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

/** 점수 있는 줄을 한 번에 저장(id 기준 upsert)하고, 점수를 비운 줄은 지워요. */
export async function saveBatch(input: {
  classId: string;
  head: BatchHead;
  save: RowToSave[];
  removeIds: string[];
}): Promise<void> {
  const payload = input.save.map((r) => ({
    id: r.id ?? crypto.randomUUID(),
    class_id: input.classId,
    student_id: r.studentId,
    taken_on: input.head.takenOn,
    kind: input.head.kind,
    title: input.head.title,
    score: r.score,
    memo: r.memo,
  }));
  const { data, error } = await supabase
    .from("test_results")
    .upsert(payload, { onConflict: "id" })
    .select("id");
  if (error) throw error;
  if (data.length !== payload.length) throw new SaveNotAppliedError();
  if (input.removeIds.length > 0) await deleteTestResults(input.removeIds);
}

export async function deleteTestResults(ids: string[]): Promise<void> {
  const { data, error } = await supabase
    .from("test_results")
    .delete()
    .in("id", ids)
    .select("id");
  if (error) throw error;
  if (data.length === 0) throw new SaveNotAppliedError();
}
