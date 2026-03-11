import { useState, useMemo, useEffect } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import ProjectSidebar from "./components/ProjectSidebar";
import SortableBoard from "./components/SortableBoard";
import TopicList from "./components/TopicList";
import DiscussionView from "./components/DiscussionView";
import AgentSidebar from "./components/AgentSidebar";
import AgentSetupPage from "./components/AgentSetupPage";
import AgentDashboard from "./components/AgentDashboard";
import { useProjects, useAgents, useIssues, useTopics, usePolling } from "./hooks/useDB";

export default function App() {
  const { projects, refresh: refreshProjects } = useProjects();
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);
  const [showAgentSetup, setShowAgentSetup] = useState(false);

  const { agents, refresh: refreshAgents } = useAgents(selectedProjectId);
  const { issues, refresh: refreshIssues } = useIssues(selectedProjectId);
  const { topics, refresh: refreshTopics } = useTopics(selectedProjectId);

  // Auto-select first project on load
  useEffect(() => {
    if (projects.length > 0 && selectedProjectId === null) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const refreshAll = useMemo(
    () => [refreshProjects, refreshAgents, refreshIssues, refreshTopics],
    [refreshProjects, refreshAgents, refreshIssues, refreshTopics]
  );
  usePolling(refreshAll);

  const handleSelectProject = (id: number) => {
    setSelectedProjectId(id);
    setSelectedTopicId(null);
  };

  return (
    <TooltipProvider>
      <div className="h-full flex flex-col bg-background">
        {/* macOS titlebar drag region */}
        <div className="drag-region h-12 bg-card border-b border-border flex items-center justify-center shrink-0 relative">
          <span className="no-drag text-[11px] font-medium text-muted-foreground tracking-widest uppercase">Mindboard</span>
        </div>

        <div className="flex flex-1 min-h-0">
          {/* Left sidebar - Projects */}
          <ProjectSidebar
            projects={projects}
            selectedId={selectedProjectId}
            onSelect={handleSelectProject}
            onRefresh={refreshProjects}
          />

          {/* Main content */}
          <main className="flex-1 min-w-0 bg-card/30 overflow-hidden flex flex-col">
            {showAgentSetup && selectedProjectId ? (
              <AgentSetupPage
                projectId={selectedProjectId}
                workspacePath={projects.find((p) => p.id === selectedProjectId)?.path || ""}
                onCancel={() => setShowAgentSetup(false)}
                onCreated={() => { refreshAgents(); setShowAgentSetup(false); }}
              />
            ) : selectedProjectId ? (
              selectedTopicId !== null ? (
                <div className="h-full flex flex-col">
                  <div className="px-5 pt-3 shrink-0">
                    <button
                      onClick={() => setSelectedTopicId(null)}
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M15 18l-6-6 6-6"/>
                      </svg>
                      Back to discussions
                    </button>
                  </div>
                  <DiscussionView topicId={selectedTopicId} onRefresh={refreshTopics} />
                </div>
              ) : (
                <Tabs defaultValue="board" className="h-full flex flex-col">
                  <div className="px-5 pt-4 shrink-0">
                    <TabsList>
                      <TabsTrigger value="board">Board</TabsTrigger>
                      <TabsTrigger value="topics">Discussions</TabsTrigger>
                      <TabsTrigger value="agents">Agents</TabsTrigger>
                    </TabsList>
                  </div>
                  <TabsContent value="board" className="flex-1 min-h-0">
                    <SortableBoard
                      issues={issues}
                      agents={agents}
                      project={projects.find((p) => p.id === selectedProjectId)!}
                      onRefresh={() => { refreshIssues(); refreshProjects(); }}
                    />
                  </TabsContent>
                  <TabsContent value="topics" className="flex-1 min-h-0">
                    <TopicList
                      topics={topics}
                      projectId={selectedProjectId}
                      onSelect={setSelectedTopicId}
                      onRefresh={refreshTopics}
                    />
                  </TabsContent>
                  <TabsContent value="agents" className="flex-1 min-h-0">
                    <AgentDashboard
                      agents={agents}
                      issues={issues}
                      projectId={selectedProjectId}
                      onAddAgent={() => setShowAgentSetup(true)}
                      onRefreshAgents={refreshAgents}
                    />
                  </TabsContent>
                </Tabs>
              )
            ) : (
              <div className="flex items-center justify-center h-full">
                <span className="text-sm text-muted-foreground">Select or create a workspace to get started</span>
              </div>
            )}
          </main>

          {/* Right sidebar - Agents */}
          <AgentSidebar
            agents={agents}
            issues={issues}
            projectId={selectedProjectId}
            onRefreshAgents={refreshAgents}
            onAddAgent={() => setShowAgentSetup(true)}
          />
        </div>
      </div>
    </TooltipProvider>
  );
}
