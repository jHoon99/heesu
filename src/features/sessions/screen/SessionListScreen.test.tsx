import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClassSummary } from "@/features/classes";
import { listMonthSessions } from "../data/sessions";
import { SessionListScreen } from "./SessionListScreen";

const push = vi.fn();
const replace = vi.fn();
const router = { push, replace };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => search,
}));
vi.mock("../data/sessions");

const mk = (id: string, name: string): ClassSummary => ({
  id,
  name,
  level: "middle",
  schedule: [],
  scheduleInvalid: false,
  capacity: null,
  memberCount: 0,
});
let classList: ClassSummary[] = [];
vi.mock("@/features/classes", async (orig) => ({
  ...(await orig<typeof import("@/features/classes")>()),
  useClasses: () => ({ data: classList, isPending: false, isError: false }),
}));

const list = vi.mocked(listMonthSessions);

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <SessionListScreen />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const none = { word: null, grammar: null, reading: null };

describe("SessionListScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-12-23T03:00:00Z"),
    });
    for (const m of [push, replace, list]) m.mockReset();
    classList = [mk("a1", "중등 A"), mk("b2", "고등 B")];
    search = new URLSearchParams();
    list.mockResolvedValue([]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows this month by default and moves with the arrows", async () => {
    const user = setup();
    expect(await screen.findByText("기록 없음")).toBeInTheDocument();
    expect(screen.getByText("2026년 12월")).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith("2026-12");
    await user.click(screen.getByRole("button", { name: "이전 달" }));
    expect(replace).toHaveBeenCalledWith("/admin/sessions?month=2026-11");
  });

  it("lists the chosen month by class and opens a row on Enter", async () => {
    search = new URLSearchParams("month=2026-11");
    list.mockResolvedValue([
      {
        id: "s1",
        classId: "b2",
        date: "2026-11-04",
        book: { ...none, word: "단어장" },
        content: { ...none, grammar: "분수" },
        homework: none,
        parentComment: null,
      },
    ]);
    const user = setup();
    expect(await screen.findByText("11/4 (수)")).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith("2026-11");
    expect(screen.getByRole("heading", { name: "고등 B" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "중등 A" })).toBeNull();
    expect(screen.getByText("단어장")).toBeInTheDocument();
    expect(screen.getByText("-")).toBeInTheDocument();
    screen.getByRole("row", { name: /분수/ }).focus();
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/admin/sessions/edit?id=s1");
  });

  it("offers to add a class when there are none", async () => {
    classList = [];
    setup();
    expect(
      await screen.findByRole("link", { name: "반 추가" }),
    ).toHaveAttribute("href", "/admin/classes/new");
  });
});
