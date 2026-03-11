import { useState, useCallback, useEffect } from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Pencil, Check, ChevronDown, ChevronUp, FolderOpen, Plus, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import IssueCard from "./IssueCard";
import IssueDetailDialog from "./IssueDetailDialog";
import CreateIssueDialog from "./CreateIssueDialog";
import type { Issue, Project, Agent } from "../global";

const CATEGORY_FILTERS = [
  { value: null, label: "All" },
  { value: "requirement", label: "Requirement" },
  { value: "bug", label: "Bug" },
  { value: "feature", label: "Feature" },
  { value: "improvement", label: "Improvement" },
] as const;

// --- SortableIssueCard ---
function SortableIssueCard({ issue, onClick }: { issue: Issue; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: issue.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 50 : "auto" as const,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <IssueCard issue={issue} onClick={onClick} />
    </div>
  );
}

// --- ProjectHeader ---
function ProjectHeader({ project, onRefresh }: { project: Project; onRefresh: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [mission, setMission] = useState("");
  const [draft, setDraft] = useState("");
  const [loaded, setLoaded] = useState(false);

  // Load mission from CLAUDE.md when expanded or on mount
  useEffect(() => {
    if (project.id) {
      window.mindboard.projects.readMission(project.id).then((m) => {
        setMission(m);
        setLoaded(true);
      });
    }
  }, [project.id]);

  const startEdit = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setDraft(mission);
    setEditing(true);
  };

  const save = async () => {
    setMission(draft);
    setEditing(false);
    await window.mindboard.projects.saveMission(project.id, draft);
  };

  // First line for collapsed preview
  const previewLine = mission.split("\n")[0] || "";

  return (
    <div className="border-b border-border bg-primary/5 shrink-0">
      {/* Collapsed row — always visible */}
      <div
        className="flex items-center gap-3 px-5 py-3 cursor-pointer hover:bg-primary/10 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="text-sm font-semibold text-foreground">{project.name}</span>
        {project.paused ? (
          <span className="text-[10px] font-medium bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 px-1.5 py-0.5 rounded">Paused</span>
        ) : null}
        {previewLine && !expanded && (
          <span className="text-xs text-muted-foreground truncate flex-1">— {previewLine}</span>
        )}
        {!previewLine && loaded && !expanded && (
          <span className="text-xs text-muted-foreground italic truncate flex-1">No mission set</span>
        )}
        <button
          onClick={async (e) => {
            e.stopPropagation();
            if (project.paused) {
              await window.mindboard.projects.resume(project.id);
            } else {
              await window.mindboard.projects.pause(project.id);
            }
            onRefresh();
          }}
          className={`ml-auto shrink-0 flex items-center gap-1 text-[11px] px-2 py-1 rounded-md transition-colors ${
            project.paused
              ? "text-green-600 hover:bg-green-500/10"
              : "text-yellow-600 hover:bg-yellow-500/10"
          }`}
          title={project.paused ? "Resume all agents" : "Pause all agents"}
        >
          {project.paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
          {project.paused ? "Resume" : "Pause"}
        </button>
        <span className="shrink-0 text-muted-foreground">
          {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </span>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="px-5 pb-4 space-y-3">
          {/* Mission — editable, multi-line */}
          <div>
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">CLAUDE.MD</span>
            {editing ? (
              <div className="flex gap-2 mt-1.5 items-start">
                <textarea
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setEditing(false);
                    if (e.key === "Enter" && e.metaKey) save();
                  }}
                  rows={5}
                  className="flex-1 text-sm bg-background/50 border border-primary/30 focus:border-primary rounded-md outline-none text-foreground px-2.5 py-2 resize-y leading-relaxed"
                  placeholder="Edit CLAUDE.md content... (⌘+Enter to save)"
                />
                <button onClick={save} className="text-primary hover:text-primary/80 mt-2">
                  <Check className="size-4" />
                </button>
              </div>
            ) : (
              <div
                onClick={startEdit}
                className="flex gap-2 mt-1.5 cursor-pointer group/mission items-start"
              >
                {mission ? (
                  <p className="text-sm text-foreground flex-1 whitespace-pre-wrap leading-relaxed">{mission}</p>
                ) : (
                  <p className="text-sm text-muted-foreground italic flex-1">Click to create CLAUDE.md...</p>
                )}
                <Pencil className="size-3 text-muted-foreground opacity-0 group-hover/mission:opacity-100 transition-opacity mt-1 shrink-0" />
              </div>
            )}
            <p className="text-[10px] text-muted-foreground/50 mt-1">{project.path}/CLAUDE.md</p>
          </div>

          {/* Path */}
          {project.path && (
            <div className="flex items-center gap-1.5">
              <FolderOpen className="size-3.5 text-muted-foreground" />
              <span className="text-[11px] text-muted-foreground font-mono truncate">{project.path}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// --- SortableBoard ---
interface Props {
  issues: Issue[];
  agents: Agent[];
  project: Project;
  onRefresh: () => void;
}

export default function SortableBoard({ issues, agents, project, onRefresh }: Props) {
  const [items, setItems] = useState<Issue[]>(issues);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  // Sync when issues prop changes (from polling/refresh)
  if (issues !== items && JSON.stringify(issues.map((i) => i.id)) !== JSON.stringify(items.map((i) => i.id))) {
    setItems(issues);
  }

  const filteredItems = categoryFilter ? items.filter((i) => i.category === categoryFilter) : items;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = items.findIndex((i) => i.id === active.id);
    const newIndex = items.findIndex((i) => i.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(items, oldIndex, newIndex);
    setItems(reordered);

    // Compute new sort_order values
    const updates = reordered.map((item, idx) => ({ id: item.id, sort_order: idx + 1 }));
    await window.mindboard.issues.reorder(updates);
    onRefresh();
  }, [items, onRefresh]);

  return (
    <div className="h-full flex flex-col">
      <ProjectHeader project={project} onRefresh={onRefresh} />

      <div className="px-5 pt-5 pb-3 shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Board</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{filteredItems.length} issues</span>
            <Button size="sm" variant="outline" onClick={() => setShowCreate(true)}>
              <Plus className="size-3.5 mr-1" />
              New
            </Button>
          </div>
        </div>
        {/* Category filter */}
        <div className="flex items-center gap-1.5">
          {CATEGORY_FILTERS.map((f) => (
            <button
              key={f.value ?? "all"}
              onClick={() => setCategoryFilter(f.value)}
              className={`text-[11px] px-2.5 py-1 rounded-md transition-colors ${
                categoryFilter === f.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto px-5 pb-5 pt-1">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={filteredItems.map((i) => i.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
              {filteredItems.map((issue) => (
                <SortableIssueCard
                  key={issue.id}
                  issue={issue}
                  onClick={() => setDetailId(issue.id)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>

        {filteredItems.length === 0 && (
          <div className="flex items-center justify-center h-40 border border-dashed border-border rounded-xl">
            <span className="text-sm text-muted-foreground">{items.length === 0 ? "No issues yet" : "No matching issues"}</span>
          </div>
        )}
      </div>

      <CreateIssueDialog
        open={showCreate}
        projectId={project.id}
        onClose={() => setShowCreate(false)}
        onCreated={onRefresh}
      />
      <IssueDetailDialog issueId={detailId} onClose={() => setDetailId(null)} onRefresh={onRefresh} />
    </div>
  );
}
