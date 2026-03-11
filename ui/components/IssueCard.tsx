import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Issue } from "../global";

const priorityVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  high: "destructive",
  medium: "outline",
  low: "secondary",
};

const statusColor: Record<string, string> = {
  Open: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  Doing: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  Done: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  Closed: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30",
};

const categoryStyle: Record<string, { label: string; color: string }> = {
  requirement: { label: "Requirement", color: "bg-sky-500/15 text-sky-400" },
  bug: { label: "Bug", color: "bg-red-500/15 text-red-400" },
  feature: { label: "Feature", color: "bg-violet-500/15 text-violet-400" },
  improvement: { label: "Improvement", color: "bg-teal-500/15 text-teal-400" },
};

interface Props {
  issue: Issue;
  onClick?: () => void;
}

export default function IssueCard({ issue, onClick }: Props) {
  const tags: string[] = JSON.parse(issue.tags || "[]");
  const cardRef = useRef<HTMLDivElement>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <motion.div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative p-3 bg-card rounded-xl border border-border cursor-pointer transition-colors overflow-hidden group"
      whileHover={{ scale: 1.02, y: -2 }}
      transition={{ duration: 0.15 }}
    >
      {/* Magic radial glow on hover */}
      {isHovered && (
        <div
          className="pointer-events-none absolute inset-0 opacity-20 transition-opacity"
          style={{
            background: `radial-gradient(250px circle at ${mousePos.x}px ${mousePos.y}px, var(--primary), transparent 70%)`,
          }}
        />
      )}

      {/* Animated border beam */}
      {isHovered && (
        <div className="absolute inset-0 rounded-xl pointer-events-none overflow-hidden">
          <div
            className="absolute animate-spin"
            style={{
              background: "conic-gradient(from 0deg, transparent, var(--primary), transparent 30%)",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              animationDuration: "3s",
              width: "200%",
              height: "200%",
            }}
          />
          {/* Inner mask to keep background solid */}
          <div className="absolute inset-px rounded-xl bg-card" />
        </div>
      )}

      {/* Content */}
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <h4 className="text-sm font-medium text-card-foreground leading-snug group-hover:text-white transition-colors">
            {issue.title}
          </h4>
          <div className="flex items-center gap-1.5 shrink-0">
            {issue.category && categoryStyle[issue.category] && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${categoryStyle[issue.category].color}`}>
                {categoryStyle[issue.category].label}
              </span>
            )}
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${statusColor[issue.status] || ""}`}>
              {issue.status}
            </span>
            <span className="text-[10px] text-muted-foreground font-mono">#{issue.id}</span>
          </div>
        </div>

        {issue.body && (
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">{issue.body}</p>
        )}

        <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
          <Badge variant={priorityVariant[issue.priority] || "outline"} className="text-[10px] h-5">
            {issue.priority}
          </Badge>
          {tags.map((tag) => (
            <Badge key={tag} variant="secondary" className="text-[10px] h-5">
              {tag}
            </Badge>
          ))}
          {issue.assignee && (
            <span className="text-[10px] text-muted-foreground ml-auto flex items-center gap-1">
              <User className="size-3" />
              {issue.assignee}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
