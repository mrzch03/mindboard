import { Badge } from "@/components/ui/badge";
import type { Agent, Issue } from "../global";

const statusColor: Record<string, string> = {
  Open: "bg-blue-400",
  Doing: "bg-amber-400",
  Done: "bg-emerald-400",
  Closed: "bg-zinc-400",
};

interface Props {
  agent: Agent;
  issues: Issue[];
}

export default function AgentTaskPanel({ agent, issues }: Props) {
  const tags: string[] = JSON.parse(agent.tags || "[]");

  return (
    <div className="ml-5 mr-1 mb-2 pl-4 border-l border-border">
      {(agent.role || tags.length > 0) && (
        <div className="py-2 space-y-1.5">
          {agent.role && (
            <p className="text-xs text-muted-foreground">{agent.role}</p>
          )}
          {tags.length > 0 && (
            <div className="flex gap-1 flex-wrap">
              {tags.map((t) => (
                <Badge key={t} variant="secondary" className="text-[10px] h-5">
                  {t}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}

      {issues.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">No tasks assigned</p>
      ) : (
        <div className="py-1 space-y-0.5">
          {issues.map((issue) => (
            <div
              key={issue.id}
              className="flex items-center gap-2 text-sm text-muted-foreground py-1 px-1 rounded hover:bg-accent/50 transition-colors"
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusColor[issue.status] || "bg-zinc-500"}`} />
              <span className="text-muted-foreground font-mono text-[10px]">#{issue.id}</span>
              <span className="truncate">{issue.title}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
