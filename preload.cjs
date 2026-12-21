const { contextBridge, ipcRenderer } = require("electron");
async function trialRequest(...args) {
  const result = await ipcRenderer.invoke("trial", ...args);
  if (result?.failure)
    throw Object.assign(Error(result.failure.message), {
      code: result.failure.code,
    });
  return result;
}
contextBridge.exposeInMainWorld("ice", {
  updates: (key) => ipcRenderer.invoke("updates", key),
  slots: (key) => ipcRenderer.invoke("slots", key),
  slot: (action, version, job) =>
    ipcRenderer.invoke("slot", action, version, job),
  locations: (key) => ipcRenderer.invoke("locations", key),
  gallery: (id) => ipcRenderer.invoke("gallery", id),
  crest: (id) => ipcRenderer.invoke("crest", id),
  history: () => ipcRenderer.invoke("history"),
  open: (refresh) => ipcRenderer.invoke("open", refresh),
  save: () => ipcRenderer.invoke("export"),
  photos: (action, offset) => ipcRenderer.invoke("photos", action, offset),
  auto: (policy) => trialRequest("auto", policy),
  trial: (action, request) => trialRequest(action, request),
  edit: (action, payload) => ipcRenderer.invoke("edit", action, payload),
  status: () => ipcRenderer.invoke("status"),
});
