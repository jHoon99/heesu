"use client";

import { Button, Modal, useToast } from "@/design-system";

/** 학부모 안내문 미리보기. 카톡에 붙여 넣을 글 그대로 보여 주고 복사해요. */
export function NoticeModal({
  title,
  text,
  onClose,
}: {
  title: string;
  /** null이면 닫힘 */
  text: string | null;
  onClose: () => void;
}) {
  const copy = useCopy();
  return (
    <Modal
      open={text !== null}
      title={title}
      width={520}
      onClose={onClose}
      footer={
        <Button size="md" onClick={() => void copy(text ?? "")}>
          복사
        </Button>
      }
    >
      <pre className="max-h-[60vh] overflow-y-auto font-sans text-body-sm break-words whitespace-pre-wrap text-text">
        {text}
      </pre>
    </Modal>
  );
}

/** 클립보드에 넣고 한 마디로 알려요. */
export function useCopy() {
  const toast = useToast();
  return async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.show({ tone: "success", message: "복사했어요." });
    } catch {
      toast.show({
        tone: "danger",
        message: "복사하지 못했어요. 글을 길게 눌러 직접 복사해 주세요.",
      });
    }
  };
}
