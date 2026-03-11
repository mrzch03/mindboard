import { useState, useEffect } from "react";
import { MessageSquare } from "lucide-react";
import { useTopicComments } from "../hooks/useDB";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Topic } from "../global";

interface Props {
  topicId: number;
  onRefresh: () => void;
}

export default function DiscussionView({ topicId, onRefresh }: Props) {
  const [topic, setTopic] = useState<Topic | null>(null);
  const { comments, refresh: refreshComments } = useTopicComments(topicId);
  const [newComment, setNewComment] = useState("");

  useEffect(() => {
    window.mindboard.topics.show(topicId).then(setTopic);
  }, [topicId]);

  useEffect(() => {
    const id = setInterval(refreshComments, 3000);
    return () => clearInterval(id);
  }, [refreshComments]);

  const handleAddComment = async () => {
    if (!newComment.trim()) return;
    await window.mindboard.topics.comments.add(topicId, "human", newComment);
    setNewComment("");
    refreshComments();
    onRefresh();
  };

  if (!topic) {
    return (
      <div className="flex items-center justify-center h-full">
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Topic header */}
      <div className="p-5 border-b border-border shrink-0">
        <h2 className="text-lg font-semibold text-foreground leading-snug">{topic.title}</h2>
        <div className="flex items-center gap-2.5 mt-2">
          <span className="text-xs text-muted-foreground">by {topic.author}</span>
          <span className="text-xs text-muted-foreground">{topic.created_at}</span>
        </div>
        {topic.body && (
          <p className="text-sm text-muted-foreground mt-3 leading-relaxed whitespace-pre-wrap">{topic.body}</p>
        )}
      </div>

      {/* Replies */}
      <ScrollArea className="flex-1 px-5 py-4">
        {comments.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 py-12">
            <MessageSquare className="size-8 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">No replies yet</span>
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

      {/* Reply input */}
      <div className="p-4 border-t border-border shrink-0">
        <div className="flex gap-2.5">
          <Input
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleAddComment()}
            placeholder="Write a reply..."
          />
          <Button onClick={handleAddComment} disabled={!newComment.trim()}>
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}
