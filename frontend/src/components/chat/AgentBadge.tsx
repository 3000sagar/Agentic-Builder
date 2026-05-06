import type { AgentEvent } from "@/types";

const AGENT_META: Record<string, { label: string; color: string; bg: string }> = {
  architect: { label: "Architect", color: "text-violet-300", bg: "bg-violet-500/20 border-violet-500/30" },
  planner: { label: "Planner", color: "text-blue-300", bg: "bg-blue-500/20 border-blue-500/30" },
  backend: { label: "Backend Dev", color: "text-emerald-300", bg: "bg-emerald-500/20 border-emerald-500/30" },
  frontend: { label: "Frontend Dev", color: "text-amber-300", bg: "bg-amber-500/20 border-amber-500/30" },
  reviewer: { label: "Reviewer", color: "text-pink-300", bg: "bg-pink-500/20 border-pink-500/30" },
  debugger: { label: "Debugger", color: "text-red-300", bg: "bg-red-500/20 border-red-500/30" },
};

export default function AgentBadge({ agent }: { agent: AgentEvent["agent"] }) {
  const meta = AGENT_META[agent] || { label: agent, color: "text-muted-foreground", bg: "bg-muted border-border" };
  return (
    <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-medium font-sans ${meta.color} ${meta.bg} mb-1`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse-slow" />
      {meta.label}
    </div>
  );
}
