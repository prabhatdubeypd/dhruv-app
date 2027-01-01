const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("frame", { on: (f) => ipcRenderer.on("frame", (_, m) => f(m)), mouse: (v) => ipcRenderer.send("frameMouse", !!v), stop: () => ipcRenderer.send("frameStop") });
