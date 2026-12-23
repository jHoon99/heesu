"use client";

import { useMyStudent } from "@/features/auth";
import { MyTestList } from "@/features/test-records";

/** 학생 "기록" 탭: 테스트 기록만 보여 줘요. */
export function MyRecordsScreen() {
  const student = useMyStudent();
  const studentId = student.data?.id ?? null;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="text-h1 text-text">기록</h1>
      {studentId === null ? (
        <p className="text-body text-text-muted">불러오는 중이에요.</p>
      ) : (
        <MyTestList studentId={studentId} />
      )}
    </div>
  );
}
