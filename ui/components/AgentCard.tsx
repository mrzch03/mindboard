import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { CalendarClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Agent, Issue, AgentStatus } from "../global";

interface Props {
  agent: Agent;
  issues: Issue[];
  status?: AgentStatus;
  onClick?: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

function getStatusInfo(status?: AgentStatus) {
  if (!status || !status.loaded) {
    return { label: "Offline", color: "bg-zinc-500", pulse: false };
  }
  if (status.running) {
    return { label: "Running", color: "bg-blue-500", pulse: true };
  }
  // claude CLI often exits with code 1 on normal completion — don't treat as error
  return { label: "Idle", color: "bg-emerald-500", pulse: false };
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function formatNextRun(lastRunAt: string | null, intervalMinutes: number): string | null {
  if (!lastRunAt) return null;
  const next = new Date(lastRunAt).getTime() + intervalMinutes * 60000;
  const diff = next - Date.now();
  if (diff <= 0) return "any moment";
  const mins = Math.ceil(diff / 60000);
  if (mins < 60) return `in ${mins}m`;
  return `in ${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export default function AgentCard({ agent, issues, status, onClick, onContextMenu }: Props) {
  const tags: string[] = JSON.parse(agent.tags || "[]");
  const activeCount = issues.filter(
    (i) => i.assignee === agent.name && i.status === "Doing"
  ).length;
  const statusInfo = getStatusInfo(status);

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
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={onClick}
      onContextMenu={onContextMenu}
      className="relative p-4 bg-card rounded-xl border border-border cursor-default transition-colors overflow-hidden group"
      whileHover={{ scale: 1.02, y: -2 }}
      transition={{ duration: 0.15 }}
    >
      {/* Radial glow on hover */}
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
          <div className="absolute inset-px rounded-xl bg-card" />
        </div>
      )}

      {/* Content */}
      <div className="relative z-10 space-y-3">
        {/* Status row */}
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className={`inline-block w-2 h-2 rounded-full ${statusInfo.color} ${statusInfo.pulse ? "animate-pulse" : ""}`} />
            {statusInfo.label}
            {status?.lastRunAt && !status.running && (
              <span className="text-muted-foreground/60">· {formatRelativeTime(status.lastRunAt)}</span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <CalendarClock className="size-3" />
            {status?.loaded ? (
              <span className="text-emerald-400">
                {(() => {
                  const next = formatNextRun(status.lastRunAt, status.intervalMinutes);
                  return next ? `next ${next}` : `every ${agent.interval_minutes}m`;
                })()}
              </span>
            ) : (
              <span className="text-zinc-500">N/A</span>
            )}
          </span>
        </div>

        {/* Avatar + Name */}
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-sm font-bold text-secondary-foreground uppercase shrink-0">
            {agent.name[0]}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-card-foreground truncate group-hover:text-white transition-colors">
              {agent.name}
            </p>
            {agent.role && (
              <p className="text-[11px] text-muted-foreground truncate">{agent.role}</p>
            )}
          </div>
        </div>

        {/* Tags */}
        {tags.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            {tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="text-[10px] h-5">
                {tag}
              </Badge>
            ))}
          </div>
        )}

        {/* Task count */}
        <p className="text-xs text-muted-foreground">
          {activeCount > 0 ? `${activeCount} active task${activeCount > 1 ? "s" : ""}` : "No active tasks"}
        </p>

        {/* Mission */}
        {agent.mission && (
          <>
            <div className="border-t border-border" />
            <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
              {agent.mission}
            </p>
          </>
        )}
      </div>
    </motion.div>
  );
}
