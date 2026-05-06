"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import type { FileContent } from "@/types";
import { Save, Copy, Check } from "lucide-react";
import dynamic from "next/dynamic";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false });

const MONACO_LANG: Record<string, string> = {
  typescript: "typescript", javascript: "javascript", python: "python",
  go: "go", rust: "rust", html: "html", css: "css", json: "json",
  markdown: "markdown", yaml: "yaml", shell: "shell", sql: "sql",
  dockerfile: "dockerfile", plaintext: "plaintext",
};

export default function CodeViewer({
  projectId, token, filePath,
}: {
  projectId: string; token: string; filePath: string | null;
}) {
  const [file, setFile] = useState<FileContent | null>(null);
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!filePath) { setFile(null); return; }
    api
      .get<FileContent>(`/files/${projectId}/content?path=${encodeURIComponent(filePath)}`, token)
      .then((f) => { setFile(f); setContent(f.content); setDirty(false); })
      .catch(() => {});
  }, [filePath, projectId, token]);

  async function saveFile() {
    if (!filePath) return;
    setSaving(true);
    try {
      await api.put("/files/" + projectId + "/content", { path: filePath, content }, token);
      setDirty(false);
    } catch { /* ignore */ } finally {
      setSaving(false);
    }
  }

  async function copyContent() {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const handleChange = useCallback((val: string | undefined) => {
    setContent(val || "");
    setDirty(true);
  }, []);

  if (!filePath) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-muted-foreground/50">
        <span className="text-5xl mb-3">{ }</span>
        <p className="text-sm">Select a file to view</p>
      </div>
    );
  }

  if (!file) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* File tab bar */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-surface shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground font-mono truncate max-w-xs">{filePath}</span>
          {dirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={copyContent}
            className="p-1 rounded hover:bg-accent transition-colors text-muted-foreground hover:text-foreground"
            title="Copy"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={saveFile}
            disabled={saving || !dirty}
            className="flex items-center gap-1 px-2 py-1 rounded bg-primary/20 hover:bg-primary/30 text-primary text-xs transition-colors disabled:opacity-40"
          >
            <Save className="w-3 h-3" />
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        <MonacoEditor
          height="100%"
          language={MONACO_LANG[file.language] || "plaintext"}
          value={content}
          onChange={handleChange}
          theme="vs-dark"
          options={{
            fontSize: 12,
            fontFamily: "JetBrains Mono, monospace",
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            wordWrap: "on",
            lineNumbers: "on",
            renderLineHighlight: "line",
            tabSize: 2,
            automaticLayout: true,
            padding: { top: 8, bottom: 8 },
          }}
        />
      </div>
    </div>
  );
}
