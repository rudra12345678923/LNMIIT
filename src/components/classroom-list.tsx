"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers";
import { useClassrooms, timeAgo } from "@/lib/classrooms";
import { useCourses } from "@/lib/knowledge";

export function ClassroomList() {
  const { role, email } = useApp();
  const { classrooms, ready } = useClassrooms();
  const [creating, setCreating] = useState(false);

  const mine =
    role === "faculty"
      ? classrooms.filter((c) => c.owner === email)
      : classrooms.filter((c) => c.members.some((m) => m.email === email));

  return (
    <div className="mx-auto max-w-[920px] px-5 pb-20 pt-12 sm:px-8 sm:pt-16">
      <header className="flex flex-wrap items-end justify-between gap-4 animate-rise">
        <div>
          <h1 className="font-display text-[36px] font-semibold leading-tight tracking-[-0.03em] sm:text-[46px]">Classrooms</h1>
          <p className="mt-2 max-w-[56ch] text-[15px] text-ink-2">
            {role === "faculty"
              ? "Create a classroom for each course you teach and add students with their LNMIIT email."
              : "Classrooms your instructors have added you to."}
          </p>
        </div>
        {role === "faculty" && !creating && (
          <button onClick={() => setCreating(true)} className="h-10 rounded-xl bg-brand px-4 text-[14px] font-medium text-white transition-opacity hover:opacity-90">
            New classroom
          </button>
        )}
      </header>

      {creating && <CreateForm onClose={() => setCreating(false)} />}

      <section className="mt-10">
        {!ready ? null : mine.length ? (
          <ul className="card overflow-hidden px-1 [&>li:first-child>a]:border-t-0">
            {mine.map((c) => {
              const last = c.posts[0];
              return (
                <li key={c.id}>
                  <Link href={`/classrooms/${c.id}`} className="group grid gap-x-6 gap-y-1 border-t border-line px-2 py-5 transition-colors hover:bg-sunken sm:grid-cols-[1fr_auto]">
                    <div className="min-w-0">
                      <p className="font-mono text-[12px] text-brand-ink">{c.courseCode ?? "General"}</p>
                      <p className="mt-1 text-[18px] font-semibold tracking-[-0.01em] text-ink">{c.name}</p>
                      <p className="text-[13px] text-muted">{c.section}</p>
                      {last && <p className="mt-2 truncate text-[14px] text-ink-2">{last.text}</p>}
                    </div>
                    <div className="flex gap-6 font-mono text-[12px] text-muted sm:flex-col sm:items-end sm:gap-1 sm:pt-5">
                      <span>{c.members.length} {c.members.length === 1 ? "student" : "students"}</span>
                      {last && <span>updated {timeAgo(last.createdAt)}</span>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="card py-14 text-center">
            <p className="text-[18px] font-semibold text-ink">
              {role === "faculty" ? "You haven't created any classrooms yet." : "You're not in any classrooms yet."}
            </p>
            <p className="mx-auto mt-1.5 max-w-[46ch] text-[14px] text-muted">
              {role === "faculty"
                ? "Create one, then add students using their @lnmiit.ac.in email."
                : `When an instructor adds ${email} to a classroom, it will show up here.`}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function CreateForm({ onClose }: { onClose: () => void }) {
  const { email } = useApp();
  const { create } = useClassrooms();
  const router = useRouter();
  const CIFS = useCourses();
  const [course, setCourse] = useState("");
  const [name, setName] = useState("");
  const [section, setSection] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim() || CIFS.find((c) => c.code === course)?.title || "";
    if (!n) return;
    const room = create({ name: n, section: section.trim() || "All sections", courseCode: course || undefined, owner: email });
    router.push(`/classrooms/${room.id}`);
  }

  const input = "h-10 w-full rounded-xl border border-line-strong bg-surface px-3 text-[14.5px] text-ink outline-none transition-colors placeholder:text-muted focus:border-brand focus:ring-[3px] focus:ring-brand/15";

  return (
    <form onSubmit={submit} className="card mt-8 p-5 animate-rise sm:p-6">
      <p className="text-[16px] font-semibold text-ink">New classroom</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">Course</span>
          <select
            value={course}
            onChange={(e) => {
              setCourse(e.target.value);
              const t = CIFS.find((c) => c.code === e.target.value)?.title;
              if (t && !name) setName(t);
            }}
            className={`${input} mt-1.5`}
          >
            <option value="">Not linked to a course</option>
            {CIFS.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.title}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="label">Classroom name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Software Engineering" className={`${input} mt-1.5`} required={!course} />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">Section or batch</span>
          <input value={section} onChange={(e) => setSection(e.target.value)} placeholder="e.g. B.Tech CSE · Section A" className={`${input} mt-1.5`} />
        </label>
      </div>
      <div className="mt-5 flex items-center gap-4">
        <button type="submit" className="h-10 rounded-xl bg-brand px-4 text-[14px] font-medium text-white hover:opacity-90">Create classroom</button>
        <button type="button" onClick={onClose} className="text-[14px] text-muted hover:text-ink">Cancel</button>
      </div>
    </form>
  );
}
