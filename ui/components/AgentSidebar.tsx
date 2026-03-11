import { useState, useEffect } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Agent, Issue } from "../global";
import AgentTaskPanel from "./AgentTaskPanel";

interface Props {
  agents: Agent[];
  issues: Issue[];
  projectId: number | null;
  onRefreshAgents: () => void;
  onAddAgent: () => void;
}

export default function AgentSidebar({ agents, issues, projectId, onRefreshAgents, onAddAgent }: Props) {
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);

  // Listen for agent:delete event from context menu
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

  return (
    <aside className="w-56 bg-surface-0 border-l border-border flex flex-col shrink-0">
      <div className="p-3 flex items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Agents</span>
        <div className="flex-1 h-px bg-border" />
        <Badge variant="secondary" className="text-[10px] h-5 tabular-nums">{agents.length}</Badge>
        {projectId && (
          <Button variant="ghost" size="icon-xs" onClick={onAddAgent}>
            <Plus className="size-3.5" />
          </Button>
        )}
      </div>

      <ScrollArea className="flex-1 px-2 pb-3">
        {agents.length === 0 && (
          <div className="flex flex-col items-center justify-center h-20 gap-2">
            <p className="text-xs text-muted-foreground">No agents registered</p>
            {projectId && (
              <Button variant="link" size="sm" onClick={onAddAgent}>
                + Add Agent
              </Button>
            )}
          </div>
        )}
        <div className="space-y-0.5">
          {agents.map((agent) => {
            const isExpanded = expandedAgent === agent.id;
            const agentIssues = issues.filter((i) => i.assignee === agent.name);
            const activeCount = agentIssues.filter(
              (i) => i.status === "Doing"
            ).length;

            return (
              <div key={agent.id}>
                <button
                  onClick={() => setExpandedAgent(isExpanded ? null : agent.id)}
                  onContextMenu={(e) => handleContextMenu(e, agent.id)}
                  className={`w-full text-left h-9 px-2.5 rounded-md text-sm flex items-center gap-2.5 transition-colors ${
                    isExpanded
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-secondary flex items-center justify-center text-[9px] font-bold text-secondary-foreground shrink-0 uppercase">
                    {agent.name[0]}
                  </span>
                  <span className="flex-1 truncate">{agent.name}</span>
                  {activeCount > 0 && (
                    <Badge className="text-[10px] h-5 tabular-nums">
                      {activeCount}
                    </Badge>
                  )}
                  <svg
                    width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
                    className={`shrink-0 text-muted-foreground transition-transform ${isExpanded ? "rotate-90" : ""}`}
                  >
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                </button>
                {isExpanded && <AgentTaskPanel agent={agent} issues={agentIssues} />}
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </aside>
  );
}
