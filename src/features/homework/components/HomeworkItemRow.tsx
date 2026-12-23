import { Check } from "lucide-react";
import { Button } from "@/design-system";
import { dayLabelOf, formatShortDate, PARTS } from "@/features/sessions";
import {
  canSubmit,
  formatSubmittedAt,
  type HomeworkItem,
} from "../model/homework";

const LABELS = { word: "단어", grammar: "문법", reading: "독해" } as const;

export function HomeworkItemRow({
  item,
  onSubmit,
  submitting,
}: {
  item: HomeworkItem;
  onSubmit: (sessionId: string) => void;
  submitting: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="min-w-0 text-caption text-text-muted">
        {formatShortDate(item.date)}({dayLabelOf(item.date)}) · {item.className}
      </p>
      <dl className="flex min-w-0 flex-col gap-1">
        {PARTS.map((p) => (
          <div key={p} className="flex min-w-0 gap-3">
            <dt className="w-8 shrink-0 text-body-sm text-text-muted">
              {LABELS[p]}
            </dt>
            <dd className="min-w-0 text-body break-words whitespace-pre-line text-text">
              {(item.homework[p] ?? "").trim() || "-"}
            </dd>
          </div>
        ))}
      </dl>
      {canSubmit(item) ? (
        <Button
          variant="secondary"
          size="lg"
          block
          disabled={submitting}
          aria-busy={submitting}
          onClick={() => onSubmit(item.sessionId)}
        >
          제출하기
        </Button>
      ) : item.submittedAt ? (
        <p className="flex items-center gap-1 text-body-sm text-text-muted">
          <Check aria-hidden className="size-4" />
          제출함 {formatSubmittedAt(item.submittedAt)}
        </p>
      ) : null}
    </div>
  );
}
