const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('ice',{open:refresh=>ipcRenderer.invoke('open',refresh),save:()=>ipcRenderer.invoke('export')})
