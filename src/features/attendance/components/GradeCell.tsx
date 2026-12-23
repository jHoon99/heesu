"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { Input, Segmented } from "@/design-system";
import { CONTROL_CHAR_MESSAGE, hasControlChars } from "@/core/text";
import {
  GRADE_OPTIONS,
  PHRASE_MAX,
  phrasesFor,
  type Grade,
  type Phrase,
} from "../model/grid";
import { Floating } from "./Floating";

/**
 * 과제 수행·수업 태도 칸: 등급 A/B/C/F와 설명 한 줄.
 * 설명 칸에 들어가면 그 등급으로 전에 쓴 문구가 펼쳐져요. 고르거나 새로 치고, 칸을 벗어나면 저장해요.
 * 저장된 값이 바뀌면 부모가 key를 바꿔 새로 그려요.
 */
export function GradeCell({
  label,
  kind,
  grade,
  text,
  phrases,
  onChange,
  onDeletePhrase,
}: {
  /** "김하늘 과제 수행" */
  label: string;
  kind: Phrase["kind"];
  grade: Grade | null;
  text: string | null;
  phrases: Phrase[];
  onChange: (grade: Grade | null, text: string | null) => void;
  onDeletePhrase: (id: string) => void;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(text ?? "");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = phrasesFor(phrases, kind, grade);

  function commit(value: string) {
    const next = value.trim();
    if (hasControlChars(next)) {
      setError(CONTROL_CHAR_MESSAGE);
      return;
    }
    setError(null);
    if (next === (text ?? "")) return;
    onChange(grade, next === "" ? null : next);
  }

  return (
    <div className="flex flex-col gap-1">
      <Segmented
        ariaLabel={label}
        options={[...GRADE_OPTIONS]}
        value={grade}
        onChange={(g) => onChange(g, g === null ? null : text)}
      />
      <div ref={anchor}>
        <Input
          size="md"
          className="h-7 px-2 text-caption"
          aria-label={`${label} 설명`}
          maxLength={PHRASE_MAX}
          disabled={grade === null}
          value={draft}
          error={error ?? undefined}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            commit(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </div>
      <Floating
        anchor={anchor}
        open={open && list.length > 0}
        onClose={() => setOpen(false)}
        label={`${label} 문구`}
      >
        <ul className="flex max-h-64 max-w-80 flex-col overflow-y-auto">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-1">
              <button
                type="button"
                // 입력 칸의 blur보다 먼저 값을 넣어요.
                onMouseDown={(e) => {
                  e.preventDefault();
                  setDraft(p.text);
                  setOpen(false);
                  commit(p.text);
                }}
                className="min-w-0 flex-1 cursor-pointer truncate rounded-sm px-2 py-1 text-left text-caption text-text hover:bg-bg-subtle"
              >
                {p.text}
              </button>
              <button
                type="button"
                aria-label={`문구 삭제: ${p.text}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onDeletePhrase(p.id);
                }}
                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-text-subtle hover:bg-bg-subtle hover:text-danger-700"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </Floating>
    </div>
  );
}
