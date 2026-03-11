import { useState, useEffect, useCallback } from "react";
import type { Agent, Issue, Comment, Project, Topic } from "../global";

const api = () => window.mindboard;

export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const refresh = useCallback(() => {
    api().projects.list().then(setProjects);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  return { projects, refresh };
}

export function useAgents(projectId: number | null) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const refresh = useCallback(() => {
    if (projectId) api().agents.list(projectId).then(setAgents);
    else setAgents([]);
  }, [projectId]);
  useEffect(() => { refresh(); }, [refresh]);
  return { agents, refresh };
}

export function useIssues(projectId: number | null) {
  const [issues, setIssues] = useState<Issue[]>([]);
  const refresh = useCallback(() => {
    if (projectId) api().issues.list(projectId).then(setIssues);
    else setIssues([]);
  }, [projectId]);
  useEffect(() => { refresh(); }, [refresh]);
  return { issues, refresh };
}

export function useComments(issueId: number | null) {
  const [comments, setComments] = useState<Comment[]>([]);
  const refresh = useCallback(() => {
    if (issueId) api().comments.list(issueId).then(setComments);
    else setComments([]);
  }, [issueId]);
  useEffect(() => { refresh(); }, [refresh]);
  return { comments, refresh };
}

export function useTopics(projectId: number | null) {
  const [topics, setTopics] = useState<Topic[]>([]);
  const refresh = useCallback(() => {
    if (projectId) api().topics.list(projectId).then(setTopics);
    else setTopics([]);
  }, [projectId]);
  useEffect(() => { refresh(); }, [refresh]);
  return { topics, refresh };
}

export function useTopicComments(topicId: number | null) {
  const [comments, setComments] = useState<Comment[]>([]);
  const refresh = useCallback(() => {
    if (topicId) api().topics.comments.list(topicId).then(setComments);
    else setComments([]);
  }, [topicId]);
  useEffect(() => { refresh(); }, [refresh]);
  return { comments, refresh };
}

export function usePolling(refreshFns: (() => void)[], intervalMs = 3000) {
  useEffect(() => {
    const id = setInterval(() => {
      refreshFns.forEach((fn) => fn());
    }, intervalMs);
    return () => clearInterval(id);
  }, [refreshFns, intervalMs]);
}
