import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({
  submit: vi.fn(),
  show: vi.fn(),
}));
vi.mock("../data/questions", () => ({
  askQuestion: (...a: unknown[]) => h.submit(...a),
}));
vi.mock("@/design-system", async (orig) => ({
  ...(await orig<typeof import("@/design-system")>()),
  useToast: () => ({ show: h.show, dismiss: vi.fn() }),
}));

import { QuestionForm } from "./QuestionForm";

function render(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return rtlRender(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  h.submit.mockReset();
  h.submit.mockResolvedValue(undefined);
  h.show.mockReset();
});

describe("QuestionForm", () => {
  it("rejects an empty body without submitting", async () => {
    const user = userEvent.setup();
    render(<QuestionForm studentId="s" />);
    await user.click(screen.getByRole("button", { name: "보내기" }));
    expect(await screen.findByText("내용을 입력해 주세요.")).toBeVisible();
    expect(h.submit).not.toHaveBeenCalled();
  });

  it("is one big box with the guide text, and sends no video or session", async () => {
    const user = userEvent.setup();
    render(<QuestionForm studentId="s" />);
    expect(screen.queryByRole("combobox")).toBeNull();
    const box = screen.getByPlaceholderText(
      "선생님께 하고 싶은 말이 있으면 자유롭게 적어 주세요.",
    );
    expect(box.tagName).toBe("TEXTAREA");
    await user.type(box, "모르겠어요");
    await user.click(screen.getByRole("button", { name: "보내기" }));
    await screen.findByDisplayValue("");
    expect(h.submit).toHaveBeenCalledWith({
      body: "모르겠어요",
      videoId: null,
      sessionId: null,
    });
    expect(h.show).toHaveBeenCalledWith({
      tone: "success",
      message: "보냈어요.",
    });
  });

  it("keeps text typed while the send was in flight", async () => {
    const user = userEvent.setup();
    let release: (v?: unknown) => void = () => {};
    h.submit.mockReturnValue(new Promise((r) => (release = r)));
    render(<QuestionForm studentId="s" />);
    const box = screen.getByLabelText("질문 내용");
    await user.type(box, "첫 질문");
    await user.click(screen.getByRole("button", { name: "보내기" }));
    await user.type(box, " 추가");
    release();
    await screen.findByDisplayValue("첫 질문 추가");
  });

  it("ignores a second submit while pending", async () => {
    const user = userEvent.setup();
    let release: (v?: unknown) => void = () => {};
    h.submit.mockImplementation(() => new Promise((r) => (release = r)));
    render(<QuestionForm studentId="s" />);
    await user.type(screen.getByLabelText("질문 내용"), "질문");
    const btn = screen.getByRole("button", { name: "보내기" });
    await user.click(btn);
    await user.click(btn);
    expect(h.submit).toHaveBeenCalledTimes(1);
    release();
  });

  it("shows the server message verbatim on failure", async () => {
    const user = userEvent.setup();
    h.submit.mockRejectedValue({
      code: "P0001",
      message: "내 반 영상이나 수업만 연결할 수 있어요. 다시 골라 주세요.",
    });
    render(<QuestionForm studentId="s" />);
    await user.type(screen.getByLabelText("질문 내용"), "질문");
    await user.click(screen.getByRole("button", { name: "보내기" }));
    expect(h.show).toHaveBeenCalledWith({
      tone: "danger",
      message: "내 반 영상이나 수업만 연결할 수 있어요. 다시 골라 주세요.",
    });
    expect(screen.getByLabelText("질문 내용")).toHaveValue("질문");
  });
});
