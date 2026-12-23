"use client";

import { useState } from "react";
import { Card } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import { ManualPointForm } from "../components/ManualPointForm";
import { PointHistoryList } from "../components/PointHistoryList";
import { PointRankingTable } from "../components/PointRankingTable";
import { rankByLevel } from "../model/points";
import { usePointTotals } from "../state/usePoints";

export function PointsScreen() {
  const totals = usePointTotals();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { middle, high } = rankByLevel(totals.data ?? []);
  const selected = [...middle, ...high].find((r) => r.studentId === selectedId);
  const groups = [
    { label: "중등", rows: middle },
    { label: "고등", rows: high },
  ];

  let body;
  if (totals.isError && totals.data === undefined) {
    body = (
      <p role="alert" className="text-body text-danger-700">
        {classifyError(totals.error).message}
      </p>
    );
  } else if (totals.isPending) {
    body = (
      <p role="status" className="text-body text-text-muted">
        불러오는 중이에요.
      </p>
    );
  } else {
    body = (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-4">
          {groups.map((g) => (
            <section key={g.label} className="flex flex-col gap-2">
              <h2 className="text-h3 text-text">{g.label}</h2>
              {g.rows.length === 0 ? (
                <p className="text-body text-text-muted">학생 없음</p>
              ) : (
                <PointRankingTable
                  rows={g.rows}
                  selectedId={selected?.studentId ?? null}
                  onSelect={setSelectedId}
                />
              )}
            </section>
          ))}
        </div>
        {selected ? (
          <Card tone="raised" className="flex flex-col gap-4 self-start">
            <h2 className="text-h3 text-text">
              {selected.name} · {selected.total}점
            </h2>
            <ManualPointForm
              key={selected.studentId}
              studentId={selected.studentId}
              studentName={selected.name}
            />
            <PointHistoryList studentId={selected.studentId} />
          </Card>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-h2 text-text">포인트</h1>
      {body}
    </div>
  );
}
