"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store";
import { api } from "@/lib/api";
import { Plus, Zap, Globe, Smartphone, Puzzle, Terminal, LogOut, Clock, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import type { Project } from "@/types";

const BUILD_TARGETS = [
  { id: "webapp", label: "Web App", icon: Globe, desc: "React + Node.js full-stack" },
  { id: "mobile", label: "Mobile App", icon: Smartphone, desc: "React Native cross-platform" },
  { id: "extension", label: "Browser Extension", icon: Puzzle, desc: "Chrome / Firefox extension" },
  { id: "cli", label: "CLI Tool", icon: Terminal, desc: "Node.js / Python CLI" },
] as const;

const STATUS_ICON = {
  idle: Clock,
  building: Loader2,
  completed: CheckCircle2,
  failed: AlertCircle,
};
const STATUS_COLOR = {
  idle: "text-muted-foreground",
  building: "text-primary animate-spin",
  completed: "text-emerald-400",
  failed: "text-destructive",
};

export default function DashboardPage() {
  const router = useRouter();
  const { token, logout } = useAuthStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", buildTarget: "webapp" as Project["build_target"] });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) { router.replace("/auth"); return; }
    loadProjects();
    const interval = setInterval(loadProjects, 5000);
    return () => clearInterval(interval);
  }, [token]);

  async function loadProjects() {
    try {
      const data = await api.get<Project[]>("/projects", token!);
      setProjects(data);
    } catch { /* ignore */ }
  }

  async function createProject() {
    if (!form.name.trim() || !form.description.trim()) { setError("Name and description required"); return; }
    setCreating(true); setError("");
    try {
      const proj = await api.post<{ id: string }>("/projects", { name: form.name, description: form.description, buildTarget: form.buildTarget }, token!);
      router.push(`/build/${proj.id}`);
    } catch (e: unknown) {
      const err = e as { message?: string };
      setError(err.message || "Failed to create project");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="h-screen w-screen bg-background flex flex-col">
      {/* Header */}
      <header className="h-14 border-b border-border flex items-center justify-between px-6 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center">
            <Zap className="w-4 h-4 text-primary" />
          </div>
          <span className="font-semibold text-foreground">Agentic Builder</span>
        </div>
        <button onClick={() => { logout(); router.push("/auth"); }} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground text-sm transition-colors">
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </header>

      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-foreground">Projects</h1>
              <p className="text-muted-foreground text-sm mt-0.5">Each project is autonomously built by 6 AI agents</p>
            </div>
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Project
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="border border-dashed border-border rounded-xl p-16 text-center">
              <Zap className="w-10 h-10 text-muted-foreground mx-auto mb-4" />
              <p className="text-foreground font-medium">No projects yet</p>
              <p className="text-muted-foreground text-sm mt-1">Create your first project and watch AI build it</p>
              <button onClick={() => setShowCreate(true)} className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">
                Build something
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((p) => {
                const StatusIcon = STATUS_ICON[p.status] || Clock;
                const statusColor = STATUS_COLOR[p.status] || "text-muted-foreground";
                const target = BUILD_TARGETS.find((t) => t.id === p.build_target);
                const TargetIcon = target?.icon || Globe;
                return (
                  <div
                    key={p.id}
                    onClick={() => router.push(`/build/${p.id}`)}
                    className="bg-card border border-border rounded-xl p-5 cursor-pointer hover:border-primary/40 hover:bg-card/80 transition-all group"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                        <TargetIcon className="w-4 h-4 text-primary" />
                      </div>
                      <StatusIcon className={`w-4 h-4 ${statusColor}`} />
                    </div>
                    <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors truncate">{p.name}</h3>
                    <p className="text-muted-foreground text-xs mt-1 line-clamp-2">{p.description}</p>
                    <div className="flex items-center justify-between mt-4 pt-4 border-t border-border">
                      <span className="text-xs text-muted-foreground">{target?.label}</span>
                      <span className={`text-xs font-medium capitalize ${statusColor.replace("animate-spin", "")}`}>{p.status}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-card border border-border rounded-xl w-full max-w-lg shadow-2xl animate-slide-in">
            <div className="p-6 border-b border-border">
              <h2 className="text-lg font-semibold text-foreground">New Project</h2>
              <p className="text-muted-foreground text-sm mt-0.5">Describe your idea — AI handles everything else</p>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">Project name</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 bg-input border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder="My Awesome App"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">What does it do? <span className="text-muted-foreground/60">(be specific)</span></label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={4}
                  className="w-full px-3 py-2 bg-input border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                  placeholder="A task management app with AI prioritization, drag-and-drop boards, team collaboration, and Slack integration..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-2">Build target</label>
                <div className="grid grid-cols-2 gap-2">
                  {BUILD_TARGETS.map(({ id, label, icon: Icon, desc }) => (
                    <button
                      key={id}
                      onClick={() => setForm({ ...form, buildTarget: id as Project["build_target"] })}
                      className={`p-3 rounded-lg border text-left transition-all ${
                        form.buildTarget === id ? "border-primary bg-primary/10" : "border-border hover:border-border/80"
                      }`}
                    >
                      <Icon className={`w-4 h-4 mb-1.5 ${form.buildTarget === id ? "text-primary" : "text-muted-foreground"}`} />
                      <div className="text-sm font-medium text-foreground">{label}</div>
                      <div className="text-xs text-muted-foreground">{desc}</div>
                    </button>
                  ))}
                </div>
              </div>
              {error && <p className="text-destructive text-xs">{error}</p>}
            </div>
            <div className="p-6 border-t border-border flex gap-3 justify-end">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
                Cancel
              </button>
              <button
                onClick={createProject}
                disabled={creating}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                Start Building
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
