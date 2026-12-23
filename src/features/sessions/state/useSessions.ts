import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createSession,
  getPreviousBook,
  getSession,
  listClassSessions,
  listMonthSessions,
  listSessionNotes,
  listStudentLessons,
  saveLessonNote,
  startSession,
  updateSession,
} from "../data/sessions";
import type { SessionFormOutput } from "../model/sessions";

export const sessionKeys = {
  all: ["sessions"] as const,
  byClass: (classId: string) => ["sessions", "class", classId] as const,
  month: (month: string) => ["sessions", "month", month] as const,
  detail: (id: string) => ["sessions", id] as const,
  previousBook: (classId: string, date: string) =>
    ["sessions", "book", classId, date] as const,
  notes: (id: string) => ["sessions", "notes", id] as const,
  lessons: (studentId: string, month: string) =>
    ["sessions", "lessons", studentId, month] as const,
};

export function useClassSessions(classId: string | null) {
  return useQuery({
    queryKey: sessionKeys.byClass(classId ?? ""),
    queryFn: () => listClassSessions(classId as string),
    enabled: classId !== null,
  });
}

export function useMonthSessions(month: string) {
  return useQuery({
    queryKey: sessionKeys.month(month),
    queryFn: () => listMonthSessions(month),
  });
}

export function useSession(id: string | null) {
  return useQuery({
    queryKey: sessionKeys.detail(id ?? ""),
    queryFn: () => getSession(id as string),
    enabled: id !== null,
    refetchOnMount: "always",
  });
}

/** 새 수업 폼이 교재 칸을 미리 채울 때 써요. */
export function usePreviousBook(classId: string | null, date: string | null) {
  return useQuery({
    queryKey: sessionKeys.previousBook(classId ?? "", date ?? ""),
    queryFn: () => getPreviousBook(classId as string, date as string),
    enabled: classId !== null && date !== null,
  });
}

export function useSessionNotes(sessionId: string, classId: string) {
  return useQuery({
    queryKey: sessionKeys.notes(sessionId),
    queryFn: () => listSessionNotes(sessionId, classId),
    refetchOnMount: "always",
  });
}

export function useStudentLessons(studentId: string, month: string) {
  return useQuery({
    queryKey: sessionKeys.lessons(studentId, month),
    queryFn: () => listStudentLessons(studentId, month),
    refetchOnMount: "always",
  });
}

export function useSaveLessonNote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      sessionId: string;
      studentId: string;
      note: string | null;
    }) => saveLessonNote(vars.sessionId, vars.studentId, vars.note),
    onSettled: (_data, _error, vars) =>
      Promise.all([
        client.invalidateQueries({ queryKey: sessionKeys.notes(vars.sessionId) }),
        client.invalidateQueries({
          queryKey: ["sessions", "lessons", vars.studentId],
        }),
        // 출결·숙제 격자의 메모 열도 같은 값이에요(attendanceKeys.grid와 같은 값).
        client.invalidateQueries({
          queryKey: ["attendance", "grid", vars.sessionId],
        }),
      ]),
  });
}

export function useSaveSession() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      id: string | null;
      classId: string;
      input: SessionFormOutput;
    }) => {
      if (vars.id === null) {
        await createSession(vars.classId, vars.input);
      } else {
        await updateSession(vars.id, vars.input);
      }
    },
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: sessionKeys.all }),
        // 출결·포인트 키는 순환을 피해 글자로 적는다(attendanceKeys.all, pointKeys와 같은 값).
        client.invalidateQueries({ queryKey: ["attendance"] }),
        client.invalidateQueries({ queryKey: ["points"] }),
      ]),
  });
}

export function useStartSession() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (vars: { classId: string; date: string }) =>
      startSession(vars.classId, vars.date),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: sessionKeys.all }),
        // attendanceKeys.all과 같은 값. attendance가 sessions를 쓰므로 순환을 피해 글자로 적는다.
        client.invalidateQueries({ queryKey: ["attendance"] }),
      ]),
  });
}
