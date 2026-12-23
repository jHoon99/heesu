import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Segmented } from "./Segmented";

const OPTIONS = [
  { value: "o", label: "O" },
  { value: "x", label: "X" },
] as const;

describe("Segmented", () => {
  it("고른 칸만 눌린 상태로 보여 줘요", () => {
    render(
      <Segmented
        ariaLabel="문법"
        options={[...OPTIONS]}
        value="o"
        onChange={() => undefined}
      />,
    );
    expect(screen.getByRole("group", { name: "문법" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "O" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "X" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("다른 칸을 누르면 그 값, 고른 칸을 다시 누르면 null을 알려 줘요", async () => {
    const onChange = vi.fn();
    render(
      <Segmented
        ariaLabel="문법"
        options={[...OPTIONS]}
        value="o"
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "X" }));
    expect(onChange).toHaveBeenLastCalledWith("x");
    await userEvent.click(screen.getByRole("button", { name: "O" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
