import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGuardianView } from "../data/guardian";
import type { GuardianView } from "../model/guardian";
import { useGuardianToken } from "../state/useGuardianToken";
import { GuardianScreen } from "./GuardianScreen";

vi.mock("../data/guardian");
vi.mock("../state/useGuardianToken");

const get = vi.mocked(getGuardianView);
const useToken = vi.mocked(useGuardianToken);
const forget = vi.fn();
const LINK_ERROR =
  "링크가 만료되었거나 올바르지 않아요. 학원에 새 링크를 요청해 주세요.";

const view = (over: Partial<GuardianView> = {}): GuardianView => ({
  name: "김하늘",
  today: "2026-11-04",
  notices: [],
  records: [
    {
      date: "2026-11-03",
      className: "중1 A",
      attendance: "present",
      homeworkGrade: "B",
    },
  ],
  tests: [],
  ...over,
});

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <GuardianScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  get.mockReset();
  forget.mockReset();
  useToken.mockReturnValue({ token: "tok", ready: true, forget });
});

describe("GuardianScreen", () => {
  it("shows tests as date, kind, title and score", async () => {
    get.mockResolvedValue(
      view({
        tests: [
          { date: "2026-11-03", kind: "reading", title: "Day 12", score: 85 },
        ],
      }),
    );
    setup();
    expect(await screen.findByText(/독해 · Day 12/)).toBeInTheDocument();
    expect(screen.getByText("85점")).toBeInTheDocument();
    expect(screen.queryByText("재시험")).toBeNull();
  });

  it("has no points or clinic, and says 기록 없음 for empty tables", async () => {
    get.mockResolvedValue(view({ records: [] }));
    setup();
    expect(await screen.findAllByText("기록 없음")).toHaveLength(2);
    expect(screen.queryByText(/포인트|클리닉|재시험/)).toBeNull();
  });

  it("shows the uniform error without a token", () => {
    useToken.mockReturnValue({ token: null, ready: true, forget });
    setup();
    expect(screen.getByRole("alert")).toHaveTextContent(LINK_ERROR);
    expect(get).not.toHaveBeenCalled();
  });

  it("is blank and busy before ready", () => {
    useToken.mockReturnValue({ token: null, ready: false, forget });
    const { container } = setup();
    expect(container.querySelector("[aria-busy]")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("forgets the token and shows the uniform error on P0001", async () => {
    get.mockRejectedValue({ code: "P0001", message: "다른 문구" });
    setup();
    expect(await screen.findByText(LINK_ERROR)).toBeInTheDocument();
    expect(forget).toHaveBeenCalledTimes(1);
  });

  it("offers a retry on a network failure", async () => {
    get.mockRejectedValue(new TypeError("Failed to fetch"));
    setup();
    expect(
      await screen.findByText("네트워크 상태를 확인해 주세요."),
    ).toBeInTheDocument();
    get.mockResolvedValue(view());
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "다시 불러오기" }));
    expect(await screen.findByText("김하늘 학생의 학습 기록")).toBeVisible();
    expect(get).toHaveBeenLastCalledWith("tok");
  });

  it("shows the record", async () => {
    get.mockResolvedValue(view());
    setup();
    expect(await screen.findByText("김하늘 학생의 학습 기록")).toBeVisible();
    const chip = (name: string) =>
      screen.getByText(
        (_, el) => el?.tagName === "SPAN" && el.textContent === name,
      );
    expect(chip("출결 출석")).toBeInTheDocument();
    expect(screen.getByText("과제 B")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("tok");
  });

  it("puts the latest notice above the tables and wraps long text", async () => {
    const text = `안녕하세요\n${"가".repeat(2000)}`;
    get.mockResolvedValue(
      view({ notices: [{ date: "2026-11-03", className: "중1 A", text }] }),
    );
    setup();
    const notice = await screen.findByText(/^안녕하세요/);
    expect(notice).toHaveClass("break-words", "whitespace-pre-line");
    const headings = screen.getAllByRole("heading").map((h) => h.textContent);
    expect(headings.indexOf("11/3(화) 안내")).toBeLessThan(
      headings.indexOf("최근 4주 출결"),
    );
  });

  it("refetches for a new token instead of showing the previous student", async () => {
    get.mockImplementation(async (t) =>
      view({ name: t === "tok" ? "김하늘" : "이바다" }),
    );
    const client = new QueryClient();
    const ui = () => (
      <QueryClientProvider client={client}>
        <GuardianScreen />
      </QueryClientProvider>
    );
    const { rerender } = render(ui());
    expect(await screen.findByText("김하늘 학생의 학습 기록")).toBeVisible();
    useToken.mockReturnValue({ token: "tok2", ready: true, forget });
    rerender(ui());
    expect(await screen.findByText("이바다 학생의 학습 기록")).toBeVisible();
    expect(get).toHaveBeenLastCalledWith("tok2");
  });
});
