"use client";
import { useEffect, useRef, useState } from "react";
import type { AgentEvent } from "@/types";
import { api } from "@/lib/api";

interface Props {
  events: AgentEvent[];
  projectId: string;
  token: string;
}

export default function TerminalPanel({ events, projectId, token }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<import("xterm").Terminal | null>(null);
  const fitRef = useRef<import("xterm-addon-fit").FitAddon | null>(null);
  const [cmdInput, setCmdInput] = useState("");
  const [running, setRunning] = useState(false);
  const seenIds = useRef(new Set<string>());

  useEffect(() => {
    if (!containerRef.current || typeof window === "undefined") return;

    import("xterm").then(({ Terminal }) =>
      import("xterm-addon-fit").then(({ FitAddon }) =>
        import("xterm-addon-web-links").then(({ WebLinksAddon }) => {
          if (termRef.current) return;

          const term = new Terminal({
            theme: {
              background: "#0a0e1a",
              foreground: "#cdd6f4",
              cursor: "#cba6f7",
              black: "#1e1e2e",
              brightBlack: "#585b70",
              red: "#f38ba8",
              brightRed: "#f38ba8",
              green: "#a6e3a1",
              brightGreen: "#a6e3a1",
              yellow: "#f9e2af",
              brightYellow: "#f9e2af",
              blue: "#89b4fa",
              brightBlue: "#89b4fa",
              magenta: "#cba6f7",
              brightMagenta: "#cba6f7",
              cyan: "#89dceb",
              brightCyan: "#89dceb",
              white: "#cdd6f4",
              brightWhite: "#cdd6f4",
            },
            fontFamily: "JetBrains Mono, monospace",
            fontSize: 12,
            lineHeight: 1.4,
            cursorBlink: true,
            allowTransparency: true,
            scrollback: 5000,
          });

          const fit = new FitAddon();
          term.loadAddon(fit);
          term.loadAddon(new WebLinksAddon());
          term.open(containerRef.current!);
          fit.fit();

          termRef.current = term;
          fitRef.current = fit;

          term.writeln("\x1b[1;35m╔══════════════════════════════╗\x1b[0m");
          term.writeln("\x1b[1;35m║  Agentic Builder Terminal     ║\x1b[0m");
          term.writeln("\x1b[1;35m╚══════════════════════════════╝\x1b[0m");
          term.writeln("");

          const observer = new ResizeObserver(() => fit.fit());
          if (containerRef.current) observer.observe(containerRef.current);
          return () => observer.disconnect();
        })
      )
    );

    return () => {
      termRef.current?.dispose();
      termRef.current = null;
    };
  }, []);

  // Write new terminal events
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;

    const termEvents = events.filter((e) => e.type === "terminal");
    for (const ev of termEvents) {
      const key = ev.id || ev.content.slice(0, 40);
      if (seenIds.current.has(key)) continue;
      seenIds.current.add(key);

      const lines = ev.content.split("\n");
      for (const line of lines) {
        if (line.startsWith("$")) {
          term.writeln(`\x1b[1;36m${line}\x1b[0m`);
        } else if (line.includes("error") || line.includes("Error") || line.includes("failed")) {
          term.writeln(`\x1b[31m${line}\x1b[0m`);
        } else if (line.includes("success") || line.includes("✓") || line.includes("done")) {
          term.writeln(`\x1b[32m${line}\x1b[0m`);
        } else {
          term.writeln(line);
        }
      }
    }
  }, [events]);

  async function runCommand() {
    if (!cmdInput.trim() || running) return;
    const cmd = cmdInput.trim();
    setCmdInput("");
    setRunning(true);
    termRef.current?.writeln(`\x1b[1;36m$ ${cmd}\x1b[0m`);
    try {
      const result = await api.post<{ output: string; exitCode: number }>(
        "/agent/run-command",
        { projectId, command: cmd },
        token
      );
      const color = result.exitCode === 0 ? "" : "\x1b[31m";
      const reset = result.exitCode === 0 ? "" : "\x1b[0m";
      result.output.split("\n").forEach((line) => termRef.current?.writeln(`${color}${line}${reset}`));
    } catch (e) {
      const err = e as { message?: string };
      termRef.current?.writeln(`\x1b[31mError: ${err.message}\x1b[0m`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex flex-col h-full bg-[#0a0e1a]">
      <div ref={containerRef} className="flex-1 overflow-hidden" />
      <div className="flex items-center gap-2 px-3 py-2 border-t border-border bg-[#0a0e1a] shrink-0">
        <span className="text-primary font-mono text-xs shrink-0">$</span>
        <input
          value={cmdInput}
          onChange={(e) => setCmdInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") runCommand(); }}
          placeholder="Run a command in the project sandbox..."
          disabled={running}
          className="flex-1 bg-transparent text-foreground font-mono text-xs focus:outline-none placeholder:text-muted-foreground/40 disabled:opacity-40"
        />
        {running && <div className="w-3 h-3 border border-primary border-t-transparent rounded-full animate-spin shrink-0" />}
      </div>
    </div>
  );
}
