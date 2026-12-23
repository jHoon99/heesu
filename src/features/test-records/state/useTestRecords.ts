import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteTestResults,
  getBatch,
  listClassTests,
  listTestResults,
  saveBatch,
} from "../data/testRecords";
import type { BatchHead } from "../model/testRecords";

export const testKeys = {
  all: ["tests"] as const,
  student: (id: string) => ["tests", "student", id] as const,
  class: (id: string) => ["tests", "class", id] as const,
  batch: (classId: string, head: BatchHead | null) =>
    ["tests", "batch", classId, head] as const,
};

export function useTestResults(studentId: string) {
  return useQuery({
    queryKey: testKeys.student(studentId),
    queryFn: () => listTestResults(studentId),
  });
}

export function useClassTests(classId: string | null) {
  return useQuery({
    queryKey: testKeys.class(classId ?? ""),
    queryFn: () => listClassTests(classId ?? ""),
    enabled: classId !== null,
  });
}

/** 입력 화면은 열 때마다 새로 읽어요. 쓰는 중에 창을 오가도 입력이 바뀌지 않게 다시 읽지 않아요. */
export function useBatch(classId: string | null, head: BatchHead | null) {
  return useQuery({
    queryKey: testKeys.batch(classId ?? "", head),
    queryFn: () => getBatch(classId ?? "", head),
    enabled: classId !== null,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
}

export function useSaveBatch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: saveBatch,
    onSettled: () => client.invalidateQueries({ queryKey: testKeys.all }),
  });
}

export function useDeleteBatch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: deleteTestResults,
    onSettled: () => client.invalidateQueries({ queryKey: testKeys.all }),
  });
}
