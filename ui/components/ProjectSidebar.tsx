import { useState, useEffect } from "react";
import { FolderOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { Project } from "../global";
import CreateProjectDialog from "./CreateProjectDialog";

interface Props {
  projects: Project[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onRefresh: () => void;
}

export default function ProjectSidebar({ projects, selectedId, onSelect, onRefresh }: Props) {
  const [showCreate, setShowCreate] = useState(false);

  // Listen for native context menu "Remove" action
  useEffect(() => {
    const cleanup = window.mindboard.onWorkspaceDelete(async (projectId: number) => {
      await window.mindboard.projects.delete(projectId);
      onRefresh();
    });
    return cleanup;
  }, [onRefresh]);

  return (
    <aside className="w-52 bg-surface-0 border-r border-border flex flex-col shrink-0">
      <div className="p-3">
        <Button onClick={() => setShowCreate(true)} className="w-full" size="sm">
          <Plus className="size-4" />
          New Workspace
        </Button>
      </div>

      <div className="mb-2 px-4 flex items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Workspaces</span>
        <div className="flex-1 h-px bg-border" />
        <span className="text-[10px] text-muted-foreground">{projects.length}</span>
      </div>

      <ScrollArea className="flex-1 px-2 pb-3">
        <div className="space-y-0.5">
          {projects.map((project) => (
            <Tooltip key={project.id}>
              <TooltipTrigger asChild>
                <button
                  onClick={() => onSelect(project.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    window.mindboard.contextMenu.workspace(project.id);
                  }}
                  className={`w-full text-left h-14 px-2.5 rounded-md text-sm flex items-start gap-2.5 transition-colors py-2 ${
                    selectedId === project.id
                      ? "bg-accent text-accent-foreground font-medium"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground"
                  }`}
                >
                  <FolderOpen className={`size-4 mt-0.5 shrink-0 ${selectedId === project.id ? "text-primary" : "text-muted-foreground"}`} />
                  <div className="flex-1 min-w-0">
                    <span className="block truncate">{project.name}</span>
                    {project.path && (
                      <span className="block truncate text-[10px] font-mono text-muted-foreground/70">{project.path}</span>
                    )}
                  </div>
                </button>
              </TooltipTrigger>
              {project.path && (
                <TooltipContent side="right">
                  <p className="font-mono text-xs">{project.path}</p>
                </TooltipContent>
              )}
            </Tooltip>
          ))}
        </div>
      </ScrollArea>

      {showCreate && (
        <CreateProjectDialog
          onClose={() => setShowCreate(false)}
          onCreated={() => { onRefresh(); setShowCreate(false); }}
        />
      )}
    </aside>
  );
}
