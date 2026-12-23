import { describe, expect, it } from "vitest";
import {
  average,
  batchHeadSchema,
  batchPath,
  groupBatches,
  MEMO_ONLY_MESSAGE,
  NO_SCORE_MESSAGE,
  parseBatchHead,
  parseScore,
  planSave,
  SCORE_MESSAGE,
  type BatchRow,
  type ClassTestRow,
} from "./testRecords";

const row = (over: Partial<ClassTestRow>): ClassTestRow => ({
  id: "r",
  studentId: "a",
  takenOn: "2026-12-21",
  kind: "word",
  title: "Day 12",
  score: 80,
  memo: null,
  ...over,
});

describe("average", () => {
  it("skips blank scores and rounds to one decimal", () => {
    expect(average([80, null, 85, 90])).toBe(85);
    expect(average([70, 75, 76])).toBe(73.7);
    expect(average([null])).toBeNull();
    expect(average([])).toBeNull();
    expect(average([0])).toBe(0);
  });
});

describe("groupBatches", () => {
  it("groups by date, kind and title, newest first, with count and average", () => {
    expect(
      groupBatches([
        row({ id: "1", score: 80 }),
        row({ id: "2", studentId: "b", score: 90 }),
        row({ id: "3", kind: "mock", title: "Day 12", score: 50 }),
        row({ id: "4", takenOn: "2026-12-23", title: "Day 13", score: 100 }),
      ]),
    ).toEqual([
      {
        takenOn: "2026-12-23",
        kind: "word",
        title: "Day 13",
        count: 1,
        average: 100,
      },
      {
        takenOn: "2026-12-21",
        kind: "word",
        title: "Day 12",
        count: 2,
        average: 85,
      },
      {
        takenOn: "2026-12-21",
        kind: "mock",
        title: "Day 12",
        count: 1,
        average: 50,
      },
    ]);
  });
});

describe("batch address", () => {
  it("round-trips a head through the query string", () => {
    const head = {
      takenOn: "2026-12-21",
      kind: "mock",
      title: "12월 모의 & 듣기",
    } as const;
    const path = batchPath("c1", head);
    const q = new URLSearchParams(path.split("?")[1]);
    expect(q.get("class")).toBe("c1");
    expect(parseBatchHead(q)).toEqual(head);
    expect(batchPath("c1")).toBe("/admin/tests/edit?class=c1");
  });
  it("treats a missing or broken head as a new test", () => {
    expect(parseBatchHead(new URLSearchParams("class=c1"))).toBeNull();
    expect(
      parseBatchHead(new URLSearchParams("date=2026-12-21&kind=quiz&title=x")),
    ).toBeNull();
    expect(
      parseBatchHead(new URLSearchParams("date=12/21&kind=word&title=x")),
    ).toBeNull();
  });
});

describe("parseScore / batchHeadSchema", () => {
  it("accepts 0 to 100 integers and blank", () => {
    expect(parseScore("")).toBeNull();
    expect(parseScore(" 85 ")).toBe(85);
    expect(parseScore("0")).toBe(0);
    expect(parseScore("100")).toBe(100);
    for (const bad of ["101", "-1", "8.5", "a", "1000"])
      expect(parseScore(bad)).toBe("invalid");
  });
  it("needs a date, a kind and a 1-40 character title", () => {
    const ok = { takenOn: "2026-12-21", kind: "reading", title: " Day 1 " };
    expect(batchHeadSchema.parse(ok).title).toBe("Day 1");
    expect(
      batchHeadSchema.safeParse({ ...ok, title: " " }).error?.issues[0]
        ?.message,
    ).toBe("테스트명을 1~40자로 입력해 주세요.");
    expect(batchHeadSchema.safeParse({ ...ok, kind: "quiz" }).success).toBe(
      false,
    );
    expect(batchHeadSchema.safeParse({ ...ok, takenOn: "" }).success).toBe(
      false,
    );
  });
});

describe("planSave", () => {
  const rows: BatchRow[] = [
    { studentId: "a", name: "가", id: "ra", score: 80, memo: null },
    { studentId: "b", name: "나", id: "rb", score: 70, memo: null },
    { studentId: "c", name: "다", id: null, score: null, memo: null },
  ];

  it("saves rows with a score and removes saved rows whose score was cleared", () => {
    expect(
      planSave(rows, {
        a: { score: "95", memo: " 잘함 " },
        b: { score: "", memo: "" },
        c: { score: "", memo: "" },
      }),
    ).toEqual({
      ok: true,
      save: [{ id: "ra", studentId: "a", score: 95, memo: "잘함" }],
      removeIds: ["rb"],
    });
  });

  it("points at the student whose score is wrong or who has only a memo", () => {
    expect(
      planSave(rows, {
        a: { score: "120", memo: "" },
        b: { score: "", memo: "결석" },
        c: { score: "50", memo: "" },
      }),
    ).toEqual({
      ok: false,
      errors: { a: SCORE_MESSAGE, b: MEMO_ONLY_MESSAGE },
      message: SCORE_MESSAGE,
    });
  });

  it("asks for at least one score", () => {
    expect(planSave(rows, {})).toEqual({
      ok: false,
      errors: {},
      message: NO_SCORE_MESSAGE,
    });
  });
});
