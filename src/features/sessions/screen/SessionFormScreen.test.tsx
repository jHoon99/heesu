import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/design-system";
import type { ClassSummary } from "@/features/classes";
import {
  createSession,
  getPreviousBook,
  getSession,
  listSessionNotes,
  updateSession,
} from "../data/sessions";
import { SessionFormScreen } from "./SessionFormScreen";

const push = vi.fn();
const router = { push };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => search,
}));
vi.mock("../data/sessions");

const X = "6f1c2b3a-1111-4222-8333-444455556666";
const classX: ClassSummary = {
  id: X,
  name: "중등 A",
  level: "middle",
  schedule: [
    { day: 1, start: "17:00", end: "19:00" },
    { day: 3, start: "17:00", end: "19:00" },
  ],
  scheduleInvalid: false,
  capacity: null,
  memberCount: 0,
};
vi.mock("@/features/classes", async (orig) => ({
  ...(await orig<typeof import("@/features/classes")>()),
  useClasses: () => ({ data: [classX], isPending: false, isError: false }),
}));

const get = vi.mocked(getSession);
const create = vi.mocked(createSession);
const update = vi.mocked(updateSession);
const previous = vi.mocked(getPreviousBook);
const notes = vi.mocked(listSessionNotes);
const SID = "7a1c2b3a-1111-4222-8333-444455556666";

function setup(mode: "new" | "edit") {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <SessionFormScreen mode={mode} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
const dateInput = () => screen.getByLabelText(/날짜/) as HTMLInputElement;
const cell = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const none = { word: null, grammar: null, reading: null };

describe("SessionFormScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-11-02T03:00:00Z"),
    });
    for (const m of [push, get, create, update, previous, notes]) m.mockReset();
    previous.mockResolvedValue(null);
    notes.mockResolvedValue([]);
    search = new URLSearchParams();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("defaults to today and fills the book from the class's previous session", async () => {
    search = new URLSearchParams(`class=${X}`);
    previous.mockResolvedValue({
      word: "단어장",
      grammar: "문법책",
      reading: null,
    });
    setup("new");
    expect(dateInput().value).toBe("2026-11-02");
    await waitFor(() => expect(cell("VOCA 교재").value).toBe("단어장"));
    expect(cell("Grammar 교재").value).toBe("문법책");
    expect(cell("Reading 교재").value).toBe("");
    expect(previous).toHaveBeenCalledWith(X, "2026-11-02");
    expect(screen.queryByLabelText("숙제 마감")).toBeNull();
  });

  it("stops following once a book cell is changed by hand", async () => {
    search = new URLSearchParams(`class=${X}`);
    previous.mockImplementation((_c, date) =>
      Promise.resolve({
        word: date === "2026-11-02" ? "단어장" : "새 단어장",
        grammar: null,
        reading: null,
      }),
    );
    const user = setup("new");
    await waitFor(() => expect(cell("VOCA 교재").value).toBe("단어장"));
    await user.clear(cell("VOCA 교재"));
    await user.type(cell("VOCA 교재"), "직접");
    fireEvent.change(dateInput(), { target: { value: "2026-11-04" } });
    await waitFor(() => expect(previous).toHaveBeenCalledWith(X, "2026-11-04"));
    expect(cell("VOCA 교재").value).toBe("직접");
  });

  it("keeps a book cell empty after typing over it and deleting that too", async () => {
    search = new URLSearchParams(`class=${X}`);
    previous.mockResolvedValue({ word: null, grammar: "문법책", reading: null });
    const user = setup("new");
    await waitFor(() => expect(cell("Grammar 교재").value).toBe("문법책"));
    await user.clear(cell("Grammar 교재"));
    await user.type(cell("Grammar 교재"), "x");
    await user.clear(cell("Grammar 교재"));
    await new Promise((r) => setTimeout(r, 20));
    expect(cell("Grammar 교재").value).toBe("");
  });

  it("shows the duplicate-date message on the date field for 23505", async () => {
    search = new URLSearchParams(`class=${X}`);
    create.mockRejectedValue({ code: "23505" });
    const user = setup("new");
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(
      await screen.findByText(
        "이 반은 그 날짜에 이미 수업이 있어요. 목록에서 그 날짜를 열어 고쳐 주세요.",
      ),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("requires a class when none is preset", async () => {
    const user = setup("new");
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByText("반을 골라 주세요.")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "학생 메모" })).toBeNull();
  });

  it.each([[""], ["id=abc"]])("shows the not-found card for %j", (qs) => {
    search = new URLSearchParams(qs);
    setup("edit");
    expect(
      screen.getByText("수업을 찾을 수 없어요. 목록에서 다시 골라 주세요."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "수업일지로" })).toHaveAttribute(
      "href",
      "/admin/sessions",
    );
    expect(get).not.toHaveBeenCalled();
  });

  it("saves an edit, toasts and returns to that month's list", async () => {
    search = new URLSearchParams(`id=${SID}`);
    get.mockResolvedValue({
      id: SID,
      classId: X,
      date: "2026-11-02",
      book: none,
      content: { ...none, grammar: "분수" },
      homework: none,
      parentComment: null,
    });
    notes.mockResolvedValue([{ studentId: "a", name: "김하늘", note: "메모" }]);
    update.mockResolvedValue(undefined);
    const user = setup("edit");
    expect(await screen.findByDisplayValue("분수")).toBeInTheDocument();
    expect(cell("Grammar 수업 내용").value).toBe("분수");
    expect(
      await screen.findByRole("heading", { name: "학생 메모" }),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText("김하늘 메모")).toHaveValue("메모");
    expect(previous).not.toHaveBeenCalled();
    await user.type(cell("VOCA 숙제"), "day 1-3");
    await user.type(screen.getByLabelText("학부모 코멘트"), "안녕하세요");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/admin/sessions?month=2026-11"),
    );
    expect(update).toHaveBeenCalledWith(SID, {
      date: "2026-11-02",
      book: none,
      content: { ...none, grammar: "분수" },
      homework: { ...none, word: "day 1-3" },
      parentComment: "안녕하세요",
    });
    expect(await screen.findByText("저장했어요.")).toBeInTheDocument();
  });
});
