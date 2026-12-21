const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ice", {
  open: (refresh) => ipcRenderer.invoke("open", refresh),
  save: () => ipcRenderer.invoke("export"),
  photos: (action, offset) => ipcRenderer.invoke("photos", action, offset),
  status: () => ipcRenderer.invoke("status"),
});
