const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ice", {
  history: () => ipcRenderer.invoke("history"),
  open: (refresh) => ipcRenderer.invoke("open", refresh),
  save: () => ipcRenderer.invoke("export"),
  photos: (action, offset) => ipcRenderer.invoke("photos", action, offset),
  trial: (action) => ipcRenderer.invoke("trial", action),
  edit: (action, payload) => ipcRenderer.invoke("edit", action, payload),
  status: () => ipcRenderer.invoke("status"),
});
