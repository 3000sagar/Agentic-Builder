"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useBuildStore } from "@/lib/buildStore";
import type { ProjectFile } from "@/types";
import { cn } from "@/lib/utils";
import { ChevronRight, ChevronDown, File, Folder, FolderOpen } from "lucide-react";

const LANG_ICON: Record<string, string> = {
  typescript: "TS", javascript: "JS", python: "PY", go: "GO",
  rust: "RS", html: "HT", css: "CS", json: "{}",
  markdown: "MD", yaml: "YM", shell: "SH", sql: "SQ",
  dockerfile: "DF", plaintext: "TX",
};

interface TreeNode {
  name: string;
  path: string;
  type: "file" | "dir";
  language?: string;
  children: TreeNode[];
}

function buildTree(files: ProjectFile[]): TreeNode[] {
  const root: TreeNode[] = [];
  const dirMap = new Map<string, TreeNode>();

  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));

  for (const file of sorted) {
    const parts = file.path.split("/");
    let currentLevel = root;
    let currentPath = "";

    for (let i = 0; i < parts.length - 1; i++) {
      currentPath = currentPath ? `${currentPath}/${parts[i]}` : parts[i];
      if (!dirMap.has(currentPath)) {
        const node: TreeNode = { name: parts[i], path: currentPath, type: "dir", children: [] };
        dirMap.set(currentPath, node);
        currentLevel.push(node);
      }
      currentLevel = dirMap.get(currentPath)!.children;
    }

    currentLevel.push({
      name: parts[parts.length - 1],
      path: file.path,
      type: "file",
      language: file.language,
      children: [],
    });
  }
  return root;
}

function TreeNodeComponent({
  node, depth, activeFile, onSelect,
}: {
  node: TreeNode; depth: number; activeFile: string | null; onSelect: (path: string) => void;
}) {
  const [open, setOpen] = useState(depth < 2);

  if (node.type === "dir") {
    return (
      <div>
        <button
          onClick={() => setOpen(!open)}
          className="flex items-center gap-1 w-full px-2 py-0.5 hover:bg-accent/50 transition-colors text-muted-foreground hover:text-foreground group"
          style={{ paddingLeft: `${8 + depth * 12}px` }}
        >
          {open ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
          {open ? <FolderOpen className="w-3.5 h-3.5 shrink-0 text-amber-400" /> : <Folder className="w-3.5 h-3.5 shrink-0 text-amber-400" />}
          <span className="text-xs truncate">{node.name}</span>
        </button>
        {open && node.children.map((child) => (
          <TreeNodeComponent key={child.path} node={child} depth={depth + 1} activeFile={activeFile} onSelect={onSelect} />
        ))}
      </div>
    );
  }

  const badge = LANG_ICON[node.language || ""] || "F";
  const isActive = activeFile === node.path;

  return (
    <button
      onClick={() => onSelect(node.path)}
      className={cn(
        "flex items-center gap-1.5 w-full py-0.5 hover:bg-accent/50 transition-colors group",
        isActive && "bg-primary/15 text-primary"
      )}
      style={{ paddingLeft: `${8 + depth * 12}px`, paddingRight: "8px" }}
    >
      <File className={cn("w-3.5 h-3.5 shrink-0", isActive ? "text-primary" : "text-muted-foreground")} />
      <span className={cn("text-xs truncate flex-1 text-left", isActive ? "text-primary" : "text-foreground/80")}>
        {node.name}
      </span>
      <span className="text-[9px] text-muted-foreground/50 font-mono shrink-0">{badge}</span>
    </button>
  );
}

export default function FileTree({
  projectId, token, activeFile, onSelectFile,
}: {
  projectId: string; token: string; activeFile: string | null; onSelectFile: (path: string) => void;
}) {
  const files = useBuildStore((s) => s.files);
  const setFiles = useBuildStore((s) => s.setFiles);
  const tree = buildTree(files);

  useEffect(() => {
    async function load() {
      try {
        const data = await api.get<ProjectFile[]>(`/files/${projectId}`, token);
        setFiles(data);
      } catch { /* ignore */ }
    }
    load();
    const interval = setInterval(load, 4000);
    return () => clearInterval(interval);
  }, [projectId, token]);

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-border shrink-0">
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Explorer</span>
      </div>
      <div className="flex-1 overflow-y-auto py-1">
        {tree.length === 0 ? (
          <div className="px-3 py-4 text-xs text-muted-foreground/60 text-center">
            Files appear as they're generated
          </div>
        ) : (
          tree.map((node) => (
            <TreeNodeComponent key={node.path} node={node} depth={0} activeFile={activeFile} onSelect={onSelectFile} />
          ))
        )}
      </div>
    </div>
  );
}
