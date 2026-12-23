"use client";

import { useState } from "react";
import { Input, useToast } from "@/design-system";
import { saveErrorMessage } from "@/core/supabase/saveNotApplied";
import { noteTextSchema } from "../model/sessions";
import { useSaveLessonNote } from "../state/useSessions";

/**
 * 수업 한 번 × 학생 한 명의 한 줄 메모(원장만 봐요). 칸을 벗어나거나 Enter를 누르면 저장해요.
 * 저장된 값이 바뀌면 부모가 key를 바꿔 새로 그려요.
 */
export function NoteInput({
  sessionId,
  studentId,
  initial,
  label,
}: {
  sessionId: string;
  studentId: string;
  initial: string | null;
  label: string;
}) {
  const toast = useToast();
  const save = useSaveLessonNote();
  const [text, setText] = useState(initial ?? "");
  const [error, setError] = useState<string | null>(null);

  function commit() {
    const parsed = noteTextSchema.safeParse(text);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? null);
      return;
    }
    setError(null);
    if (parsed.data === (initial ?? null)) return;
    save.mutate(
      { sessionId, studentId, note: parsed.data },
      {
        onError: (e) =>
          toast.show({ tone: "danger", message: saveErrorMessage(e) }),
      },
    );
  }

  return (
    <Input
      size="md"
      aria-label={label}
      maxLength={1000}
      value={text}
      error={error ?? undefined}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
