// The only things the page may ask of the program.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("chaykaArt", {
  read: () => ipcRenderer.invoke("art:read"),
  choose: () => ipcRenderer.invoke("art:choose"),
  forget: () => ipcRenderer.invoke("art:forget"),
});
