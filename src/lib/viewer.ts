"use client";

import { DEMO_EMAILS, useApp } from "@/components/providers";
import { useClassrooms } from "@/lib/classrooms";

// Whose data a page shows. Until real classrooms exist for everyone, a person
// who owns or belongs to no classroom sees the demo class (as the demo faculty
// member or demo student), so every page always has data to show.

export function useViewer() {
  const { email, role } = useApp();
  const { classrooms, ready } = useClassrooms();
  const has = role === "faculty"
    ? classrooms.some((c) => c.owner === email && c.courseCode)
    : classrooms.some((c) => c.members.some((m) => m.email === email));
  const sample = ready && !has;
  return { email: sample ? DEMO_EMAILS[role] : email, sample, role };
}
