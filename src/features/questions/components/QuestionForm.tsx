"use client";

import { useState } from "react";
import { Button, Card, Input, useToast } from "@/design-system";
import { saveErrorMessage } from "@/core/supabase/saveNotApplied";
import { bodySchema, QUESTION_BODY_MAX } from "../model/questions";
import { useAskQuestion } from "../state/useQuestions";

export const QUESTION_GUIDE =
  "선생님께 하고 싶은 말이 있으면 자유롭게 적어 주세요.";

/** 큰 입력칸 하나. 영상·수업 연결은 보내지 않아요(video_id·session_id = null). */
export function QuestionForm({ studentId }: { studentId: string }) {
  const toast = useToast();
  const ask = useAskQuestion(studentId);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = bodySchema.safeParse(text);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "내용을 확인해 주세요.");
      return;
    }
    setError(null);
    const sentRaw = text;
    try {
      const sent = await ask.submit({
        body: parsed.data,
        videoId: null,
        sessionId: null,
      });
      if (!sent) return;
      // 보내는 동안 더 쓴 내용은 지우지 않아요.
      setText((cur) => (cur === sentRaw ? "" : cur));
      toast.show({ tone: "success", message: "보냈어요." });
    } catch (err) {
      toast.show({
        tone: "danger",
        message: saveErrorMessage(err),
      });
    }
  }

  return (
    <Card size="lg">
      <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4">
        <Input
          multiline
          className="min-h-40"
          size="lg"
          aria-label="질문 내용"
          placeholder={QUESTION_GUIDE}
          maxLength={QUESTION_BODY_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          error={error}
        />
        <Button type="submit" size="lg" block disabled={ask.isPending}>
          보내기
        </Button>
      </form>
    </Card>
  );
}
