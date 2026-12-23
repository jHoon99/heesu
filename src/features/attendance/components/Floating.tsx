"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

/**
 * 표 칸 아래에 뜨는 작은 판. 화면 기준 위치(fixed)라 가로로 밀리는 표 안에서도 잘리지 않아요.
 * 바깥을 누르거나 Esc, 스크롤, 창 크기 변경에 닫혀요.
 */
export function Floating({
  anchor,
  open,
  onClose,
  label,
  children,
}: {
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // 붙는 순간 칸의 위치를 읽어 바로 놓아요(그리기 전이라 깜빡이지 않아요).
  const attach = (el: HTMLDivElement | null) => {
    panel.current = el;
    const rect = anchor.current?.getBoundingClientRect();
    if (!el || !rect) return;
    el.style.top = `${rect.bottom + 4}px`;
    el.style.left = `${rect.left}px`;
    el.style.minWidth = `${rect.width}px`;
  };

  useEffect(() => {
    if (!open) return;
    const close = () => onCloseRef.current();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || anchor.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onScroll = (e: Event) => {
      if (panel.current?.contains(e.target as Node)) return;
      close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open, anchor]);

  if (!open) return null;
  return (
    <div
      ref={attach}
      role="group"
      aria-label={label}
      className="fixed z-40 rounded-md border border-border bg-bg-surface-raised p-1 shadow-md"
    >
      {children}
    </div>
  );
}
