import type { AgentEvent } from "@/types";

const AGENTS = ["architect", "planner", "backend", "frontend", "reviewer", "debugger"] as const;
const AGENT_COLORS: Record<string, string> = {
  architect: "bg-violet-500",
  planner: "bg-blue-500",
  backend: "bg-emerald-500",
  frontend: "bg-amber-500",
  reviewer: "bg-pink-500",
  debugger: "bg-red-500",
};
const AGENT_LABELS: Record<string, string> = {
  architect: "Arch", planner: "Plan", backend: "Back",
  frontend: "Front", reviewer: "Rev", debugger: "Debug",
};

export default function AgentStatusBar({ events }: { events: AgentEvent[] }) {
  const lastEvent = events[events.length - 1];
  const activeAgent = lastEvent?.agent;

  const agentActivity = new Map<string, number>();
  for (const ev of events) {
    agentActivity.set(ev.agent, (agentActivity.get(ev.agent) || 0) + 1);
  }

  if (events.length === 0) return null;

  return (
    <div className="h-8 border-b border-border bg-surface flex items-center gap-4 px-4 shrink-0 overflow-hidden">
      <div className="flex items-center gap-1.5 shrink-0">
        {AGENTS.map((agent) => {
          const isActive = agent === activeAgent;
          const count = agentActivity.get(agent) || 0;
          if (count === 0) return null;
          return (
            <div
              key={agent}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium transition-all ${
                isActive
                  ? `${AGENT_COLORS[agent].replace("bg-", "bg-").replace("500", "500/30")} text-foreground ring-1 ring-current`
                  : "text-muted-foreground/60"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${AGENT_COLORS[agent]} ${isActive ? "animate-pulse" : "opacity-40"}`}
              />
              {AGENT_LABELS[agent]}
            </div>
          );
        })}
      </div>
      {lastEvent && lastEvent.type !== "agent_switch" && (
        <span className="text-xs text-muted-foreground truncate min-w-0">
          {lastEvent.content.slice(0, 80)}
          {lastEvent.content.length > 80 ? "…" : ""}
        </span>
      )}
    </div>
  );
}
