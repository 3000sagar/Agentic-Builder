"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { AgentEvent, Project } from "@/types";
import { Send, Zap, Play } from "lucide-react";
import AgentBadge from "./AgentBadge";
import { cn } from "@/lib/utils";

const AGENT_COLORS = {
  architect: "text-violet-400",
  planner: "text-blue-400",
  backend: "text-emerald-400",
  frontend: "text-amber-400",
  reviewer: "text-pink-400",
  debugger: "text-red-400",
};

interface Props {
  projectId: string;
  token: string;
  events: AgentEvent[];
  buildStarted: boolean;
  onStartBuild: () => void;
  project: Project;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

export default function ChatPanel({ projectId, token, events, buildStarted, onStartBuild, project }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [tab, setTab] = useState<"activity" | "chat">("activity");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events, messages]);

  async function sendChat() {
    if (!input.trim() || sending) return;
    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: "user", content: input };
    const assistantMsg: ChatMessage = { id: crypto.randomUUID(), role: "assistant", content: "", streaming: true };
    setMessages((m) => [...m, userMsg, assistantMsg]);
    setInput("");
    setSending(true);

    try {
      const stream = api.streamChat("/agent/chat", { projectId, message: input }, token);
      for await (const chunk of stream) {
        setMessages((m) =>
          m.map((msg) =>
            msg.id === assistantMsg.id ? { ...msg, content: msg.content + chunk } : msg
          )
        );
      }
      setMessages((m) =>
        m.map((msg) => (msg.id === assistantMsg.id ? { ...msg, streaming: false } : msg))
      );
    } catch (e) {
      const err = e as { message?: string };
      setMessages((m) =>
        m.map((msg) =>
          msg.id === assistantMsg.id
            ? { ...msg, content: `Error: ${err.message}`, streaming: false }
            : msg
        )
      );
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendChat();
    }
  }

  const filteredEvents = events.filter((e) => e.type !== "thinking" || e.content.length > 60);

  return (
    <div className="flex flex-col h-full">
      {/* Tab bar */}
      <div className="flex border-b border-border shrink-0">
        {(["activity", "chat"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "flex-1 py-2.5 text-xs font-medium transition-colors capitalize",
              tab === t ? "text-foreground border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t === "activity" ? "Agent Activity" : "Ask AI"}
          </button>
        ))}
      </div>

      {tab === "activity" ? (
        <>
          <div className="flex-1 overflow-y-auto p-3 space-y-1 font-mono text-xs">
            {!buildStarted && events.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full gap-4 pb-8">
                <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <Zap className="w-6 h-6 text-primary" />
                </div>
                <div className="text-center">
                  <p className="text-foreground font-medium text-sm font-sans">Ready to build</p>
                  <p className="text-muted-foreground text-xs mt-1 font-sans">{project.description.slice(0, 80)}{project.description.length > 80 ? "..." : ""}</p>
                </div>
                <button
                  onClick={onStartBuild}
                  className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-medium hover:bg-primary/90 transition-colors font-sans"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start Autonomous Build
                </button>
              </div>
            )}

            {filteredEvents.map((ev, i) => (
              <div key={ev.id || i} className={cn("animate-fade-in", ev.type === "agent_switch" && "mt-3")}>
                {ev.type === "agent_switch" && (
                  <AgentBadge agent={ev.agent} />
                )}
                {ev.type === "file_created" && (
                  <div className="flex items-center gap-1.5 text-emerald-400 py-0.5">
                    <span className="text-muted-foreground">+</span>
                    <span>{ev.content}</span>
                  </div>
                )}
                {ev.type === "terminal" && (
                  <div className={cn("py-0.5 whitespace-pre-wrap break-all", ev.content.startsWith("$") ? "text-muted-foreground" : "text-foreground/70")}>
                    {ev.content}
                  </div>
                )}
                {ev.type === "plan" && (
                  <div className={cn("py-0.5", AGENT_COLORS[ev.agent])}>
                    {ev.content}
                  </div>
                )}
                {ev.type === "thinking" && ev.content.length > 60 && (
                  <div className="py-0.5 text-muted-foreground/80 whitespace-pre-wrap break-words">
                    {ev.content}
                  </div>
                )}
                {ev.type === "error" && (
                  <div className="py-0.5 text-red-400 whitespace-pre-wrap">⚠ {ev.content}</div>
                )}
                {ev.type === "done" && (
                  <div className="flex items-center gap-1.5 text-emerald-400 font-medium mt-2 font-sans">
                    ✓ {ev.content}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        </>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.length === 0 && (
              <div className="text-center text-muted-foreground text-xs pt-8">
                Ask any agent to explain, modify, or debug the project
              </div>
            )}
            {messages.map((msg) => (
              <div key={msg.id} className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[90%] rounded-xl px-3 py-2 text-xs whitespace-pre-wrap break-words",
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-surface text-foreground border border-border"
                  )}
                >
                  {msg.content}
                  {msg.streaming && <span className="cursor-blink" />}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          <div className="p-3 border-t border-border shrink-0">
            <div className="flex gap-2 items-end">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Ask about the project..."
                rows={2}
                className="flex-1 bg-input border border-border rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring resize-none"
              />
              <button
                onClick={sendChat}
                disabled={sending || !input.trim()}
                className="p-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-40 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
