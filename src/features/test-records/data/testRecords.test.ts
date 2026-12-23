import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabase } from "@/core/supabase/client";
import { SaveNotAppliedError } from "@/core/supabase/saveNotApplied";
import { getBatch, saveBatch } from "./testRecords";

vi.mock("@/core/supabase/client", () => ({ supabase: { from: vi.fn() } }));
const from = vi.mocked(supabase.from);

type Result = { data: unknown; error: unknown };
type Call = { table: string; method: string; args: unknown[] };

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

const head = { takenOn: "2026-12-21", kind: "word", title: "Day 12" } as const;

beforeEach(() => {
  from.mockReset();
});

describe("getBatch", () => {
  it("lists the roster by name with saved scores, keeping a saved row of a student who left the class", async () => {
    const calls = mockTables({
      class_roster: [
        {
          data: [
            { student_id: "b", name: "나" },
            { student_id: "a", name: "가" },
          ],
          error: null,
        },
      ],
      test_results: [
        {
          data: [
            {
              id: "ra",
              student_id: "a",
              score: 80,
              memo: null,
              students: { name: "가" },
            },
            {
              id: "rz",
              student_id: "z",
              score: 60,
              memo: "메모",
              students: { name: "하" },
            },
          ],
          error: null,
        },
      ],
    });
    await expect(getBatch("c1", head)).resolves.toEqual([
      { studentId: "a", name: "가", id: "ra", score: 80, memo: null },
      { studentId: "b", name: "나", id: null, score: null, memo: null },
      { studentId: "z", name: "하", id: "rz", score: 60, memo: "메모" },
    ]);
    expect(
      calls.filter((c) => c.table === "test_results" && c.method === "eq"),
    ).toEqual([
      { table: "test_results", method: "eq", args: ["class_id", "c1"] },
      { table: "test_results", method: "eq", args: ["taken_on", "2026-12-21"] },
      { table: "test_results", method: "eq", args: ["kind", "word"] },
      { table: "test_results", method: "eq", args: ["title", "Day 12"] },
    ]);
  });

  it("reads only the roster for a new test", async () => {
    mockTables({
      class_roster: [{ data: [{ student_id: "a", name: "가" }], error: null }],
    });
    await getBatch("c1", null);
    expect(from).toHaveBeenCalledTimes(1);
  });
});

describe("saveBatch", () => {
  it("upserts every scored row by id in one request, then deletes the cleared rows", async () => {
    const calls = mockTables({
      test_results: [
        { data: [{ id: "ra" }, { id: "new" }], error: null },
        { data: [{ id: "rb" }], error: null },
      ],
    });
    await saveBatch({
      classId: "c1",
      head,
      save: [
        { id: "ra", studentId: "a", score: 95, memo: "잘함" },
        { id: null, studentId: "c", score: 100, memo: null },
      ],
      removeIds: ["rb"],
    });
    const upsert = calls.find((c) => c.method === "upsert");
    const rows = upsert?.args[0] as Record<string, unknown>[];
    expect(upsert?.args[1]).toEqual({ onConflict: "id" });
    expect(rows[0]).toEqual({
      id: "ra",
      class_id: "c1",
      student_id: "a",
      taken_on: "2026-12-21",
      kind: "word",
      title: "Day 12",
      score: 95,
      memo: "잘함",
    });
    expect(rows[1]?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls.find((c) => c.method === "in")?.args).toEqual(["id", ["rb"]]);
  });

  it("throws when fewer rows were saved than sent, and passes the DB error on", async () => {
    const row = { id: "ra", studentId: "a", score: 1, memo: null };
    mockTables({ test_results: [{ data: [], error: null }] });
    await expect(
      saveBatch({ classId: "c1", head, save: [row], removeIds: [] }),
    ).rejects.toBeInstanceOf(SaveNotAppliedError);
    const error = { code: "23505" };
    mockTables({ test_results: [{ data: null, error }] });
    await expect(
      saveBatch({ classId: "c1", head, save: [row], removeIds: [] }),
    ).rejects.toBe(error);
  });
});
