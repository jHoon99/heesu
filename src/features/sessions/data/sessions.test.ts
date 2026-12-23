import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabase } from "@/core/supabase/client";
import { SaveNotAppliedError } from "@/core/supabase/saveNotApplied";
import {
  listMonthSessions,
  listSessionNotes,
  saveLessonNote,
  startSession,
  updateSession,
} from "./sessions";

vi.mock("@/core/supabase/client", () => ({ supabase: { from: vi.fn() } }));
const from = vi.mocked(supabase.from);

type Result = { data: unknown; error: unknown };
type Call = { table: string; method: string; args: unknown[] };

/** 체인 메서드를 기록하고, await하면 표마다 정해 둔 결과를 차례로 돌려주는 가짜 쿼리. */
function mockTables(results: Record<string, Result[]>) {
  const calls: Call[] = [];
  const used: Record<string, number> = {};
  from.mockImplementation(((table: string) => {
    const list = results[table] ?? [];
    const i = used[table] ?? 0;
    used[table] = i + 1;
    const result = list[Math.min(i, list.length - 1)] ?? {
      data: [],
      error: null,
    };
    const proxy: unknown = new Proxy(
      {},
      {
        get(_t, prop: string) {
          if (prop === "then")
            return (ok: (r: Result) => unknown, no: (e: unknown) => unknown) =>
              Promise.resolve(result).then(ok, no);
          return (...args: unknown[]) => {
            calls.push({ table, method: prop, args });
            return proxy;
          };
        },
      },
    );
    return proxy;
  }) as unknown as typeof supabase.from);
  return calls;
}

const argsOf = (calls: Call[], method: string) =>
  calls.filter((c) => c.method === method).map((c) => c.args);

beforeEach(() => {
  from.mockReset();
});

describe("startSession", () => {
  it("fills the book from the class's previous session and reports created", async () => {
    const calls = mockTables({
      sessions: [
        {
          data: {
            book_word: "단어장",
            book_grammar: null,
            book_reading: "독해",
          },
          error: null,
        },
        { data: { id: "s1" }, error: null },
      ],
    });
    await expect(startSession("c1", "2026-11-02")).resolves.toEqual({
      id: "s1",
      created: true,
    });
    expect(argsOf(calls, "lt")).toEqual([["date", "2026-11-02"]]);
    expect(argsOf(calls, "insert")).toEqual([
      [
        {
          class_id: "c1",
          date: "2026-11-02",
          book_word: "단어장",
          book_grammar: null,
          book_reading: "독해",
        },
      ],
    ]);
  });

  it("inserts without a book when there is no earlier session", async () => {
    const calls = mockTables({
      sessions: [
        { data: null, error: null },
        { data: { id: "s1" }, error: null },
      ],
    });
    await startSession("c1", "2026-11-02");
    expect(argsOf(calls, "insert")).toEqual([
      [{ class_id: "c1", date: "2026-11-02" }],
    ]);
  });

  it("returns the existing session on a unique violation", async () => {
    const calls = mockTables({
      sessions: [
        { data: null, error: null },
        { data: null, error: { code: "23505" } },
        { data: { id: "old" }, error: null },
      ],
    });
    await expect(startSession("c1", "2026-11-02")).resolves.toEqual({
      id: "old",
      created: false,
    });
    expect(argsOf(calls, "eq").slice(-2)).toEqual([
      ["class_id", "c1"],
      ["date", "2026-11-02"],
    ]);
  });

  it("rethrows other errors and a duplicate that cannot be found", async () => {
    const other = { code: "42501" };
    mockTables({
      sessions: [
        { data: null, error: null },
        { data: null, error: other },
      ],
    });
    await expect(startSession("c1", "2026-11-02")).rejects.toBe(other);

    const dup = { code: "23505" };
    mockTables({
      sessions: [
        { data: null, error: null },
        { data: null, error: dup },
        { data: null, error: null },
      ],
    });
    await expect(startSession("c1", "2026-11-02")).rejects.toBe(dup);
  });
});

describe("updateSession", () => {
  const input = {
    date: "2026-11-02",
    book: { word: "단어장", grammar: null, reading: null },
    content: { word: null, grammar: "시제", reading: null },
    homework: { word: "day 1-3", grammar: "p.10", reading: null },
    parentComment: "코멘트",
  };

  it("sends only the granted columns and throws when 0 rows change", async () => {
    const calls = mockTables({ sessions: [{ data: [], error: null }] });
    await expect(updateSession("s1", input)).rejects.toBeInstanceOf(
      SaveNotAppliedError,
    );
    expect(argsOf(calls, "update")[0]![0]).toEqual({
      date: "2026-11-02",
      book_word: "단어장",
      book_grammar: null,
      book_reading: null,
      content_word: null,
      content_grammar: "시제",
      content_reading: null,
      homework_word: "day 1-3",
      homework_grammar: "p.10",
      homework_reading: null,
      parent_comment: "코멘트",
    });
    expect(argsOf(calls, "eq")).toEqual([["id", "s1"]]);
    expect(argsOf(calls, "select")).toEqual([["id"]]);
  });

  it("resolves when a row changed", async () => {
    mockTables({ sessions: [{ data: [{ id: "s1" }], error: null }] });
    await expect(updateSession("s1", input)).resolves.toBeUndefined();
  });
});

describe("listMonthSessions", () => {
  it("asks for the month's range in date order and parses the rows", async () => {
    const calls = mockTables({
      sessions: [
        {
          data: [
            {
              id: "s1",
              class_id: "c1",
              date: "2026-12-03",
              book_word: "단어장",
              homework_grammar: "p.10",
              parent_comment: null,
            },
          ],
          error: null,
        },
      ],
    });
    const rows = await listMonthSessions("2026-12");
    expect(argsOf(calls, "gte")).toEqual([["date", "2026-12-01"]]);
    expect(argsOf(calls, "lt")).toEqual([["date", "2027-01-01"]]);
    expect(rows[0]).toMatchObject({
      id: "s1",
      classId: "c1",
      book: { word: "단어장", grammar: null, reading: null },
      homework: { word: null, grammar: "p.10", reading: null },
      parentComment: null,
    });
  });
});

describe("lesson notes", () => {
  it("lists the roster with each student's note", async () => {
    mockTables({
      class_roster: [
        {
          data: [
            { student_id: "a", name: "가" },
            { student_id: "b", name: "나" },
          ],
          error: null,
        },
      ],
      lesson_notes: [
        { data: [{ student_id: "b", note: "메모" }], error: null },
      ],
    });
    await expect(listSessionNotes("s1", "c1")).resolves.toEqual([
      { studentId: "a", name: "가", note: null },
      { studentId: "b", name: "나", note: "메모" },
    ]);
  });

  it("upserts one note and throws when nothing was saved", async () => {
    const calls = mockTables({ lesson_notes: [{ data: [], error: null }] });
    await expect(saveLessonNote("s1", "a", "메모")).rejects.toBeInstanceOf(
      SaveNotAppliedError,
    );
    expect(argsOf(calls, "upsert")[0]).toEqual([
      { session_id: "s1", student_id: "a", note: "메모" },
      { onConflict: "session_id,student_id" },
    ]);
  });
});
