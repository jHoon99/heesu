import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClassSummary } from "@/features/classes";
import { EMPTY_GRADES, type Grid } from "../model/grid";
import { AttendanceScreen } from "./AttendanceScreen";

const replace = vi.fn();
const router = { push: vi.fn(), replace };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => search,
}));

const show = vi.fn();
vi.mock("@/design-system", async (orig) => ({
  ...(await orig<typeof import("@/design-system")>()),
  useToast: () => ({ show, dismiss: vi.fn() }),
}));

const mk = (id: string, name: string): ClassSummary => ({
  id,
  name,
  level: "middle",
  schedule: [
    { day: 2, start: "17:00", end: "19:00" },
    { day: 4, start: "17:00", end: "19:00" },
  ],
  scheduleInvalid: false,
  capacity: null,
  memberCount: 3,
});
let classList: ClassSummary[] = [];
vi.mock("@/features/classes", async (orig) => ({
  ...(await orig<typeof import("@/features/classes")>()),
  useClasses: () => ({ data: classList, isPending: false, isError: false }),
}));

const none = { word: null, grammar: null, reading: null };
const session = (id: string, date: string) => ({
  id,
  classId: "a1",
  date,
  book: none,
  content: none,
  homework: { word: "day15-17", grammar: null, reading: null },
  parentComment: "반 전체 코멘트",
});

const startMutate = vi.fn();
let startPending = false;
let sessionList = [session("s1", "2026-11-03")];
vi.mock("@/features/sessions", async (orig) => ({
  ...(await orig<typeof import("@/features/sessions")>()),
  useStartSession: () => ({ mutate: startMutate, isPending: startPending }),
  useClassSessions: () => ({
    data: sessionList,
    isPending: false,
    isError: false,
  }),
}));

vi.mock("@/features/site-content", async (orig) => ({
  ...(await orig<typeof import("@/features/site-content")>()),
  useSiteContent: () => ({
    content: { legal: { academyName: "희수영어", noticeGreeting: null } },
  }),
  useSaveSiteContent: () => ({ mutate: saveSite }),
}));

let gridData: Grid | null | undefined;
const rowMutate = vi.fn();
const saveSite = vi.fn();
const deletePhrase = vi.fn();
const gridFor = vi.fn();
vi.mock("../state/useGrid", async (orig) => ({
  ...(await orig<typeof import("../state/useGrid")>()),
  useGrid: (id: string | null) => {
    gridFor(id);
    return {
      data: gridData,
      isPending: gridData === undefined,
      isFetchedAfterMount: gridData !== undefined,
      isError: false,
    };
  },
  useSaveRow: () => ({ mutate: rowMutate }),
  usePhrases: () => ({
    data: [
      { id: "p1", kind: "homework", grade: "B", text: "어순체화 암기" },
      { id: "p2", kind: "homework", grade: "A", text: "꼼꼼히 해 왔어요" },
    ],
  }),
  useDeletePhrase: () => ({ mutate: deletePhrase }),
}));

const row = (over: Partial<Grid["rows"][number]> = {}) => ({
  studentId: "u1",
  name: "김하늘",
  grade: "중1",
  att: "none" as const,
  grades: EMPTY_GRADES,
  note: null,
  submittedAt: null,
  ...over,
});

function setup() {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <AttendanceScreen />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe("AttendanceScreen", () => {
  beforeEach(() => {
    for (const m of [
      replace,
      show,
      startMutate,
      rowMutate,
      saveSite,
      deletePhrase,
      gridFor,
    ])
      m.mockReset();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-05T10:00:00+09:00")); // 목요일
    classList = [mk("a1", "중등 A"), mk("b2", "고등 B")];
    search = new URLSearchParams("class=a1");
    startPending = false;
    sessionList = [session("s1", "2026-11-03")];
    gridData = {
      session: session("s1", "2026-11-03"),
      className: "중등 A",
      rows: [row()],
    };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves the owner's first line of the notice on blur", async () => {
    const user = setup();
    const field = screen.getByLabelText("안내문 첫 줄");
    expect(field).toHaveAttribute("placeholder", "안녕하세요, 희수영어입니다.");
    await user.type(field, " 안녕하세요, 희수영어 원장입니다. ");
    await user.tab();
    expect(saveSite).toHaveBeenCalledTimes(1);
    expect(saveSite.mock.calls[0]?.[0]).toEqual({
      key: "legal",
      value: {
        academy_name: "희수영어",
        registration_no: null,
        subjects: null,
        tuition_notice: null,
        notice_greeting: "안녕하세요, 희수영어 원장입니다.",
      },
    });
  });

  it("falls back to the first class for an unknown ?class=", async () => {
    search = new URLSearchParams("class=zzz");
    setup();
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/admin/attendance?class=a1"),
    );
  });

  it("shows the grid columns in the owner's order, without percentages", () => {
    setup();
    expect(
      screen.getAllByRole("columnheader").map((h) => h.textContent),
    ).toEqual([
      "이름",
      "출결",
      "단어",
      "문법",
      "독해",
      "내신",
      "과제 수행",
      "수업 태도",
      "메모",
      "안내문",
    ]);
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it("picks today's session, then the latest, unless the address names one", () => {
    sessionList = [session("s9", "2026-11-05"), session("s1", "2026-11-03")];
    setup();
    expect(gridFor).toHaveBeenLastCalledWith("s9");
    expect(
      screen.queryByRole("button", { name: "오늘 수업 추가" }),
    ).not.toBeInTheDocument();
  });

  it("opens the session named in the address and switches with the date select", async () => {
    sessionList = [session("s9", "2026-11-05"), session("s1", "2026-11-03")];
    search = new URLSearchParams("class=a1&session=s1");
    const user = setup();
    expect(gridFor).toHaveBeenLastCalledWith("s1");
    await user.selectOptions(screen.getByLabelText("수업 날짜"), "s9");
    expect(replace).toHaveBeenCalledWith(
      "/admin/attendance?class=a1&session=s9",
    );
  });

  it("adds today's session", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "오늘 수업 추가" }));
    expect(startMutate.mock.calls[0]?.[0]).toEqual({
      classId: "a1",
      date: "2026-11-05",
    });
  });

  it("disables 오늘 수업 추가 while pending", () => {
    startPending = true;
    setup();
    expect(
      screen.getByRole("button", { name: "오늘 수업 추가" }),
    ).toBeDisabled();
  });

  it("says so in a word when there is no session or no student", () => {
    sessionList = [];
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <AttendanceScreen />
      </QueryClientProvider>,
    );
    expect(screen.getByText("수업 없음")).toBeInTheDocument();
    unmount();
    sessionList = [session("s1", "2026-11-03")];
    gridData = { ...gridData!, rows: [] };
    setup();
    expect(screen.getByText("학생 없음")).toBeInTheDocument();
  });

  it("opens 출석·지각·결석 from the attendance cell and saves the pick", async () => {
    const user = setup();
    await user.click(
      screen.getByRole("button", { name: "김하늘 출결 미입력" }),
    );
    const menu = screen.getByRole("group", { name: "김하늘 출결 고르기" });
    expect(
      Array.from(menu.querySelectorAll("button")).map((b) => b.textContent),
    ).toEqual(["출석", "지각", "결석"]);
    await user.click(screen.getByRole("button", { name: "지각" }));
    expect(rowMutate).toHaveBeenCalledWith({
      studentId: "u1",
      studentName: "김하늘",
      patch: { att: "late" },
      previous: { att: "none" },
    });
    expect(
      screen.queryByRole("group", { name: "김하늘 출결 고르기" }),
    ).toBeNull();
  });

  it("clears the attendance when the chosen one is picked again", async () => {
    gridData = { ...gridData!, rows: [row({ att: "present" })] };
    const user = setup();
    await user.click(screen.getByRole("button", { name: "김하늘 출결 출석" }));
    await user.click(screen.getByRole("button", { name: "지우기: 출석" }));
    expect(rowMutate.mock.calls[0]?.[0].patch).toEqual({ att: "none" });
  });

  it("saves 통과 as the first attempt and steps the attempt", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "통과" }));
    expect(rowMutate.mock.calls[0]?.[0].patch.grades).toMatchObject({
      word: "pass",
      wordAttempt: 1,
    });
    expect(screen.queryByRole("button", { name: /차, 누르면/ })).toBeNull();
  });

  it("steps the attempt of a passed word test", async () => {
    gridData = {
      ...gridData!,
      rows: [
        row({ grades: { ...EMPTY_GRADES, word: "pass", wordAttempt: 1 } }),
      ],
    };
    const user = setup();
    await user.click(
      screen.getByRole("button", { name: "김하늘 단어 1차, 누르면 다음 차수" }),
    );
    expect(rowMutate.mock.calls[0]?.[0].patch.grades.wordAttempt).toBe(2);
    await user.click(screen.getByRole("button", { name: "미통과" }));
    expect(rowMutate.mock.calls[1]?.[0].patch.grades).toMatchObject({
      word: "fail",
      wordAttempt: null,
    });
  });

  it("saves O/△/X per subject", async () => {
    const user = setup();
    const grammar = screen.getByRole("group", { name: "김하늘 문법" });
    await user.click(
      Array.from(grammar.querySelectorAll("button")).find(
        (b) => b.textContent === "△",
      )!,
    );
    expect(rowMutate.mock.calls[0]?.[0]).toMatchObject({
      patch: { grades: { ...EMPTY_GRADES, grammar: "tri" } },
      previous: { grades: EMPTY_GRADES },
    });
  });

  it("offers earlier phrases of that grade and saves the picked one", async () => {
    gridData = {
      ...gridData!,
      rows: [row({ grades: { ...EMPTY_GRADES, homeworkGrade: "B" } })],
    };
    const user = setup();
    expect(screen.getByLabelText("김하늘 수업 태도 설명")).toBeDisabled();
    await user.click(screen.getByLabelText("김하늘 과제 수행 설명"));
    const list = screen.getByRole("group", { name: "김하늘 과제 수행 문구" });
    expect(list).toHaveTextContent("어순체화 암기");
    expect(list).not.toHaveTextContent("꼼꼼히 해 왔어요");
    await user.click(screen.getByRole("button", { name: "어순체화 암기" }));
    expect(rowMutate.mock.calls[0]?.[0].patch.grades).toMatchObject({
      homeworkGrade: "B",
      homeworkText: "어순체화 암기",
    });
  });

  it("saves a typed description on leaving the field and deletes a phrase with ×", async () => {
    gridData = {
      ...gridData!,
      rows: [row({ grades: { ...EMPTY_GRADES, homeworkGrade: "B" } })],
    };
    const user = setup();
    await user.click(screen.getByLabelText("김하늘 과제 수행 설명"));
    await user.click(
      screen.getByRole("button", { name: "문구 삭제: 어순체화 암기" }),
    );
    expect(deletePhrase).toHaveBeenCalledWith("p1");
    await user.type(screen.getByLabelText("김하늘 과제 수행 설명"), "새 문구");
    await user.tab();
    expect(rowMutate.mock.calls[0]?.[0].patch.grades.homeworkText).toBe(
      "새 문구",
    );
  });

  it("saves the memo on leaving the field", async () => {
    const user = setup();
    await user.type(screen.getByLabelText("김하늘 메모"), "단어 약함");
    await user.tab();
    expect(rowMutate).toHaveBeenCalledWith({
      studentId: "u1",
      studentName: "김하늘",
      patch: { note: "단어 약함" },
      previous: { note: null },
    });
  });

  it("previews one student's notice in the owner's format and copies it", async () => {
    gridData = {
      ...gridData!,
      rows: [
        row({
          grades: {
            ...EMPTY_GRADES,
            word: "pass",
            wordAttempt: 1,
            homeworkGrade: "B",
            homeworkText: "어순체화 암기",
          },
        }),
      ],
    };
    const user = setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "김하늘 안내문" }));
    const dialog = screen.getByRole("dialog", { name: "김하늘 안내문" });
    const text = [
      "안녕하세요, 희수영어입니다.",
      "11/3 학습 후 안내입니다.",
      "< 김하늘 학생 >",
      "[단어 테스트] 1차 통과",
      "[과제 수행]",
      "B : 어순체화 암기",
      "",
      "[숙제]",
      "Voca day15-17",
      "Grammar",
      "X",
      "Reading",
      "X",
      "",
      "[comment]",
      "반 전체 코멘트",
    ].join("\n");
    expect(dialog.querySelector("pre")?.textContent).toBe(text);
    await user.click(screen.getByRole("button", { name: "복사" }));
    expect(write).toHaveBeenCalledWith(text);
    await waitFor(() =>
      expect(show).toHaveBeenCalledWith({
        tone: "success",
        message: "복사했어요.",
      }),
    );
  });

  it("copies every student's notice with two blank lines between", async () => {
    gridData = {
      ...gridData!,
      rows: [row(), row({ studentId: "u2", name: "박민준" })],
    };
    const user = setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "안내문 모두 복사" }));
    const copied = write.mock.calls[0]?.[0] ?? "";
    expect(copied.split("\n\n\n")).toHaveLength(2);
    expect(copied).toContain("< 김하늘 학생 >");
    expect(copied).toContain("< 박민준 학생 >");
  });

  it("shows when the student pressed 제출했어요", () => {
    gridData = {
      ...gridData!,
      rows: [row({ submittedAt: "2026-11-03T06:30:00Z" })],
    };
    setup();
    expect(screen.getByText("제출 11/3 15:30")).toBeInTheDocument();
  });

  it("links to that session's log", () => {
    setup();
    expect(screen.getByRole("link", { name: "수업일지" })).toHaveAttribute(
      "href",
      "/admin/sessions/edit?id=s1",
    );
  });

  it("offers to add a class when there are none", () => {
    classList = [];
    setup();
    expect(screen.getByRole("link", { name: "반 추가" })).toBeInTheDocument();
  });
});
