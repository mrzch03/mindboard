import { useState, useEffect, useCallback } from "react";
import { Plus, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import AgentCard from "./AgentCard";
import AgentDetailDialog from "./AgentDetailDialog";
import type { Agent, Issue, AgentStatus } from "../global";

interface Props {
  agents: Agent[];
  issues: Issue[];
  projectId: number | null;
  onAddAgent: () => void;
  onRefreshAgents: () => void;
}

export default function AgentDashboard({ agents, issues, projectId, onAddAgent, onRefreshAgents }: Props) {
  const [statusMap, setStatusMap] = useState<Record<string, AgentStatus>>({});
  const [detailAgent, setDetailAgent] = useState<Agent | null>(null);

  const fetchStatuses = useCallback(async () => {
    if (agents.length === 0) return;
    try {
      const result = await window.mindboard.agents.statusAll(agents.map((a) => a.name));
      setStatusMap(result);
    } catch (err) {
      console.error("Failed to fetch agent statuses:", err);
    }
  }, [agents]);

  useEffect(() => {
    fetchStatuses();
    const timer = setInterval(fetchStatuses, 5000);
    return () => clearInterval(timer);
  }, [fetchStatuses]);

  // Listen for agent:delete from context menu
  useEffect(() => {
    const cleanup = window.mindboard.onAgentDelete(async (agentId) => {
      try {
        await window.mindboard.agents.delete(agentId);
        onRefreshAgents();
      } catch (err: any) {
        console.error("Failed to delete agent:", err.message);
      }
    });
    return cleanup;
  }, [onRefreshAgents]);

  const handleContextMenu = (e: React.MouseEvent, agentId: string) => {
    e.preventDefault();
    window.mindboard.contextMenu.agent(agentId);
  };

  // Stats
  const running = agents.filter((a) => statusMap[a.name]?.running).length;
  const online = agents.filter((a) => {
    const s = statusMap[a.name];
    return s?.loaded && !s.running && (s.lastExitStatus === 0 || s.lastExitStatus === null);
  }).length;
  const offline = agents.filter((a) => !statusMap[a.name]?.loaded).length;

  if (agents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <div className="w-16 h-16 rounded-2xl bg-secondary/50 flex items-center justify-center">
          <Bot className="size-8 text-muted-foreground" />
        </div>
        <div className="text-center space-y-1">
          <p className="text-sm text-muted-foreground">No agents yet</p>
          <p className="text-xs text-muted-foreground/70">Set up an agent to start automating work</p>
        </div>
        {projectId && (
          <Button variant="outline" size="sm" onClick={onAddAgent}>
            <Plus className="size-3.5 mr-1.5" />
            Set Up Agent
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Stats bar */}
      <div className="px-5 py-3 flex items-center justify-between shrink-0 border-b border-border">
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          {running > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
              {running} running
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {online} online
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-zinc-500" />
            {offline} offline
          </span>
          <span className="text-muted-foreground/60">
            {agents.length} total
          </span>
        </div>
        {projectId && (
          <Button variant="outline" size="sm" onClick={onAddAgent}>
            <Plus className="size-3.5 mr-1.5" />
            Set Up Agent
          </Button>
        )}
      </div>

      {/* Card grid */}
      <ScrollArea className="flex-1">
        <div className="p-5 grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              issues={issues}
              status={statusMap[agent.name]}
              onClick={() => setDetailAgent(agent)}
              onContextMenu={(e) => handleContextMenu(e, agent.id)}
            />
          ))}
        </div>
      </ScrollArea>

      <AgentDetailDialog
        agent={detailAgent}
        status={detailAgent ? statusMap[detailAgent.name] : undefined}
        onClose={() => setDetailAgent(null)}
        onRefresh={onRefreshAgents}
      />
    </div>
  );
}
