const { contextBridge, ipcRenderer } = require("electron");

const api = {
  dialog: {
    openDirectory: () => ipcRenderer.invoke("dialog:openDirectory"),
  },
  contextMenu: {
    workspace: (projectId) => ipcRenderer.invoke("context-menu:workspace", projectId),
    agent: (agentId) => ipcRenderer.invoke("context-menu:agent", agentId),
  },
  onWorkspaceDelete: (callback) => {
    const handler = (_e, projectId) => callback(projectId);
    ipcRenderer.on("workspace:delete", handler);
    return () => ipcRenderer.removeListener("workspace:delete", handler);
  },
  onAgentDelete: (callback) => {
    const handler = (_e, agentId) => callback(agentId);
    ipcRenderer.on("agent:delete", handler);
    return () => ipcRenderer.removeListener("agent:delete", handler);
  },
  projects: {
    list: () => ipcRenderer.invoke("projects:list"),
    create: (dirPath) => ipcRenderer.invoke("projects:create", dirPath),
    delete: (id) => ipcRenderer.invoke("projects:delete", id),
    updateMission: (id, mission) => ipcRenderer.invoke("projects:updateMission", id, mission),
    readMission: (id) => ipcRenderer.invoke("projects:readMission", id),
    saveMission: (id, mission) => ipcRenderer.invoke("projects:saveMission", id, mission),
    pause: (id) => ipcRenderer.invoke("projects:pause", id),
    resume: (id) => ipcRenderer.invoke("projects:resume", id),
  },
  agents: {
    list: (projectId) => ipcRenderer.invoke("agents:list", projectId),
    register: (projectId, name, role, mission, tags, intervalMinutes) =>
      ipcRenderer.invoke("agents:register", projectId, name, role, mission, tags, intervalMinutes),
    update: (agentId, fields) => ipcRenderer.invoke("agents:update", agentId, fields),
    testRun: (agentId) => ipcRenderer.invoke("agents:testRun", agentId),
    getCommand: (agentId) => ipcRenderer.invoke("agents:getCommand", agentId),
    logs: (agentName, tail) => ipcRenderer.invoke("agents:logs", agentName, tail),
    delete: (agentId) => ipcRenderer.invoke("agents:delete", agentId),
    schedule: (agentId) => ipcRenderer.invoke("agents:schedule", agentId),
    unschedule: (agentId) => ipcRenderer.invoke("agents:unschedule", agentId),
    statusAll: (names) => ipcRenderer.invoke("agents:statusAll", names),
  },
  issues: {
    list: (projectId, status, assignee) =>
      ipcRenderer.invoke("issues:list", projectId, status, assignee),
    create: (projectId, title, body, priority, tags, creator, category) =>
      ipcRenderer.invoke("issues:create", projectId, title, body, priority, tags, creator, category),
    show: (id) => ipcRenderer.invoke("issues:show", id),
    claim: (id, agent) => ipcRenderer.invoke("issues:claim", id, agent),
    update: (id, summary) => ipcRenderer.invoke("issues:update", id, summary),
    submit: (id, agent, note) =>
      ipcRenderer.invoke("issues:submit", id, agent, note),
    close: (id) => ipcRenderer.invoke("issues:close", id),
    reopen: (id) => ipcRenderer.invoke("issues:reopen", id),
    reorder: (updates) => ipcRenderer.invoke("issues:reorder", updates),
  },
  comments: {
    list: (issueId) => ipcRenderer.invoke("comments:list", issueId),
    add: (issueId, author, body) =>
      ipcRenderer.invoke("comments:add", issueId, author, body),
  },
  topics: {
    list: (projectId) => ipcRenderer.invoke("topics:list", projectId),
    create: (projectId, title, body, author) =>
      ipcRenderer.invoke("topics:create", projectId, title, body, author),
    show: (id) => ipcRenderer.invoke("topics:show", id),
    comments: {
      list: (topicId) => ipcRenderer.invoke("topics:comments:list", topicId),
      add: (topicId, author, body) =>
        ipcRenderer.invoke("topics:comments:add", topicId, author, body),
    },
  },
  poll: (agentId) => ipcRenderer.invoke("poll", agentId),
};

contextBridge.exposeInMainWorld("mindboard", api);
