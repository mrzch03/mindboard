import { useState } from "react";
import { MessageSquare, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Topic } from "../global";

interface Props {
  topics: Topic[];
  projectId: number;
  onSelect: (id: number) => void;
  onRefresh: () => void;
}

export default function TopicList({ topics, projectId, onSelect, onRefresh }: Props) {
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const handleCreate = async () => {
    if (!title.trim()) return;
    await window.mindboard.topics.create(projectId, title.trim(), body.trim(), "human");
    setTitle("");
    setBody("");
    setShowCreate(false);
    onRefresh();
  };

  return (
    <div className="h-full flex flex-col p-5 gap-4">
      <div className="flex items-center justify-between shrink-0">
        <h2 className="text-base font-semibold text-foreground">Discussions</h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{topics.length} topics</span>
          <Button size="sm" variant="outline" onClick={() => setShowCreate(!showCreate)}>
            <Plus className="size-3.5 mr-1" />
            New
          </Button>
        </div>
      </div>

      {showCreate && (
        <div className="space-y-2 p-4 rounded-xl border border-border bg-card shrink-0">
          <Input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Topic title"
          />
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="What do you want to discuss? (optional)"
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button size="sm" onClick={handleCreate} disabled={!title.trim()}>Create</Button>
          </div>
        </div>
      )}

      <ScrollArea className="flex-1">
        <div className="space-y-1.5">
          {topics.length === 0 && !showCreate && (
            <div className="flex flex-col items-center justify-center h-32 gap-2">
              <MessageSquare className="size-8 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">No discussions yet</span>
            </div>
          )}
          {topics.map((topic) => (
            <button
              key={topic.id}
              onClick={() => onSelect(topic.id)}
              className="w-full text-left p-3.5 rounded-xl border border-border hover:border-ring/30 bg-card hover:bg-card/80 transition-all group"
            >
              <div className="flex items-center gap-2.5">
                <MessageSquare className="size-4 text-muted-foreground shrink-0" />
                <span className="text-sm text-card-foreground font-medium truncate group-hover:text-white transition-colors">
                  {topic.title}
                </span>
                <span className="text-[10px] text-muted-foreground ml-auto shrink-0">
                  {topic.author}
                </span>
              </div>
              {topic.body && (
                <p className="text-xs text-muted-foreground mt-1.5 ml-[30px] line-clamp-2">{topic.body}</p>
              )}
              <div className="flex items-center gap-2 mt-1.5 ml-[30px]">
                <span className="text-[10px] text-muted-foreground">{topic.updated_at}</span>
              </div>
            </button>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
