"use client";

import React from "react";

type VillageNode = {
  id: string;
  title: string;
  subtitle: string;
  x: number;
  y: number;
  tone: string;
};

const nodes: VillageNode[] = [
  {
    id: "welcome",
    title: "Welcome Hub",
    subtitle: "event questions, onboarding, local context",
    x: 48,
    y: 22,
    tone: "from-pink-300 to-orange-200",
  },
  {
    id: "coordination",
    title: "Coordination Commons",
    subtitle: "agent-to-agent matching and requests",
    x: 25,
    y: 46,
    tone: "from-sky-300 to-indigo-300",
  },
  {
    id: "deliberation",
    title: "Deliberation Garden",
    subtitle: "sensemaking, proposals, plural decisions",
    x: 70,
    y: 48,
    tone: "from-emerald-300 to-teal-200",
  },
  {
    id: "capital",
    title: "Capital Pool",
    subtitle: "wallet-ready allocation experiments",
    x: 46,
    y: 72,
    tone: "from-violet-300 to-fuchsia-300",
  },
];

export default function EdgeVillageMap() {
  return (
    <section className="h-full w-full overflow-y-auto bg-[#11121d] px-5 py-6 text-white">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 shadow-2xl shadow-black/30">
          <p className="text-xs uppercase tracking-[0.35em] text-pink-200/80">
            Edge Esmeralda Demo
          </p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight md:text-5xl">
            Agent Village Map
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300 md:text-base">
            Imagine Loob running across a month-long popup village in Healdsburg:
            every participant has a playful companion that can answer event
            questions, find collaborators, join deliberation, and prepare
            wallet-ready allocation proposals for human review.
          </p>
        </div>

        <div className="relative min-h-[520px] overflow-hidden rounded-[2rem] border border-white/10 bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.16),_transparent_35%),linear-gradient(135deg,_#171827,_#0c0d14)] p-4">
          <svg
            className="absolute inset-0 h-full w-full opacity-40"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M48 22 C36 30 30 37 25 46" stroke="#f9a8d4" strokeWidth="0.5" fill="none" />
            <path d="M48 22 C58 30 65 38 70 48" stroke="#f9a8d4" strokeWidth="0.5" fill="none" />
            <path d="M25 46 C35 58 39 65 46 72" stroke="#f9a8d4" strokeWidth="0.5" fill="none" />
            <path d="M70 48 C62 59 54 65 46 72" stroke="#f9a8d4" strokeWidth="0.5" fill="none" />
            <path d="M25 46 C40 39 55 39 70 48" stroke="#f9a8d4" strokeWidth="0.35" fill="none" strokeDasharray="2 2" />
          </svg>

          <div className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-white/[0.03]" />
          <div className="absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-pink-200/20 bg-pink-200/[0.04]" />

          {nodes.map((node) => (
            <article
              key={node.id}
              className="absolute w-56 -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-white/10 bg-slate-950/80 p-4 shadow-xl shadow-black/30 backdrop-blur"
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
            >
              <div className={`mb-3 h-10 w-10 rounded-2xl bg-gradient-to-br ${node.tone}`} />
              <h2 className="text-lg font-semibold">{node.title}</h2>
              <p className="mt-1 text-xs leading-5 text-slate-300">{node.subtitle}</p>
            </article>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {[
            ["Ask", "What sessions should I attend if I care about governance and AI?"],
            ["Coordinate", "Find someone with AV gear and propose a fair trade."],
            ["Deliberate", "Summarize arguments for a capital allocation proposal."],
          ].map(([label, copy]) => (
            <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <div className="text-sm font-semibold text-pink-200">{label}</div>
              <p className="mt-2 text-sm leading-6 text-slate-300">{copy}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
