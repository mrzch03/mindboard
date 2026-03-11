import type { Issue, Agent } from "../global";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import IssueCard from "./IssueCard";

const columns: { status: Issue["status"]; label: string; color: string }[] = [
  { status: "Open", label: "Open", color: "bg-blue-400" },
  { status: "Doing", label: "Doing", color: "bg-amber-400" },
  { status: "Done", label: "Done", color: "bg-emerald-400" },
  { status: "Closed", label: "Closed", color: "bg-zinc-400" },
];

interface Props {
  issues: Issue[];
  agents: Agent[];
  onRefresh: () => void;
}

export default function KanbanBoard({ issues, agents, onRefresh }: Props) {
  const grouped = Object.fromEntries(
    columns.map((col) => [col.status, issues.filter((i) => i.status === col.status)])
  );

  const handleAction = async (issue: Issue, action: string) => {
    try {
      if (action === "close") await window.mindboard.issues.close(issue.id);
      else if (action === "reopen") await window.mindboard.issues.reopen(issue.id);
      else if (action === "claim" && agents.length > 0) {
        await window.mindboard.issues.claim(issue.id, agents[0].name);
      }
      onRefresh();
    } catch (e: any) {
      alert(e.message);
    }
  };

  return (
    <div className="h-full flex flex-col p-5 gap-4">
      <div className="flex items-center justify-between shrink-0">
        <h2 className="text-base font-semibold text-foreground">Board</h2>
        <span className="text-xs text-muted-foreground">{issues.length} issues</span>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-4 gap-4">
        {columns.map((col) => {
          const items = grouped[col.status] || [];
          return (
            <div key={col.status} className="flex flex-col min-h-0">
              <div className="flex items-center gap-2 mb-3 px-1 shrink-0">
                <span className={`w-2 h-2 rounded-full ${col.color}`} />
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {col.label}
                </span>
                <Badge variant="secondary" className="text-[10px] h-5 tabular-nums">
                  {items.length}
                </Badge>
              </div>

              <ScrollArea className="flex-1">
                <div className="space-y-2 px-0.5 pb-1">
                  {items.map((issue) => (
                    <div key={issue.id} className="relative group/card">
                      <IssueCard issue={issue} />
                      <div className="absolute top-2 right-2 hidden group-hover/card:flex gap-1">
                        {issue.status === "Open" && agents.length > 0 && (
                          <Button
                            size="xs"
                            onClick={(e) => { e.stopPropagation(); handleAction(issue, "claim"); }}
                            className="bg-amber-500 hover:bg-amber-600 text-white shadow-md"
                          >
                            Claim
                          </Button>
                        )}
                        {issue.status === "Done" && (
                          <Button
                            size="xs"
                            onClick={(e) => { e.stopPropagation(); handleAction(issue, "close"); }}
                            className="bg-emerald-500 hover:bg-emerald-600 text-white shadow-md"
                          >
                            Close
                          </Button>
                        )}
                        {issue.status === "Closed" && (
                          <Button
                            size="xs"
                            onClick={(e) => { e.stopPropagation(); handleAction(issue, "reopen"); }}
                            className="bg-blue-500 hover:bg-blue-600 text-white shadow-md"
                          >
                            Reopen
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                  {items.length === 0 && (
                    <div className="flex items-center justify-center h-20 border border-dashed border-border rounded-xl">
                      <span className="text-xs text-muted-foreground">No issues</span>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>
          );
        })}
      </div>
    </div>
  );
}
