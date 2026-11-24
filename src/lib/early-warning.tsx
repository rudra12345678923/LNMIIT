"use client";

import { useMemo } from "react";
import { addDays, useAcademics, ymd, type StudyLog } from "@/lib/academics";
import { MIN_ATTENDANCE, attendanceFor, useAttendance } from "@/lib/attendance";
import { useAccreditation } from "@/lib/accreditation";
import { useTutor } from "@/lib/tutor";
import type { Classroom } from "@/lib/types";

// Early warning. Combines four signals a faculty member would otherwise have
// to check in four places: attendance, study activity after class, marks in
// assessments, and practice-quiz scores from the course tutor. A student who
// trips two or more of them is flagged weeks before the end-sem exam.

export type Risk = "High" | "Watch" | "OK";
export interface StudentRisk {
  email: string;
  risk: Risk;
  score: number;
  reasons: string[];
  attendance: number | null;
  marks: number | null;
  practice: number | null;
  lastStudy?: string;
}

function studySignal(logs: StudyLog[]) {
  const weekAgo = ymd(addDays(new Date(), -6));
  const week = logs.filter((l) => l.date >= weekAgo).reduce((a, l) => a + l.minutes, 0);
  const last = logs.map((l) => l.date).sort().at(-1);
  return { week, last, inactive: !last || last < weekAgo };
}

export function assess(input: { attendance: number | null; marks: number | null; practice: number | null; study: { week: number; last?: string; inactive: boolean } }) {
  const reasons: string[] = [];
  let score = 0;
  const { attendance: a, marks: m, practice: p, study } = input;
  if (a !== null && a < MIN_ATTENDANCE) { score += a < 65 ? 2 : 1; reasons.push(`Attendance ${a.toFixed(0)}%, below ${MIN_ATTENDANCE}%`); }
  if (study.inactive) { score += 2; reasons.push("No study logged in the last 7 days"); }
  else if (study.week < 90) { score += 1; reasons.push(`Only ${study.week} min of study this week`); }
  if (m !== null && m < 55) { score += m < 40 ? 2 : 1; reasons.push(`Averaging ${m.toFixed(0)}% in assessments`); }
  if (p !== null && p < 50) { score += 1; reasons.push(`Scoring ${p.toFixed(0)}% on practice quizzes`); }
  const risk: Risk = score >= 3 ? "High" : score >= 1 ? "Watch" : "OK";
  return { risk, score, reasons };
}

export function useEarlyWarning(room?: Classroom): StudentRisk[] {
  const { records } = useAttendance();
  const { logs } = useAcademics();
  const { assessmentsFor } = useAccreditation();
  const { attempts } = useTutor();
  return useMemo(() => {
    if (!room) return [];
    const assessments = assessmentsFor(room.id);
    return room.members.map(({ email }) => {
      const att = attendanceFor(records, room.id, email).pct;
      let got = 0, max = 0;
      for (const a of assessments) for (const q of a.questions) {
        const v = a.marks[email]?.[q.id];
        if (typeof v === "number") { got += v; max += q.max; }
      }
      const marks = max ? (got / max) * 100 : null;
      const mine = attempts.filter((t) => t.email === email && (t.classroomId === room.id || t.courseCode === room.courseCode));
      const practice = mine.length ? (mine.reduce((s, t) => s + t.score / t.total, 0) / mine.length) * 100 : null;
      const study = studySignal(logs.filter((l) => l.classroomId === room.id && l.email === email));
      const r = assess({ attendance: att, marks, practice, study });
      return { email, ...r, attendance: att, marks, practice, lastStudy: study.last };
    }).sort((a, b) => b.score - a.score);
  }, [room, records, logs, assessmentsFor, attempts]);
}
