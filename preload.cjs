const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ice", {
  locations: (key) => ipcRenderer.invoke("locations", key),
  gallery: (id) => ipcRenderer.invoke("gallery", id),
  crest: (id) => ipcRenderer.invoke("crest", id),
  history: () => ipcRenderer.invoke("history"),
  open: (refresh) => ipcRenderer.invoke("open", refresh),
  save: () => ipcRenderer.invoke("export"),
  photos: (action, offset) => ipcRenderer.invoke("photos", action, offset),
  auto: (policy) => ipcRenderer.invoke("trial", "auto", policy),
  trial: (action, request) => ipcRenderer.invoke("trial", action, request),
  edit: (action, payload) => ipcRenderer.invoke("edit", action, payload),
  status: () => ipcRenderer.invoke("status"),
});
