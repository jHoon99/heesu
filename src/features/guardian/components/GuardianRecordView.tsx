import { Card, StatusChip } from "@/design-system";
import { dayLabelOf, formatShortDate } from "@/features/sessions";
import type { GuardianView } from "../model/guardian";

const day = (d: string) => `${formatShortDate(d)}(${dayLabelOf(d)})`;
const text = "min-w-0 whitespace-pre-line break-words";
const KIND_LABELS = {
  word: "단어",
  grammar: "문법",
  reading: "독해",
  mock: "모의고사",
} as const;

export function GuardianRecordView({ view }: { view: GuardianView }) {
  return (
    <div className="flex flex-col gap-4">
      <header className="min-w-0">
        <h1 className="font-serif text-h2 break-words text-text">
          {view.name} 학생의 학습 기록
        </h1>
        <p className="text-caption text-text-muted">{day(view.today)} 기준</p>
      </header>

      {view.notices.map((n, i) => (
        <Card
          key={`${n.date}-${i}`}
          title={`${day(n.date)} 안내`}
          subtitle={view.notices.length > 1 ? n.className : undefined}
        >
          <p className={`${text} text-body text-text`}>{n.text}</p>
        </Card>
      ))}

      <Card title="최근 4주 출결">
        {view.records.length === 0 ? (
          <p className="text-body text-text-muted">기록 없음</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {view.records.map((r, i) => (
              <li
                key={`${r.date}-${i}`}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2"
              >
                <span className={`${text} text-body text-text`}>
                  {day(r.date)} · {r.className}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {r.homeworkGrade ? (
                    <span className="text-body-sm text-text-muted">
                      과제 {r.homeworkGrade}
                    </span>
                  ) : null}
                  <StatusChip status={r.attendance} ariaLabel="출결" />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="최근 4주 테스트">
        {view.tests.length === 0 ? (
          <p className="text-body text-text-muted">기록 없음</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {view.tests.map((t, i) => (
              <li
                key={`${t.date}-${i}`}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2"
              >
                <span className={`${text} text-body text-text`}>
                  {day(t.date)} · {KIND_LABELS[t.kind]} · {t.title}
                </span>
                <span className="text-body text-text tabular-nums">
                  {t.score}점
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="text-caption text-text-muted">
        이 링크를 가진 사람은 누구나 이 화면을 볼 수 있어요. 다른 사람에게
        보내지 말아 주세요.
      </p>
    </div>
  );
}
