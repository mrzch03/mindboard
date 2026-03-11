import { useState, useEffect } from "react";
import { MessageSquare } from "lucide-react";
import { useComments } from "../hooks/useDB";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Issue } from "../global";

interface Props {
  issueId: number;
  onRefresh: () => void;
}

const statusVariant: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  Open: "default",
  Doing: "outline",
  Done: "secondary",
  Closed: "secondary",
};

export default function TopicView({ issueId, onRefresh }: Props) {
  const [issue, setIssue] = useState<Issue | null>(null);
  const { comments, refresh: refreshComments } = useComments(issueId);
  const [newComment, setNewComment] = useState("");

  useEffect(() => {
    window.mindboard.issues.show(issueId).then(setIssue);
  }, [issueId]);

  useEffect(() => {
    const id = setInterval(refreshComments, 3000);
    return () => clearInterval(id);
  }, [refreshComments]);

  const handleAddComment = async () => {
    if (!newComment.trim()) return;
    await window.mindboard.comments.add(issueId, "human", newComment);
    setNewComment("");
    refreshComments();
  };

  const handleAction = async (action: string) => {
    try {
      if (action === "close") await window.mindboard.issues.close(issueId);
      else if (action === "reopen") await window.mindboard.issues.reopen(issueId);
      const updated = await window.mindboard.issues.show(issueId);
      setIssue(updated);
      onRefresh();
    } catch (e: any) {
      alert(e.message);
    }
  };

  if (!issue) {
    return (
      <div className="flex items-center justify-center h-full">
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Issue header */}
      <div className="p-5 border-b border-border shrink-0">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-foreground leading-snug">
              <span className="text-muted-foreground font-mono mr-2">#{issue.id}</span>
              {issue.title}
            </h2>
            <div className="flex items-center gap-2.5 mt-2.5 flex-wrap">
              <Badge variant={statusVariant[issue.status] || "outline"}>
                {issue.status}
              </Badge>
              <span className="text-xs text-muted-foreground">by {issue.creator}</span>
              {issue.assignee && (
                <>
                  <span className="text-muted-foreground">→</span>
                  <span className="text-xs text-muted-foreground">{issue.assignee}</span>
                </>
              )}
              <span className="text-xs text-muted-foreground">{issue.created_at}</span>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            {issue.status !== "Closed" ? (
              <Button variant="outline" size="sm" onClick={() => handleAction("close")}
                className="text-emerald-400 border-emerald-400/30 hover:bg-emerald-400/10">
                Close Issue
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => handleAction("reopen")}
                className="text-blue-400 border-blue-400/30 hover:bg-blue-400/10">
                Reopen Issue
              </Button>
            )}
          </div>
        </div>
        {issue.body && (
          <p className="text-sm text-muted-foreground mt-3 leading-relaxed whitespace-pre-wrap">{issue.body}</p>
        )}
      </div>

      {/* Comments timeline */}
      <ScrollArea className="flex-1 min-h-0 px-5 py-4">
        {comments.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 py-12">
            <MessageSquare className="size-8 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">No comments yet</span>
          </div>
        ) : (
          <div className="space-y-4">
            {comments.map((c) => (
              <div key={c.id} className="flex gap-3">
                <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center text-[10px] font-bold text-secondary-foreground shrink-0 mt-0.5 uppercase">
                  {c.author[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">{c.author}</span>
                    <span className="text-[10px] text-muted-foreground">{c.created_at}</span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap break-words leading-relaxed">
                    {c.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>

      {/* Comment input */}
      <div className="p-4 border-t border-border shrink-0">
        <div className="flex gap-2.5">
          <Input
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleAddComment()}
            placeholder="Write a comment..."
          />
          <Button onClick={handleAddComment} disabled={!newComment.trim()}>
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}
