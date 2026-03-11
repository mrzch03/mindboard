import { contextBridge, ipcRenderer } from "electron";

const api = {
  agents: {
    list: () => ipcRenderer.invoke("agents:list"),
    register: (name: string, role: string, tags: string) =>
      ipcRenderer.invoke("agents:register", name, role, tags),
  },
  issues: {
    list: (status?: string, assignee?: string) =>
      ipcRenderer.invoke("issues:list", status, assignee),
    create: (title: string, body: string, priority: string, tags: string, creator: string) =>
      ipcRenderer.invoke("issues:create", title, body, priority, tags, creator),
    show: (id: number) => ipcRenderer.invoke("issues:show", id),
    claim: (id: number, agent: string) => ipcRenderer.invoke("issues:claim", id, agent),
    update: (id: number, summary: string) => ipcRenderer.invoke("issues:update", id, summary),
    submit: (id: number, agent: string, note: string) =>
      ipcRenderer.invoke("issues:submit", id, agent, note),
    close: (id: number) => ipcRenderer.invoke("issues:close", id),
    reopen: (id: number) => ipcRenderer.invoke("issues:reopen", id),
  },
  comments: {
    list: (issueId: number) => ipcRenderer.invoke("comments:list", issueId),
    add: (issueId: number, author: string, body: string) =>
      ipcRenderer.invoke("comments:add", issueId, author, body),
  },
  poll: (agentId: string) => ipcRenderer.invoke("poll", agentId),
};

export type MindboardAPI = typeof api;

contextBridge.exposeInMainWorld("mindboard", api);
