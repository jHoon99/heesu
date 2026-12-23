import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabase } from "@/core/supabase/client";
import { SaveNotAppliedError } from "@/core/supabase/saveNotApplied";
import { EMPTY_GRADES } from "../model/grid";
import {
  deletePhrase,
  getDayProgress,
  getGrid,
  listStudentRecords,
  saveGrades,
  setAttendance,
} from "./attendance";

vi.mock("@/core/supabase/client", () => ({ supabase: { from: vi.fn() } }));

const from = vi.mocked(supabase.from);

type Call = { table: string; method: string; args: unknown[] };

/** 체인 메서드를 기록하고, await하면 표마다 정해 둔 결과를 돌려주는 가짜 쿼리. */
function mockTables(results: Record<string, unknown>) {
  const calls: Call[] = [];
  from.mockImplementation(((table: string) => {
    const builder: Record<string, unknown> = {};
    for (const method of [
      "select",
      "eq",
      "neq",
      "in",
      "order",
      "limit",
      "upsert",
      "delete",
      "gte",
      "lt",
      "maybeSingle",
    ]) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return builder;
      };
    }
    builder.then = (resolve: (v: unknown) => unknown) =>
      resolve(results[table] ?? { data: [], error: null });
    calls.push({ table, method: "from", args: [] });
    return builder;
  }) as unknown as typeof supabase.from);
  return calls;
}

const writes = (calls: Call[]) => calls.filter((c) => c.method !== "from");

describe("setAttendance / saveGrades", () => {
  beforeEach(() => {
    from.mockReset();
  });

  it("upserts exactly the key columns and status", async () => {
    const calls = mockTables({
      attendance: { data: [{ session_id: "s1" }], error: null },
    });
    await setAttendance("s1", "u1", "late");
    expect(writes(calls)).toEqual([
      {
        table: "attendance",
        method: "upsert",
        args: [
          { session_id: "s1", student_id: "u1", status: "late" },
          { onConflict: "session_id,student_id" },
        ],
      },
      { table: "attendance", method: "select", args: ["session_id"] },
    ]);
  });

  it("saves the whole grade row, dropping what the DB would refuse", async () => {
    const calls = mockTables({
      homework_grades: { data: [{ session_id: "s1" }], error: null },
    });
    await saveGrades("s1", "u1", {
      ...EMPTY_GRADES,
      word: "pass",
      grammar: "tri",
      // 등급 없이 남은 설명과 미통과의 차수는 보내지 않아요.
      homeworkText: "남은 글",
      attitudeGrade: "A",
      attitudeText: "집중 좋았습니다.",
    });
    expect(writes(calls)[0]).toEqual({
      table: "homework_grades",
      method: "upsert",
      args: [
        {
          session_id: "s1",
          student_id: "u1",
          word: "pass",
          word_attempt: 1,
          grammar: "tri",
          reading: null,
          exam: null,
          homework_grade: null,
          homework_text: null,
          attitude_grade: "A",
          attitude_text: "집중 좋았습니다.",
        },
        { onConflict: "session_id,student_id" },
      ],
    });
  });

  it("throws SaveNotAppliedError on 0 rows", async () => {
    mockTables({
      attendance: { data: [], error: null },
      homework_grades: { data: [], error: null },
      grade_phrases: { data: [], error: null },
    });
    await expect(setAttendance("s1", "u1", "late")).rejects.toBeInstanceOf(
      SaveNotAppliedError,
    );
    await expect(saveGrades("s1", "u1", EMPTY_GRADES)).rejects.toBeInstanceOf(
      SaveNotAppliedError,
    );
    await expect(deletePhrase("p1")).rejects.toBeInstanceOf(
      SaveNotAppliedError,
    );
  });

  it("throws the supabase error", async () => {
    const error = { code: "42501" };
    mockTables({ homework_grades: { data: null, error } });
    await expect(saveGrades("s1", "u1", EMPTY_GRADES)).rejects.toBe(error);
  });
});

describe("getGrid", () => {
  beforeEach(() => {
    from.mockReset();
  });

  it("returns null when the session is gone", async () => {
    const calls = mockTables({ sessions: { data: null, error: null } });
    await expect(getGrid("s1")).resolves.toBeNull();
    expect(calls.filter((c) => c.method === "from")).toHaveLength(1);
  });

  it("builds one row per active member, by name, with defaults for missing rows", async () => {
    mockTables({
      sessions: {
        data: {
          id: "s1",
          class_id: "c1",
          date: "2026-12-23",
          homework_word: "day 1-3",
          parent_comment: "코멘트",
          classes: { name: "중등 A" },
        },
        error: null,
      },
      class_roster: {
        data: [
          { student_id: "b", name: "나", grade: "중2", status: "active" },
          { student_id: "a", name: "가", grade: "중1", status: "active" },
          { student_id: "p", name: "다", grade: "중1", status: "paused" },
        ],
        error: null,
      },
      attendance: {
        data: [{ session_id: "s1", student_id: "a", status: "late" }],
        error: null,
      },
      homework_grades: {
        data: [
          {
            session_id: "s1",
            student_id: "a",
            word: "pass",
            word_attempt: 2,
            grammar: "o",
            reading: null,
            exam: null,
            homework_grade: "B",
            homework_text: "어순체화 암기",
            attitude_grade: null,
            attitude_text: null,
          },
        ],
        error: null,
      },
      lesson_notes: { data: [{ student_id: "b", note: "메모" }], error: null },
      homework_checks: {
        data: [{ student_id: "a", submitted_at: "2026-12-23T06:30:00Z" }],
        error: null,
      },
    });
    const grid = await getGrid("s1");
    expect(grid?.className).toBe("중등 A");
    expect(grid?.session.homework.word).toBe("day 1-3");
    expect(grid?.rows).toEqual([
      {
        studentId: "a",
        name: "가",
        grade: "중1",
        att: "late",
        grades: {
          ...EMPTY_GRADES,
          word: "pass",
          wordAttempt: 2,
          grammar: "o",
          homeworkGrade: "B",
          homeworkText: "어순체화 암기",
        },
        note: null,
        submittedAt: "2026-12-23T06:30:00Z",
      },
      {
        studentId: "b",
        name: "나",
        grade: "중2",
        att: "none",
        grades: EMPTY_GRADES,
        note: "메모",
        submittedAt: null,
      },
    ]);
  });
});

describe("getDayProgress", () => {
  beforeEach(() => {
    from.mockReset();
  });

  it("returns an empty map without further requests when no session is on that date", async () => {
    const calls = mockTables({ sessions: { data: [], error: null } });
    expect(await getDayProgress("2026-11-04")).toEqual({});
    expect(new Set(calls.map((c) => c.table))).toEqual(new Set(["sessions"]));
  });

  it("counts only active members with a non-none attendance, per class", async () => {
    const calls = mockTables({
      sessions: {
        data: [
          { id: "s1", class_id: "c1" },
          { id: "s2", class_id: "c2" },
        ],
        error: null,
      },
      class_roster: {
        data: [
          { class_id: "c1", student_id: "u1", status: "active" },
          { class_id: "c1", student_id: "u2", status: "active" },
          { class_id: "c1", student_id: "u3", status: "left" },
          { class_id: "c2", student_id: "u4", status: "active" },
        ],
        error: null,
      },
      attendance: {
        data: [
          { session_id: "s1", student_id: "u1", status: "present" },
          { session_id: "s1", student_id: "u3", status: "present" },
          { session_id: "s2", student_id: "u1", status: "late" },
        ],
        error: null,
      },
    });
    expect(await getDayProgress("2026-11-04")).toEqual({
      c1: { sessionId: "s1", entered: 1, total: 2 },
      c2: { sessionId: "s2", entered: 0, total: 1 },
    });
    expect(calls).toContainEqual({
      table: "sessions",
      method: "eq",
      args: ["date", "2026-11-04"],
    });
    expect(calls).toContainEqual({
      table: "attendance",
      method: "neq",
      args: ["status", "none"],
    });
  });

  it("throws the supabase error", async () => {
    const err = { code: "42501", message: "권한이 없어요." };
    mockTables({ sessions: { data: null, error: err } });
    await expect(getDayProgress("2026-11-04")).rejects.toBe(err);
  });
});

describe("listStudentRecords", () => {
  beforeEach(() => {
    from.mockReset();
  });

  it("returns [] without querying sessions when the student has no class", async () => {
    const calls = mockTables({ class_members: { data: [], error: null } });
    await expect(listStudentRecords("u1", "2026-12")).resolves.toEqual([]);
    expect(calls.some((c) => c.table === "sessions")).toBe(false);
  });

  it("lists that month's sessions with the student's attendance and grades", async () => {
    const calls = mockTables({
      class_members: {
        data: [{ class_id: "c1", classes: { name: "중등 A" } }],
        error: null,
      },
      sessions: {
        data: [
          { id: "s2", class_id: "c1", date: "2026-12-23" },
          { id: "s1", class_id: "c1", date: "2026-12-21" },
        ],
        error: null,
      },
      attendance: {
        data: [{ session_id: "s2", student_id: "u1", status: "present" }],
        error: null,
      },
      homework_grades: {
        data: [
          {
            session_id: "s2",
            student_id: "u1",
            word: "fail",
            word_attempt: null,
            grammar: "x",
            reading: null,
            exam: null,
            homework_grade: "C",
            homework_text: null,
            attitude_grade: null,
            attitude_text: null,
          },
        ],
        error: null,
      },
      homework_checks: {
        data: [{ session_id: "s1", submitted_at: "2026-12-21T06:00:00Z" }],
        error: null,
      },
    });
    const rows = await listStudentRecords("u1", "2026-12");
    expect(
      calls.filter((c) => c.table === "sessions" && c.method !== "from"),
    ).toEqual(
      expect.arrayContaining([
        { table: "sessions", method: "gte", args: ["date", "2026-12-01"] },
        { table: "sessions", method: "lt", args: ["date", "2027-01-01"] },
      ]),
    );
    expect(rows).toEqual([
      {
        sessionId: "s2",
        date: "2026-12-23",
        className: "중등 A",
        att: "present",
        grades: {
          ...EMPTY_GRADES,
          word: "fail",
          grammar: "x",
          homeworkGrade: "C",
        },
        submittedAt: null,
      },
      {
        sessionId: "s1",
        date: "2026-12-21",
        className: "중등 A",
        att: "none",
        grades: EMPTY_GRADES,
        submittedAt: "2026-12-21T06:00:00Z",
      },
    ]);
  });

  it("throws the supabase error from any step", async () => {
    const error = { code: "42501" };
    mockTables({ class_members: { data: null, error } });
    await expect(listStudentRecords("u1", "2026-12")).rejects.toBe(error);
  });
});
