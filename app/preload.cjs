const { contextBridge, ipcRenderer } = require("electron");
const on = (k) => (f) => { const h = (_, v) => f(v); ipcRenderer.on(k, h); return () => ipcRenderer.removeListener(k, h); };
contextBridge.exposeInMainWorld("dhruvApp", {
  active: (v) => ipcRenderer.send("active", !!v), mouse: (v) => ipcRenderer.send("mouse", !!v), mic: (v) => ipcRenderer.send("mic", !!v), close: () => ipcRenderer.send("close"), ready: (v) => ipcRenderer.send("ready", !!v), onSettings: on("settings"),
  setup: () => ipcRenderer.invoke("setup"), onSetup: on("setup"), retry: () => ipcRenderer.send("retry"), welcomed: () => ipcRenderer.send("welcomed"),
  login: (v) => ipcRenderer.invoke("login", v), onFull: on("full"), onWake: on("wake"), onMic: on("mic"),
});
