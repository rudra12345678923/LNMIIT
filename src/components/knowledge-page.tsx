"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import { BadgeCheck, FileCode2, Maximize2, Minus, Plus, Search, ShieldQuestion, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers";
import { useKnowledge } from "@/lib/knowledge";
import type { GraphNode, KnowledgeGraph, TrustTier } from "@/lib/graph-types";
import { PageHeader } from "@/components/page-header";

const TYPES: { type: string; label: string; color: string; r: number }[] = [
  { type: "Course", label: "Courses", color: "#1b9ad8", r: 9 },
  { type: "Syllabus Unit", label: "Units", color: "#7cc4ea", r: 5 },
  { type: "Topic", label: "Topics", color: "#aab4c3", r: 3.2 },
  { type: "Course Outcome", label: "Outcomes", color: "#f26a35", r: 4 },
  { type: "Book", label: "Books", color: "#5b6b86", r: 5 },
  { type: "Department", label: "Departments", color: "#0d79b3", r: 7 },
  { type: "Classroom", label: "Classrooms", color: "#f5a37f", r: 6 },
];
const STYLE = Object.fromEntries(TYPES.map((t) => [t.type, t]));
const styleOf = (type: string) => STYLE[type] ?? { type, label: type, color: "#8a93a1", r: 4 };

const TRUST: Record<TrustTier, { label: string; icon: typeof BadgeCheck; cls: string }> = {
  "human-reviewed": { label: "Reviewed by faculty", icon: BadgeCheck, cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  "machine-confirmed": { label: "Machine-checked", icon: Sparkles, cls: "bg-brand-soft text-brand-ink" },
  unverified: { label: "Not reviewed yet", icon: ShieldQuestion, cls: "bg-sunken text-muted" },
};

type SimNode = SimulationNodeDatum & { id: string; type: string };

function layout(graph: KnowledgeGraph) {
  const nodes: SimNode[] = graph.nodes.map((n, i) => {
    const a = (i / graph.nodes.length) * Math.PI * 2;
    return { id: n.id, type: n.type, x: Math.cos(a) * 300, y: Math.sin(a) * 300 };
  });
  type L = { source: string | SimNode; target: string | SimNode };
  const links: L[] = graph.edges.map((e) => ({ source: e.source, target: e.target }));
  const sim = forceSimulation(nodes)
    .force("link", forceLink<SimNode, L>(links).id((d) => d.id).distance((l) => {
      const s = (l.source as SimNode).type, t = (l.target as SimNode).type;
      return s === "Course" && t === "Course" ? 120 : t === "Topic" || s === "Topic" ? 22 : 45;
    }).strength(0.7))
    .force("charge", forceManyBody<SimNode>().strength((d) => (d.type === "Course" ? -260 : d.type === "Topic" ? -18 : -60)))
    .force("collide", forceCollide<SimNode>((d) => styleOf(d.type).r + 2))
    .force("center", forceCenter(0, 0))
    // Mild gravity keeps unconnected departments (HSS, physics) from drifting off.
    .force("x", forceX<SimNode>(0).strength(0.05))
    .force("y", forceY<SimNode>(0).strength(0.05))
    .stop();
  for (let i = 0; i < 320; i++) sim.tick();
  return new Map(nodes.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]));
}

export function KnowledgePage() {
  const { graph: slim, setKnowledge } = useKnowledge();
  const { role, email } = useApp();
  const [graph, setGraph] = useState<KnowledgeGraph>(slim);
  // With the full catalogue (2,000+ concepts) the overview starts with topics
  // and outcomes hidden; their chips bring them back.
  const [hidden, setHidden] = useState<string[]>(() => (slim.nodes.length > 600 ? ["Topic", "Course Outcome"] : []));
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [showSource, setShowSource] = useState(false);

  // The layout ships without concept bodies; fetch the full bundle here.
  useEffect(() => {
    fetch("/api/knowledge", { cache: "no-store" }).then((r) => r.json()).then((k) => { setGraph(k.graph); setKnowledge(k); }).catch(() => {});
    const f = new URLSearchParams(window.location.search).get("focus");
    if (f) setSelected(f);
  }, [setKnowledge]);
  useEffect(() => setShowSource(false), [selected]);

  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const visible = (n?: GraphNode) => !!n && !hidden.includes(n.type);
  // A node picked from search or a link is always shown, even if its type is hidden.
  useEffect(() => {
    const t = selected ? byId.get(selected)?.type : undefined;
    if (t && hidden.includes(t)) setHidden((h) => h.filter((x) => x !== t));
  }, [selected, byId, hidden]);
  // Lay out only what is shown, and only again when the shape changes (the
  // fetched bundle has the same nodes as the one the page was rendered with).
  const shape = `${hidden.join()}|${graph.nodes.length}|${graph.edges.length}`;
  const pos = useMemo(() => {
    const keep = new Set(graph.nodes.filter((n) => !hidden.includes(n.type)).map((n) => n.id));
    return layout({ ...graph, nodes: graph.nodes.filter((n) => keep.has(n.id)), edges: graph.edges.filter((e) => keep.has(e.source) && keep.has(e.target)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape]);

  const neighbours = useMemo(() => {
    const focus = hover ?? selected;
    if (!focus) return null;
    const s = new Set([focus]);
    for (const e of graph.edges) {
      if (e.source === focus) s.add(e.target);
      if (e.target === focus) s.add(e.source);
    }
    return s;
  }, [hover, selected, graph]);

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return graph.nodes.filter((n) => n.title.toLowerCase().includes(t) || n.id.includes(t)).slice(0, 8);
  }, [q, graph]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const n of graph.nodes) c[n.type] = (c[n.type] ?? 0) + 1;
    return c;
  }, [graph]);

  const node = selected ? byId.get(selected) : undefined;

  return (
    <div className="mx-auto max-w-[1180px] px-5 pb-20 pt-10 sm:px-8">
      <PageHeader
        title="Knowledge graph"
        subtitle="Every CIF becomes connected concepts: courses, syllabus units, topics, outcomes and books. The assistant answers by following these links instead of searching text."
      />

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {TYPES.filter((t) => counts[t.type]).map((t) => {
          const off = hidden.includes(t.type);
          return (
            <button
              key={t.type}
              onClick={() => setHidden((h) => (off ? h.filter((x) => x !== t.type) : [...h, t.type]))}
              className={clsx(
                "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors",
                off ? "border-line text-muted" : "border-line-strong bg-surface text-ink shadow-sm",
              )}
            >
              <span className="size-2.5 rounded-full" style={{ background: off ? "var(--line-strong)" : t.color }} />
              {t.label}
              <span className="font-mono text-[11.5px] text-muted">{counts[t.type]}</span>
            </button>
          );
        })}
        <div className="relative ml-auto w-full sm:w-[260px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a course, topic or book"
            className="h-9 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-[13.5px] text-ink outline-none placeholder:text-muted focus:border-brand/60 focus:ring-4 focus:ring-brand/10"
          />
          {matches.length > 0 && (
            <ul className="absolute right-0 top-11 z-20 w-full overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-lg">
              {matches.map((m) => (
                <li key={m.id}>
                  <button onClick={() => { setSelected(m.id); setQ(""); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-sunken">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: styleOf(m.type).color }} />
                    <span className="truncate text-ink">{m.title}</span>
                    <span className="ml-auto shrink-0 text-[11.5px] text-muted">{m.type}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_340px]">
        <GraphCanvas
          graph={graph}
          pos={pos}
          visible={visible}
          neighbours={neighbours}
          focus={hover ?? selected}
          selected={selected}
          onSelect={setSelected}
          onHover={setHover}
        />

        <aside className="card h-fit p-5 lg:max-h-[600px] lg:overflow-y-auto scrollbar-thin">
          {node ? (
            <Details
              node={node}
              graph={graph}
              byId={byId}
              onSelect={setSelected}
              onClose={() => setSelected(null)}
              showSource={showSource}
              setShowSource={setShowSource}
              canReview={role === "faculty"}
              onReview={async () => {
                const r = await fetch("/api/knowledge/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: node.id, by: email }) });
                if (r.ok) { const { knowledge } = await r.json(); setGraph(knowledge.graph); setKnowledge(knowledge); }
              }}
            />
          ) : (
            <div>
              <p className="text-[15px] font-semibold text-ink">How it works</p>
              <ol className="mt-3 space-y-3 text-[13.5px] leading-relaxed text-ink-2">
                <li><span className="font-medium text-ink">1. A CIF is shared</span> in a classroom (or uploaded in bulk).</li>
                <li><span className="font-medium text-ink">2. It is read</span> into course, units, topics, outcomes and books.</li>
                <li><span className="font-medium text-ink">3. Each becomes a Markdown file</span> in an Open Knowledge Format bundle, linked to the others.</li>
                <li><span className="font-medium text-ink">4. Shared topics and books</span> connect courses automatically.</li>
              </ol>
              <p className="mt-4 text-[12.5px] text-muted">Click any node to see what it links to and where it came from.</p>
              <div className="mt-5 grid grid-cols-2 gap-2 text-center">
                <Stat n={graph.nodes.length} label="concepts" />
                <Stat n={graph.edges.length} label="links" />
              </div>
            </div>
          )}
        </aside>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-[15px] font-semibold text-ink">Recent changes</h2>
          {graph.log.length ? (
            <div className="mt-3 space-y-4">
              {graph.log.slice(0, 3).map((d) => (
                <div key={d.date}>
                  <p className="font-mono text-[11.5px] text-muted">{new Date(d.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
                  <ul className="mt-1.5 space-y-1.5">
                    {d.entries.slice(0, 6).map((e, i) => <li key={i} className="text-[13.5px] leading-relaxed text-ink-2">{e.replace(/`/g, "")}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[13.5px] text-muted">Nothing yet.</p>
          )}
        </section>
        <section className="card p-5">
          <h2 className="text-[15px] font-semibold text-ink">Bundle health</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-[13.5px]">
            <dt className="text-muted">Format</dt><dd className="text-ink">Open Knowledge Format v{graph.okfVersion}</dd>
            <dt className="text-muted">Stored in</dt><dd className="font-mono text-[12.5px] text-ink">knowledge/</dd>
            <dt className="text-muted">Reviewed</dt><dd className="text-ink">{graph.nodes.filter((n) => n.trust === "human-reviewed").length} of {graph.nodes.length} concepts</dd>
            <dt className="text-muted">Problems</dt>
            <dd className={graph.issues.length ? "text-orange" : "text-ink"}>{graph.issues.length ? `${graph.issues.length} (broken links or invalid files)` : "None"}</dd>
          </dl>
          {graph.issues.length > 0 && (
            <ul className="mt-3 space-y-1 font-mono text-[11.5px] text-muted">{graph.issues.slice(0, 5).map((i) => <li key={i}>{i}</li>)}</ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="rounded-xl bg-sunken py-3">
      <p className="text-[20px] font-semibold text-ink">{n}</p>
      <p className="text-[12px] text-muted">{label}</p>
    </div>
  );
}

function GraphCanvas({
  graph, pos, visible, neighbours, focus, selected, onSelect, onHover,
}: {
  graph: KnowledgeGraph;
  pos: Map<string, { x: number; y: number }>;
  visible: (n?: GraphNode) => boolean;
  neighbours: Set<string> | null;
  focus: string | null;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [size, setSize] = useState({ w: 800, h: 600 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);

  const fit = () => {
    const pts = [...pos.values()];
    if (!pts.length) return;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const w = Math.max(...xs) - Math.min(...xs) + 80, h = Math.max(...ys) - Math.min(...ys) + 80;
    const box = ref.current?.getBoundingClientRect();
    const k = Math.min((box?.width ?? 800) / w, (box?.height ?? 560) / h, 2);
    setView({ x: -((Math.max(...xs) + Math.min(...xs)) / 2) * k, y: -((Math.max(...ys) + Math.min(...ys)) / 2) * k, k });
  };
  useEffect(fit, [pos]);

  // Centre on a node picked from search or a "View in graph" link.
  useEffect(() => {
    const p = selected ? pos.get(selected) : undefined;
    if (p) setView((v) => ({ ...v, x: -p.x * Math.max(v.k, 1.4), y: -p.y * Math.max(v.k, 1.4), k: Math.max(v.k, 1.4) }));
  }, [selected, pos]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const mx = e.clientX - box.left - box.width / 2, my = e.clientY - box.top - box.height / 2;
      setView((v) => {
        const k = Math.min(6, Math.max(0.25, v.k * Math.exp(-e.deltaY * 0.0015)));
        return { k, x: mx - ((mx - v.x) / v.k) * k, y: my - ((my - v.y) / v.k) * k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const edges = graph.edges.filter((e) => visible(byId.get(e.source)) && visible(byId.get(e.target)));
  const nodes = graph.nodes.filter((n) => visible(n));
  // Draw quiet nodes first so highlighted ones sit on top.
  const ordered = neighbours ? [...nodes.filter((n) => !neighbours.has(n.id)), ...nodes.filter((n) => neighbours.has(n.id))] : nodes;

  return (
    <div className="card relative overflow-hidden">
      <svg
        ref={ref}
        className="block h-[440px] w-full cursor-grab touch-none select-none bg-[radial-gradient(var(--line)_1px,transparent_1px)] [background-size:22px_22px] active:cursor-grabbing sm:h-[600px]"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; (e.target as Element).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x, dy = e.clientY - d.y;
          if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
          d.x = e.clientX; d.y = e.clientY;
          if (d.moved) setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) {
            const id = (e.target as Element).closest("[data-id]")?.getAttribute("data-id");
            onSelect(id ?? null);
          }
        }}
      >
        <g transform={`translate(${size.w / 2 + view.x},${size.h / 2 + view.y}) scale(${view.k})`}>
          {edges.map((e, i) => {
            const a = pos.get(e.source), b = pos.get(e.target);
            if (!a || !b) return null;
            const on = !!focus && (e.source === focus || e.target === focus);
            return (
              <line
                key={i}
                x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke={on ? "var(--brand)" : "var(--line-strong)"}
                strokeOpacity={focus ? (on ? 0.8 : 0.15) : 0.55}
                strokeWidth={(on ? 1.4 : 0.8) / Math.sqrt(view.k)}
              />
            );
          })}
          {ordered.map((n) => {
            const p = pos.get(n.id);
            if (!p) return null;
            const s = styleOf(n.type);
            const dim = neighbours && !neighbours.has(n.id);
            const isSel = n.id === selected;
            const showLabel = n.type === "Course" || n.type === "Department" || isSel || (neighbours?.has(n.id) && ["Book", "Classroom", "Department", "Syllabus Unit"].includes(n.type) && view.k > 1.6) || (view.k > 2.2 && n.type !== "Topic") || (view.k > 3.2);
            return (
              <g key={n.id} data-id={n.id} transform={`translate(${p.x},${p.y})`} className="cursor-pointer" opacity={dim ? 0.2 : 1}
                onPointerEnter={() => onHover(n.id)} onPointerLeave={() => onHover(null)}>
                {isSel && <circle r={s.r + 5} fill="none" stroke={s.color} strokeOpacity={0.35} strokeWidth={3} />}
                <circle r={s.r} fill={s.color} stroke="var(--surface)" strokeWidth={1.5} />
                {showLabel && (
                  <text
                    y={-s.r - 5}
                    textAnchor="middle"
                    className="pointer-events-none fill-ink font-sans"
                    style={{ fontSize: (n.type === "Course" ? 12 : 10.5) / Math.sqrt(view.k), fontWeight: n.type === "Course" ? 600 : 500, paintOrder: "stroke", stroke: "var(--surface)", strokeWidth: 3 / Math.sqrt(view.k) }}
                  >
                    {n.type === "Course" ? (n.title.length > 26 ? `${n.title.slice(0, 24)}…` : n.title) : n.title.length > 30 ? `${n.title.slice(0, 28)}…` : n.title}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
        {[
          { icon: Plus, label: "Zoom in", f: () => setView((v) => ({ x: v.x * 1.3, y: v.y * 1.3, k: Math.min(6, v.k * 1.3) })) },
          { icon: Minus, label: "Zoom out", f: () => setView((v) => ({ x: v.x / 1.3, y: v.y / 1.3, k: Math.max(0.25, v.k / 1.3) })) },
          { icon: Maximize2, label: "Fit", f: fit },
        ].map(({ icon: Icon, label, f }) => (
          <button key={label} onClick={f} aria-label={label} className="grid size-9 place-items-center text-ink-2 hover:bg-sunken">
            <Icon className="size-4" />
          </button>
        ))}
      </div>
      <p className="pointer-events-none absolute bottom-3 left-4 text-[12px] text-muted">Scroll to zoom, drag to move</p>
    </div>
  );
}

function Details({
  node, graph, byId, onSelect, onClose, showSource, setShowSource, canReview, onReview,
}: {
  node: GraphNode;
  graph: KnowledgeGraph;
  byId: Map<string, GraphNode>;
  onSelect: (id: string) => void;
  onClose: () => void;
  showSource: boolean;
  setShowSource: (v: boolean) => void;
  canReview: boolean;
  onReview: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const s = styleOf(node.type);
  const trust = TRUST[node.trust];
  const group = (list: { label: string; id: string }[]) => {
    const m = new Map<string, string[]>();
    for (const x of list) m.set(x.label, [...(m.get(x.label) ?? []), x.id]);
    return [...m.entries()];
  };
  const outgoing = group(graph.edges.filter((e) => e.source === node.id).map((e) => ({ label: e.label, id: e.target })));
  const incoming = group(graph.edges.filter((e) => e.target === node.id).map((e) => ({ label: e.label, id: e.source })));
  const code = node.id.startsWith("courses/") ? node.id.split("/")[1].toUpperCase() : null;

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium text-white" style={{ background: s.color }}>
          {node.type}
        </span>
        <button onClick={onClose} aria-label="Close" className="grid size-7 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink">
          <X className="size-4" />
        </button>
      </div>
      <h2 className="mt-3 text-[19px] font-semibold leading-snug tracking-[-0.01em] text-ink">{node.title}</h2>
      {node.description && <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{node.description}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium", trust.cls)}>
          <trust.icon className="size-3.5" /> {trust.label}
        </span>
        {node.status && <span className="rounded-full bg-sunken px-2.5 py-1 text-[12px] text-ink-2">{node.status}</span>}
      </div>

      {code && (
        <Link href={`/courses/${code}`} className="mt-4 flex h-9 items-center justify-center rounded-xl bg-brand text-[13.5px] font-medium text-white hover:bg-brand-ink">
          Open course form
        </Link>
      )}
      {canReview && node.trust !== "human-reviewed" && (
        <button
          disabled={busy}
          onClick={async () => { setBusy(true); await onReview(); setBusy(false); }}
          className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-line text-[13.5px] font-medium text-ink-2 hover:bg-sunken disabled:opacity-50"
        >
          <BadgeCheck className="size-4" /> Mark as reviewed
        </button>
      )}

      {[["Links to", outgoing], ["Linked from", incoming]].map(([title, groups]) =>
        (groups as [string, string[]][]).length ? (
          <div key={title as string} className="mt-5">
            <p className="label">{title as string}</p>
            <div className="mt-2 space-y-3">
              {(groups as [string, string[]][]).map(([label, ids]) => (
                <div key={label}>
                  <p className="text-[12px] font-medium capitalize text-muted">{label} · {ids.length}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {ids.slice(0, 14).map((id) => {
                      const n = byId.get(id);
                      return (
                        <button key={id} onClick={() => onSelect(id)} className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-sunken px-2 py-1 text-left text-[12.5px] text-ink-2 hover:text-ink">
                          <span className="size-2 shrink-0 rounded-full" style={{ background: styleOf(n?.type ?? "").color }} />
                          <span className="truncate">{n?.title ?? id}</span>
                        </button>
                      );
                    })}
                    {ids.length > 14 && <span className="px-1 py-1 text-[12px] text-muted">+{ids.length - 14} more</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null,
      )}

      <div className="mt-5 border-t border-line pt-4">
        <p className="label">Provenance</p>
        <dl className="mt-2 space-y-1.5 text-[12.5px]">
          <div className="flex gap-2"><dt className="w-[72px] shrink-0 text-muted">File</dt><dd className="break-all font-mono text-ink-2">{node.id}.md</dd></div>
          {node.generatedBy && <div className="flex gap-2"><dt className="w-[72px] shrink-0 text-muted">Written by</dt><dd className="break-all font-mono text-ink-2">{node.generatedBy}</dd></div>}
          {node.generatedAt && <div className="flex gap-2"><dt className="w-[72px] shrink-0 text-muted">On</dt><dd className="text-ink-2">{new Date(node.generatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</dd></div>}
          {node.sources.map((src) => (
            <div key={src.resource} className="flex gap-2"><dt className="w-[72px] shrink-0 text-muted">Source</dt><dd className="break-all font-mono text-ink-2">{src.resource}</dd></div>
          ))}
        </dl>
        {node.body && (
          <button onClick={() => setShowSource(!showSource)} className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink">
            <FileCode2 className="size-3.5" /> {showSource ? "Hide" : "Show"} OKF file
          </button>
        )}
        {showSource && (
          <pre className="mt-2 max-h-[280px] overflow-auto whitespace-pre-wrap rounded-xl bg-sunken p-3 font-mono text-[11.5px] leading-relaxed text-ink-2 scrollbar-thin">{node.body.trim()}</pre>
        )}
      </div>
    </div>
  );
}
