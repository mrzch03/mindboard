import { useState, useEffect, useCallback } from "react";
import { Play, Save, RefreshCw, ChevronDown, ChevronUp, CalendarClock } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Agent, AgentStatus } from "../global";

const INTERVAL_OPTIONS = [5, 15, 30, 60] as const;

interface Props {
  agent: Agent | null;
  status?: AgentStatus;
  onClose: () => void;
  onRefresh: () => void;
}

export default function AgentDetailDialog({ agent, status, onClose, onRefresh }: Props) {
  const [role, setRole] = useState("");
  const [mission, setMission] = useState("");
  const [tags, setTags] = useState("");
  const [interval, setInterval_] = useState(30);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [command, setCommand] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const [logsExpanded, setLogsExpanded] = useState(false);
  const [logs, setLogs] = useState<{ stdout: string; stderr: string } | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);

  const loadLogs = useCallback(async (name: string) => {
    setLogsLoading(true);
    try {
      const result = await window.mindboard.agents.logs(name, 50);
      setLogs(result);
    } catch {
      setLogs({ stdout: "", stderr: "" });
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (agent) {
      setRole(agent.role);
      setMission(agent.mission);
      const parsed: string[] = JSON.parse(agent.tags || "[]");
      setTags(parsed.join(", "));
      setInterval_(agent.interval_minutes);
      setTestResult(null);
      setLogsExpanded(false);
      setLogs(null);
      // Load command preview
      window.mindboard.agents.getCommand(agent.id).then(setCommand).catch(() => {});
    }
  }, [agent]);

  const handleSave = async () => {
    if (!agent) return;
    setSaving(true);
    try {
      const tagsJson = tags
        ? JSON.stringify(tags.split(",").map((t) => t.trim()).filter(Boolean))
        : "[]";
      await window.mindboard.agents.update(agent.id, {
        role: role.trim(),
        mission: mission.trim(),
        tags: tagsJson,
        interval_minutes: interval,
      });
      onRefresh();
      // Reload command preview after save
      const cmd = await window.mindboard.agents.getCommand(agent.id);
      setCommand(cmd);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTestRun = async () => {
    if (!agent) return;
    setTesting(true);
    setTestResult(null);
    try {
      const result = await window.mindboard.agents.testRun(agent.id);
      setTestResult(`Started (PID: ${result.pid})`);
    } catch (err: any) {
      setTestResult(`Error: ${err.message}`);
    } finally {
      setTesting(false);
    }
  };

  const handleSchedule = async () => {
    if (!agent) return;
    setScheduling(true);
    try {
      await window.mindboard.agents.schedule(agent.id);
      onRefresh();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setScheduling(false);
    }
  };

  const handleUnschedule = async () => {
    if (!agent) return;
    setScheduling(true);
    try {
      await window.mindboard.agents.unschedule(agent.id);
      onRefresh();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setScheduling(false);
    }
  };

  const statusLabel = !status?.loaded ? "Offline" : status.running ? "Running" : "Idle";
  const statusColor = !status?.loaded ? "bg-zinc-500" : status?.running ? "bg-blue-500" : "bg-emerald-500";

  return (
    <Dialog open={agent !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogTitle className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-sm font-bold text-secondary-foreground uppercase shrink-0">
            {agent?.name[0]}
          </span>
          <span>{agent?.name}</span>
          <span className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground ml-auto">
            <span className={`w-2 h-2 rounded-full ${statusColor}`} />
            {statusLabel}
          </span>
        </DialogTitle>

        <div className="space-y-4 mt-2">
          {/* Role */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Role</label>
            <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. frontend developer" />
          </div>

          {/* Mission */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Mission</label>
            <Textarea
              value={mission}
              onChange={(e) => setMission(e.target.value)}
              placeholder="What should this agent do..."
              rows={4}
            />
          </div>

          {/* Tags */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Tags</label>
            <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ts, react (comma-separated)" />
          </div>

          {/* Interval + Schedule */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Run Interval</label>
            <div className="flex items-center gap-2">
              {INTERVAL_OPTIONS.map((mins) => (
                <Button
                  key={mins}
                  type="button"
                  variant={interval === mins ? "default" : "outline"}
                  size="sm"
                  onClick={() => setInterval_(mins)}
                >
                  {mins} min
                </Button>
              ))}
            </div>
            {/* Schedule status */}
            <div className="flex items-center gap-2 pt-1">
              <CalendarClock className="size-3.5 text-muted-foreground" />
              {status?.loaded ? (
                <>
                  <span className="text-xs text-emerald-400">Scheduled — every {interval} min</span>
                  <Button variant="ghost" size="sm" onClick={handleUnschedule} disabled={scheduling} className="ml-1 h-6 text-[11px] text-destructive hover:text-destructive">
                    {scheduling ? "..." : "Unschedule"}
                  </Button>
                </>
              ) : (
                <>
                  <span className="text-xs text-zinc-500">Not Scheduled</span>
                  <Button variant="outline" size="sm" onClick={handleSchedule} disabled={scheduling} className="ml-1 h-6 text-[11px]">
                    {scheduling ? "Scheduling..." : "Schedule"}
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Command Preview */}
          {command && (
            <div className="space-y-1.5">
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Command Preview</label>
              <pre className="bg-muted rounded-md p-3 text-xs font-mono whitespace-pre-wrap break-all text-muted-foreground leading-relaxed select-all">
                {command}
              </pre>
            </div>
          )}

          {/* Logs */}
          <div className="space-y-1.5">
            <button
              className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors"
              onClick={() => {
                const next = !logsExpanded;
                setLogsExpanded(next);
                if (next && !logs && agent) loadLogs(agent.name);
              }}
            >
              {logsExpanded ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
              Execution Logs
            </button>
            {logsExpanded && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => agent && loadLogs(agent.name)}
                    disabled={logsLoading}
                    className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
                  >
                    <RefreshCw className={`size-3 ${logsLoading ? "animate-spin" : ""}`} />
                    Refresh
                  </button>
                </div>
                {logs && (logs.stdout || logs.stderr) ? (
                  <div className="space-y-2">
                    {logs.stdout && (
                      <pre className="bg-muted rounded-md p-3 text-[11px] font-mono whitespace-pre-wrap break-all text-muted-foreground leading-relaxed max-h-48 overflow-auto">
                        {logs.stdout}
                      </pre>
                    )}
                    {logs.stderr && (
                      <div>
                        <span className="text-[10px] font-semibold text-destructive/70 uppercase tracking-wider">stderr</span>
                        <pre className="bg-destructive/5 border border-destructive/10 rounded-md p-3 text-[11px] font-mono whitespace-pre-wrap break-all text-destructive/80 leading-relaxed max-h-32 overflow-auto mt-1">
                          {logs.stderr}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : logs ? (
                  <p className="text-xs text-muted-foreground italic">No logs found</p>
                ) : logsLoading ? (
                  <p className="text-xs text-muted-foreground italic">Loading...</p>
                ) : null}
              </div>
            )}
          </div>

          {/* Test result */}
          {testResult && (
            <p className={`text-xs ${testResult.startsWith("Error") ? "text-destructive" : "text-emerald-400"}`}>
              {testResult}
            </p>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2 pt-2">
            <Button variant="outline" onClick={handleTestRun} disabled={testing}>
              <Play className="size-3.5 mr-1.5" />
              {testing ? "Starting..." : "Test Run"}
            </Button>
            <div className="flex-1" />
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>
              <Save className="size-3.5 mr-1.5" />
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
