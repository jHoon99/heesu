"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { saveErrorMessage } from "@/core/supabase/saveNotApplied";
import { useToast } from "@/design-system";
import { saveLessonNote } from "@/features/sessions";
import {
  deletePhrase,
  getDayProgress,
  getGrid,
  listPhrases,
  listStudentRecords,
  saveGrades,
  setAttendance,
} from "../data/attendance";
import { patchRow, type Grid, type RowPatch } from "../model/grid";

export const attendanceKeys = {
  all: ["attendance"] as const,
  grid: (sessionId: string) => ["attendance", "grid", sessionId] as const,
  day: (date: string) => ["attendance", "day", date] as const,
  student: (id: string, month: string) =>
    ["attendance", "student", id, month] as const,
  phrases: ["attendance", "phrases"] as const,
};

/** 포인트 기능의 키 접두사(pointKeys.all과 같은 값). */
const POINTS_KEY = ["points"] as const;

export function useGrid(sessionId: string | null) {
  return useQuery({
    queryKey: attendanceKeys.grid(sessionId ?? ""),
    queryFn: () => getGrid(sessionId as string),
    enabled: sessionId !== null,
    // 격자는 저장할 때 행 전체를 보내니, 다른 곳에서 바꾼 값을 덮지 않게 들어올 때마다 새로 받아요.
    refetchOnMount: "always",
  });
}

export function useDayProgress(date: string) {
  return useQuery({
    queryKey: attendanceKeys.day(date),
    queryFn: () => getDayProgress(date),
  });
}

export function useStudentRecords(studentId: string | null, month: string) {
  return useQuery({
    queryKey: attendanceKeys.student(studentId ?? "", month),
    queryFn: () => listStudentRecords(studentId as string, month),
    enabled: studentId !== null,
  });
}

export function usePhrases() {
  return useQuery({ queryKey: attendanceKeys.phrases, queryFn: listPhrases });
}

export function useDeletePhrase() {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (id: string) => deletePhrase(id),
    onError: (e) =>
      toast.show({ tone: "danger", message: saveErrorMessage(e) }),
    onSettled: () =>
      client.invalidateQueries({ queryKey: attendanceKeys.phrases }),
  });
}

type Field = keyof RowPatch;

/** 한 번에 한 칸 묶음(출결 / 숙제 결과·등급 한 행 / 메모)만 바꿔요. */
export type SaveRowVars = {
  studentId: string;
  studentName: string;
  patch: RowPatch;
  previous: RowPatch;
};

const fieldOf = (patch: RowPatch): Field =>
  patch.att !== undefined
    ? "att"
    : patch.grades !== undefined
      ? "grades"
      : "note";

function save(sessionId: string, v: SaveRowVars): Promise<void> {
  if (v.patch.att !== undefined)
    return setAttendance(sessionId, v.studentId, v.patch.att);
  if (v.patch.grades !== undefined)
    return saveGrades(sessionId, v.studentId, v.patch.grades);
  return saveLessonNote(sessionId, v.studentId, v.patch.note ?? null);
}

/** 격자 한 칸 저장: 화면은 바로 바꾸고, 실패하면 되돌리고 알려요. 성공은 조용히 지나가요. */
export function useSaveRow(sessionId: string) {
  const client = useQueryClient();
  const toast = useToast();
  const gridKey = attendanceKeys.grid(sessionId);
  const mutationKey = ["attendance", "row", sessionId] as const;
  // 같은 학생의 같은 묶음은 차례로, 다른 칸은 동시에 보내요(TanStack scope는 훅 하나에 고정이라 칸별로 못 써요).
  const chains = useRef(new Map<string, Promise<unknown>>());

  return useMutation({
    mutationKey,
    // 오프라인에서도 바로 실패시켜 칸을 되돌려요(기본 online 모드는 요청을 멈춰 둬요).
    networkMode: "always",
    mutationFn: (vars: SaveRowVars) => {
      const key = `${vars.studentId}:${fieldOf(vars.patch)}`;
      const before = chains.current.get(key) ?? Promise.resolve();
      const run = before
        .catch(() => undefined)
        .then(() => save(sessionId, vars));
      chains.current.set(key, run);
      run
        .finally(() => {
          if (chains.current.get(key) === run) chains.current.delete(key);
        })
        .catch(() => undefined);
      return run;
    },
    onMutate: async (vars) => {
      await client.cancelQueries({ queryKey: gridKey });
      client.setQueryData<Grid | null>(gridKey, (g) =>
        g ? patchRow(g, vars.studentId, vars.patch) : g,
      );
    },
    onError: (e, vars) => {
      const field = fieldOf(vars.patch);
      client.setQueryData<Grid | null>(gridKey, (g) => {
        if (!g) return g;
        const current = g.rows.find((r) => r.studentId === vars.studentId);
        // 그 사이 같은 칸을 또 바꿨다면 나중 값을 지켜요.
        if (!current || current[field] !== vars.patch[field]) return g;
        return patchRow(g, vars.studentId, vars.previous);
      });
      toast.show({
        tone: "danger",
        message: `${vars.studentName} 저장하지 못했어요. ${saveErrorMessage(e)}`,
      });
    },
    onSettled: () => {
      // 마지막 저장이 끝날 때만 서버 값으로 다시 맞춰요.
      // 기다리지 않아요: 기다리는 동안 이 저장이 계속 "진행 중"으로 세어지면 다음 저장이 갱신을 건너뛰어요.
      if (client.isMutating({ mutationKey }) !== 1) return;
      // ["attendance"] 전체: 격자, 날짜별 진행률, 학생 상세 기록, 등급 문구 목록까지 함께 맞춰요.
      void client.invalidateQueries({ queryKey: attendanceKeys.all });
      void client.invalidateQueries({ queryKey: ["sessions", "notes"] });
      void client.invalidateQueries({ queryKey: POINTS_KEY });
    },
  });
}
