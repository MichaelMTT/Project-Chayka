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
  page: (name) => ipcRenderer.invoke("page", name),
  updates: (key) => ipcRenderer.invoke("updates", key),
  slots: (key) => ipcRenderer.invoke("slots", key),
  slot: (action, version, job) =>
    ipcRenderer.invoke("slot", action, version, job),
  locations: (key) => ipcRenderer.invoke("locations", key),
  gallery: (id) => ipcRenderer.invoke("gallery", id),
  crest: (id) => ipcRenderer.invoke("crest", id),
  lineupReview: (version, raw) => ipcRenderer.invoke("lineupReview", version, raw),
  history: () => ipcRenderer.invoke("history"),
  open: (refresh) => ipcRenderer.invoke("open", refresh),
  save: () => ipcRenderer.invoke("export"),
  photos: (action, offset, upload) =>
    ipcRenderer.invoke("photos", action, offset, upload),

  trial: (action, request) => trialRequest(action, request),
  edit: async (action, payload) => {
    const result = await ipcRenderer.invoke("edit", action, payload);
    if (action === "export") window.dispatchEvent(new Event("blue-export"));
    return result;
  },
  status: () => ipcRenderer.invoke("status"),
});
