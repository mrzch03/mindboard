export interface Project {
  id: number;
  name: string;
  description: string;
  path: string;
  mission: string;
  paused: number;
  created_at: string;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  mission: string;
  tags: string;
  project_id: number;
  interval_minutes: number;
  created_at: string;
}

export interface Issue {
  id: number;
  title: string;
  body: string;
  status: "Open" | "Doing" | "Done" | "Closed";
  priority: string;
  tags: string;
  creator: string;
  assignee: string | null;
  project_id: number;
  category: string;
  version: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Comment {
  id: number;
  issue_id?: number;
  author: string;
  body: string;
  mentions: string;
  created_at: string;
  issue_title?: string;
}

export interface Topic {
  id: number;
  title: string;
  body: string;
  project_id: number;
  author: string;
  created_at: string;
  updated_at: string;
}

export interface AgentStatus {
  loaded: boolean;
  running: boolean;
  pid: number | null;
  lastExitStatus: number | null;
  lastRunAt: string | null;
  intervalMinutes: number;
}

export interface MindboardAPI {
  dialog: {
    openDirectory: () => Promise<string | null>;
  };
  contextMenu: {
    workspace: (projectId: number) => Promise<void>;
    agent: (agentId: string) => Promise<void>;
  };
  onWorkspaceDelete: (callback: (projectId: number) => void) => () => void;
  onAgentDelete: (callback: (agentId: string) => void) => () => void;
  projects: {
    list: () => Promise<Project[]>;
    create: (dirPath: string) => Promise<{ id: number; name: string }>;
    delete: (id: number) => Promise<{ ok: boolean }>;
    updateMission: (id: number, mission: string) => Promise<{ ok: boolean }>;
    readMission: (id: number) => Promise<string>;
    saveMission: (id: number, mission: string) => Promise<{ ok: boolean }>;
    pause: (id: number) => Promise<{ ok: boolean }>;
    resume: (id: number) => Promise<{ ok: boolean }>;
  };
  agents: {
    list: (projectId?: number) => Promise<Agent[]>;
    register: (projectId: number, name: string, role: string, mission: string, tags: string, intervalMinutes: number) => Promise<{ id: string; name: string }>;
    update: (agentId: string, fields: { role?: string; mission?: string; tags?: string; interval_minutes?: number }) => Promise<{ ok: boolean }>;
    testRun: (agentId: string) => Promise<{ ok: boolean; pid?: number }>;
    getCommand: (agentId: string) => Promise<string>;
    logs: (agentName: string, tail?: number) => Promise<{ stdout: string; stderr: string }>;
    delete: (agentId: string) => Promise<{ ok: boolean }>;
    schedule: (agentId: string) => Promise<{ ok: boolean }>;
    unschedule: (agentId: string) => Promise<{ ok: boolean }>;
    statusAll: (names: string[]) => Promise<Record<string, AgentStatus>>;
  };
  issues: {
    list: (projectId?: number, status?: string, assignee?: string) => Promise<Issue[]>;
    create: (projectId: number, title: string, body: string, priority: string, tags: string, creator: string, category?: string) => Promise<{ id: number }>;
    show: (id: number) => Promise<Issue>;
    claim: (id: number, agent: string) => Promise<{ ok: boolean }>;
    update: (id: number, summary: string) => Promise<{ ok: boolean }>;
    submit: (id: number, agent: string, note: string) => Promise<{ ok: boolean }>;
    close: (id: number) => Promise<{ ok: boolean }>;
    reopen: (id: number) => Promise<{ ok: boolean }>;
    reorder: (updates: { id: number; sort_order: number }[]) => Promise<{ ok: boolean }>;
  };
  comments: {
    list: (issueId: number) => Promise<Comment[]>;
    add: (issueId: number, author: string, body: string) => Promise<{ ok: boolean }>;
  };
  topics: {
    list: (projectId?: number) => Promise<Topic[]>;
    create: (projectId: number, title: string, body: string, author: string) => Promise<{ id: number }>;
    show: (id: number) => Promise<Topic>;
    comments: {
      list: (topicId: number) => Promise<Comment[]>;
      add: (topicId: number, author: string, body: string) => Promise<{ ok: boolean }>;
    };
  };
  poll: (agentId: string) => Promise<{
    currentTask: Issue | null;
    openIssues: Issue[];
    mentions: Comment[];
  }>;
}

declare global {
  interface Window {
    mindboard: MindboardAPI;
  }
}
