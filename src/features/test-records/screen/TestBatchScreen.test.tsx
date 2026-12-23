import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/design-system";
import { deleteTestResults, getBatch, saveBatch } from "../data/testRecords";
import { TestBatchScreen } from "./TestBatchScreen";

const push = vi.fn();
const router = { push };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => search,
}));
vi.mock("../data/testRecords");
vi.mock("@/features/classes", async (orig) => ({
  ...(await orig<typeof import("@/features/classes")>()),
  useClasses: () => ({
    data: [{ id: "c1", name: "중등 A" }],
    isPending: false,
    isError: false,
  }),
}));

const get = vi.mocked(getBatch);
const save = vi.mocked(saveBatch);
const remove = vi.mocked(deleteTestResults);

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <TestBatchScreen />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const blank = (studentId: string, name: string) => ({
  studentId,
  name,
  id: null,
  score: null,
  memo: null,
});

describe("TestBatchScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-12-23T03:00:00Z"),
    });
    for (const m of [push, get, save, remove]) m.mockReset();
    search = new URLSearchParams("class=c1");
    get.mockResolvedValue([blank("a", "김하늘"), blank("b", "박민준")]);
    save.mockResolvedValue(undefined);
    remove.mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("enters one row per student and saves the whole class at once", async () => {
    const user = setup();
    expect(
      await screen.findByRole("heading", { name: "테스트 추가" }),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText("날짜")).toHaveValue("2026-12-23");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "단어",
      "문법",
      "독해",
      "모의고사",
    ]);
    expect(get).toHaveBeenCalledWith("c1", null);
    await user.selectOptions(screen.getByLabelText("종류"), "mock");
    await user.type(screen.getByLabelText("테스트명"), "12월 모의");
    await user.type(screen.getByLabelText("김하늘 점수"), "85");
    await user.type(screen.getByLabelText("김하늘 메모"), "듣기 약함");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/admin/tests?class=c1"),
    );
    expect(save.mock.calls[0]?.[0]).toEqual({
      classId: "c1",
      head: { takenOn: "2026-12-23", kind: "mock", title: "12월 모의" },
      save: [{ id: null, studentId: "a", score: 85, memo: "듣기 약함" }],
      removeIds: [],
    });
    expect(await screen.findByText("저장했어요.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "삭제" })).toBeNull();
  });

  it("opens a saved test with its scores and shows the average of saved scores", async () => {
    search = new URLSearchParams(
      "class=c1&date=2026-12-21&kind=word&title=Day 12",
    );
    get.mockResolvedValue([
      { studentId: "a", name: "김하늘", id: "ra", score: 80, memo: null },
      { studentId: "b", name: "박민준", id: "rb", score: 91, memo: "메모" },
      blank("c", "이서연"),
    ]);
    const user = setup();
    expect(
      await screen.findByRole("heading", { name: "테스트 수정" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("평균 85.5 · 응시 2명")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("c1", {
      takenOn: "2026-12-21",
      kind: "word",
      title: "Day 12",
    });
    expect(screen.getByLabelText("테스트명")).toHaveValue("Day 12");
    expect(screen.getByLabelText("박민준 점수")).toHaveValue("91");
    await user.clear(screen.getByLabelText("박민준 점수"));
    await user.clear(screen.getByLabelText("박민준 메모"));
    await user.type(screen.getByLabelText("이서연 점수"), "100");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0]?.[0]).toMatchObject({
      save: [
        { id: "ra", studentId: "a", score: 80, memo: null },
        { id: null, studentId: "c", score: 100, memo: null },
      ],
      removeIds: ["rb"],
    });
  });

  it("does not save a wrong score, a missing name or an empty sheet", async () => {
    const user = setup();
    await user.type(await screen.findByLabelText("김하늘 점수"), "101");
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByText("테스트명을 1~40자로 입력해 주세요."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("점수는 0~100 사이 숫자로 입력해 주세요."),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("테스트명"), "Day 1");
    await user.clear(screen.getByLabelText("김하늘 점수"));
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByText("점수를 한 명 이상 입력해 주세요."),
    ).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it("says how to fix a duplicate test", async () => {
    save.mockRejectedValue({ code: "23505" });
    const user = setup();
    await user.type(await screen.findByLabelText("테스트명"), "Day 1");
    await user.type(screen.getByLabelText("김하늘 점수"), "50");
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByText(
        "같은 날짜·종류·테스트명이 이미 있어요. 목록에서 골라 고쳐 주세요.",
      ),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("deletes every saved row of the test", async () => {
    search = new URLSearchParams(
      "class=c1&date=2026-12-21&kind=word&title=Day 12",
    );
    get.mockResolvedValue([
      { studentId: "a", name: "김하늘", id: "ra", score: 80, memo: null },
      { studentId: "b", name: "박민준", id: "rb", score: 91, memo: null },
    ]);
    const user = setup();
    await user.click(await screen.findByRole("button", { name: "삭제" }));
    expect(remove).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog", { name: "테스트 삭제" });
    expect(dialog).toHaveTextContent("2명의 점수를 지워요");
    await user.click(within(dialog).getByRole("button", { name: "삭제" }));
    await waitFor(() =>
      expect(remove.mock.calls[0]?.[0]).toEqual(["ra", "rb"]),
    );
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/admin/tests?class=c1"),
    );
  });

  it("links back to the list for an unknown class", async () => {
    search = new URLSearchParams("class=zzz");
    setup();
    expect(
      await screen.findByRole("link", { name: "테스트 목록으로" }),
    ).toHaveAttribute("href", "/admin/tests");
    expect(get).not.toHaveBeenCalled();
  });
});
