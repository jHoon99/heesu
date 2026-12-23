import { describe, expect, it } from "vitest";
import {
  EMPTY_GRADES,
  formatSubmittedAt,
  nextAttempt,
  normalizeGrades,
  patchRow,
  phrasesFor,
  wordLabel,
  type Grid,
  type Phrase,
} from "./grid";

describe("normalizeGrades", () => {
  it("gives a pass the first attempt and strips the attempt otherwise", () => {
    expect(normalizeGrades({ ...EMPTY_GRADES, word: "pass" }).wordAttempt).toBe(
      1,
    );
    expect(
      normalizeGrades({ ...EMPTY_GRADES, word: "pass", wordAttempt: 3 })
        .wordAttempt,
    ).toBe(3);
    expect(
      normalizeGrades({ ...EMPTY_GRADES, word: "fail", wordAttempt: 3 })
        .wordAttempt,
    ).toBeNull();
    expect(
      normalizeGrades({ ...EMPTY_GRADES, wordAttempt: 2 }).wordAttempt,
    ).toBeNull();
  });

  it("drops a description left without a grade", () => {
    const g = normalizeGrades({
      ...EMPTY_GRADES,
      homeworkText: "글",
      attitudeGrade: "A",
      attitudeText: "글",
    });
    expect(g.homeworkText).toBeNull();
    expect(g.attitudeText).toBe("글");
  });
});

describe("word helpers", () => {
  it("cycles attempts 1→2→…→5→1", () => {
    expect(nextAttempt(null)).toBe(2);
    expect(nextAttempt(4)).toBe(5);
    expect(nextAttempt(5)).toBe(1);
  });

  it('reads like "1차 통과"', () => {
    expect(wordLabel({ word: "pass", wordAttempt: 1 })).toBe("1차 통과");
    expect(wordLabel({ word: "pass", wordAttempt: null })).toBe("1차 통과");
    expect(wordLabel({ word: "fail", wordAttempt: null })).toBe("미통과");
    expect(wordLabel({ word: null, wordAttempt: null })).toBeNull();
  });
});

describe("phrasesFor", () => {
  const phrase = (i: number, over: Partial<Phrase> = {}): Phrase => ({
    id: `p${i}`,
    kind: "homework",
    grade: "B",
    text: `문구 ${i}`,
    ...over,
  });

  it("keeps the kind and grade, first ten in the given (recent-first) order", () => {
    const all = [
      phrase(0, { kind: "attitude" }),
      phrase(1, { grade: "A" }),
      ...Array.from({ length: 12 }, (_, i) => phrase(i + 2)),
    ];
    const list = phrasesFor(all, "homework", "B");
    expect(list).toHaveLength(10);
    expect(list[0]?.id).toBe("p2");
    expect(phrasesFor(all, "homework", null)).toEqual([]);
  });
});

describe("patchRow", () => {
  it("changes only that student's row", () => {
    const row = (studentId: string) => ({
      studentId,
      name: studentId,
      grade: "중1",
      att: "none" as const,
      grades: EMPTY_GRADES,
      note: null,
      submittedAt: null,
    });
    const grid = { rows: [row("a"), row("b")] } as Grid;
    const next = patchRow(grid, "b", { att: "late" });
    expect(next.rows.map((r) => r.att)).toEqual(["none", "late"]);
    expect(next.rows[0]).toBe(grid.rows[0]);
  });
});

describe("formatSubmittedAt", () => {
  it("shows Seoul time", () => {
    expect(formatSubmittedAt("2026-11-04T06:30:00Z")).toBe("11/4 15:30");
  });
});
