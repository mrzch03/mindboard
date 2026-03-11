import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  projectId: number;
  workspacePath: string;
  onCancel: () => void;
  onCreated: () => void;
}

const INTERVAL_OPTIONS = [5, 15, 30, 60] as const;

export default function AgentSetupPage({ projectId, workspacePath, onCancel, onCreated }: Props) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [mission, setMission] = useState("");
  const [tags, setTags] = useState("");
  const [intervalMinutes, setIntervalMinutes] = useState<number>(30);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const nameValid = /^[a-zA-Z0-9_-]*$/.test(name);
  const canSubmit = name.trim() && nameValid && !submitting;

  const commandPreview = `claude --dangerously-skip-permissions \\\n  -p "You are ${name || "<name>"}, role: ${role || "<role>"}." \\\n  --cwd ${workspacePath || "<workspace-path>"}\n\n# Mission & context loaded from:\n#   .claude/soul.md\n#   CLAUDE.md`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError("");
    try {
      const tagsJson = tags
        ? JSON.stringify(tags.split(",").map((t) => t.trim()).filter(Boolean))
        : "[]";
      await window.mindboard.agents.register(
        projectId,
        name.trim(),
        role.trim(),
        mission.trim(),
        tagsJson,
        intervalMinutes
      );
      onCreated();
    } catch (err: any) {
      setError(err.message || "Failed to create agent");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-auto">
      <div className="px-6 pt-4 shrink-0">
        <button
          onClick={onCancel}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M15 18l-6-6 6-6"/>
          </svg>
          Back
        </button>
      </div>

      <div className="flex-1 px-6 py-6 max-w-2xl">
        <h1 className="text-lg font-semibold mb-6">Set Up Agent</h1>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Name</label>
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. alice"
              className={!nameValid ? "border-destructive" : ""}
            />
            {!nameValid && (
              <p className="text-xs text-destructive">Only letters, numbers, underscores and hyphens allowed</p>
            )}
          </div>

          {/* Role */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Role</label>
            <Input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. frontend developer"
            />
          </div>

          {/* Mission */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Mission</label>
            <Textarea
              value={mission}
              onChange={(e) => setMission(e.target.value)}
              placeholder="System prompt for the agent. Describe what this agent should do..."
              rows={4}
            />
          </div>

          {/* Tags */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Tags</label>
            <Input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="e.g. ts, react (comma-separated)"
            />
          </div>

          {/* Interval */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Run Interval</label>
            <div className="flex gap-2">
              {INTERVAL_OPTIONS.map((mins) => (
                <Button
                  key={mins}
                  type="button"
                  variant={intervalMinutes === mins ? "default" : "outline"}
                  size="sm"
                  onClick={() => setIntervalMinutes(mins)}
                >
                  {mins} min
                </Button>
              ))}
            </div>
          </div>

          {/* Command Preview */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Command Preview</label>
            <pre className="bg-muted rounded-md p-3 text-xs font-mono whitespace-pre-wrap break-all text-muted-foreground leading-relaxed">
              {commandPreview}
            </pre>
          </div>

          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {submitting ? "Creating..." : "Create Agent"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
