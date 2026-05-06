"use client";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store";
import { useBuildStore } from "@/lib/buildStore";
import { useWebSocket } from "@/hooks/useWebSocket";
import { api } from "@/lib/api";
import ChatPanel from "@/components/chat/ChatPanel";
import FileTree from "@/components/filetree/FileTree";
import CodeViewer from "@/components/filetree/CodeViewer";
import TerminalPanel from "@/components/terminal/TerminalPanel";
import BuildHeader from "@/components/ui/BuildHeader";
import AgentStatusBar from "@/components/ui/AgentStatusBar";
import type { Project } from "@/types";

type RightTab = "files" | "terminal";

export default function BuildPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;
  const { token } = useAuthStore();
  const { events, addEvent, setFiles, activeFile, setActiveFile } = useBuildStore();
  const [project, setProject] = useState<Project | null>(null);
  const [rightTab, setRightTab] = useState<RightTab>("files");
  const [buildStarted, setBuildStarted] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(240);
  const dragging = useRef(false);

  const { sendMessage, connected } = useWebSocket({
    token: token!,
    onMessage: (msg) => {
      if (msg.type === "agent_event") {
        addEvent(msg.payload);
        if (msg.payload.type === "file_created") {
          loadFiles();
        }
      }
      if (msg.type === "build_started") {
        setBuildStarted(true);
      }
    },
  });

  useEffect(() => {
    if (!token) { router.replace("/auth"); return; }
    loadProject();
  }, [token, projectId]);

  async function loadProject() {
    try {
      const p = await api.get<Project>(`/projects/${projectId}`, token!);
      setProject(p);
      if (p.status === "building") setBuildStarted(true);
      if (p.status === "completed") {
        loadFiles();
        // Load past events
        const evts = await api.get<unknown[]>(`/projects/${projectId}/events`, token!);
        evts.forEach((e) => addEvent(e));
      }
    } catch {
      router.replace("/dashboard");
    }
  }

  async function loadFiles() {
    try {
      const files = await api.get<{ path: string; language: string }[]>(`/files/${projectId}`, token!);
      setFiles(files);
    } catch { /* ignore */ }
  }

  function startBuild() {
    sendMessage("start_build", { projectId });
  }

  // Sidebar drag resize
  function onMouseDown(e: React.MouseEvent) {
    dragging.current = true;
    e.preventDefault();
  }
  useEffect(() => {
    function onMove(e: MouseEvent) {
      if (!dragging.current) return;
      setSidebarWidth(Math.max(160, Math.min(400, e.clientX)));
    }
    function onUp() { dragging.current = false; }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
  }, []);

  if (!project) return (
    <div className="h-screen w-screen bg-background flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="h-screen w-screen bg-background flex flex-col overflow-hidden">
      <BuildHeader project={project} connected={connected} onBack={() => router.push("/dashboard")} />
      <AgentStatusBar events={events} />

      <div className="flex flex-1 overflow-hidden">
        {/* LEFT: Chat */}
        <div className="flex flex-col border-r border-border overflow-hidden" style={{ width: sidebarWidth }}>
          <ChatPanel
            projectId={projectId}
            token={token!}
            events={events}
            buildStarted={buildStarted}
            onStartBuild={startBuild}
            project={project}
          />
        </div>

        {/* Drag handle */}
        <div
          className="w-1 cursor-col-resize hover:bg-primary/40 transition-colors bg-border shrink-0"
          onMouseDown={onMouseDown}
        />

        {/* RIGHT: File tree + editor + terminal */}
        <div className="flex flex-1 overflow-hidden">
          {/* File tree sidebar */}
          <div className="w-56 border-r border-border overflow-hidden flex flex-col shrink-0">
            <FileTree projectId={projectId} token={token!} activeFile={activeFile} onSelectFile={setActiveFile} />
          </div>

          {/* Main right area */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Tabs */}
            <div className="flex border-b border-border shrink-0">
              {(["files", "terminal"] as RightTab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setRightTab(tab)}
                  className={`px-4 py-2 text-xs font-medium transition-colors capitalize ${
                    rightTab === tab
                      ? "text-foreground border-b-2 border-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab === "files" ? "Editor" : "Terminal"}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-hidden">
              {rightTab === "files" ? (
                <CodeViewer projectId={projectId} token={token!} filePath={activeFile} />
              ) : (
                <TerminalPanel events={events} projectId={projectId} token={token!} />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
