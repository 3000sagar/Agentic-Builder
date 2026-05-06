import type { Project } from "@/types";
import { ArrowLeft, Zap, Download, Wifi, WifiOff } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/lib/store";

const STATUS_COLORS = {
  idle: "text-muted-foreground bg-muted/50",
  building: "text-primary bg-primary/10 animate-pulse",
  completed: "text-emerald-400 bg-emerald-400/10",
  failed: "text-destructive bg-destructive/10",
};

export default function BuildHeader({
  project, connected, onBack,
}: {
  project: Project; connected: boolean; onBack: () => void;
}) {
  const token = useAuthStore((s) => s.token);

  async function downloadZip() {
    const url = `${process.env.NEXT_PUBLIC_API_URL}/api/files/${project.id}/download`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name}.zip`;
    // Attach token via fetch for download
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    a.href = URL.createObjectURL(blob);
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return (
    <header className="h-12 border-b border-border flex items-center gap-3 px-4 shrink-0 bg-card/60">
      <button onClick={onBack} className="p-1 rounded hover:bg-accent transition-colors text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-4 h-4" />
      </button>
      <div className="w-6 h-6 rounded-md bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
        <Zap className="w-3.5 h-3.5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <span className="text-sm font-medium text-foreground truncate">{project.name}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${STATUS_COLORS[project.status]}`}>
          {project.status}
        </span>
        {connected ? (
          <Wifi className="w-3.5 h-3.5 text-emerald-400" aria-label="Connected" />
        ) : (
          <WifiOff className="w-3.5 h-3.5 text-muted-foreground" aria-label="Reconnecting..." />
        )}
        {project.status === "completed" && (
          <button
            onClick={downloadZip}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-primary/20 hover:bg-primary/30 text-primary rounded-lg text-xs font-medium transition-colors"
          >
            <Download className="w-3 h-3" />
            Download ZIP
          </button>
        )}
      </div>
    </header>
  );
}