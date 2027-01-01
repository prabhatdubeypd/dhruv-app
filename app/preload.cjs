const { contextBridge, ipcRenderer } = require("electron");
const on = (k) => (f) => { const h = (_, v) => f(v); ipcRenderer.on(k, h); return () => ipcRenderer.removeListener(k, h); };
contextBridge.exposeInMainWorld("dhruvApp", {
  active: (v) => ipcRenderer.send("active", !!v), mouse: (v) => ipcRenderer.send("mouse", !!v), mic: (v) => ipcRenderer.send("mic", !!v), camera: (v) => ipcRenderer.send("camera", !!v), close: () => ipcRenderer.send("close"), ready: (v) => ipcRenderer.send("ready", !!v), onSettings: on("settings"),
  control: (v) => ipcRenderer.send("control", v && { on: !!v.on, reading: !!v.reading, name: String(v.name || "").slice(0, 40), text: String(v.text || "").slice(0, 120), box: v.box || null }), onHalt: on("halt"),
  unseen: (v) => ipcRenderer.invoke("unseen", !!v),
  area: (v) => ipcRenderer.invoke("area", v),
  setup: () => ipcRenderer.invoke("setup"), onSetup: on("setup"), retry: () => ipcRenderer.send("retry"), welcomed: () => ipcRenderer.send("welcomed"),
  login: (v) => ipcRenderer.invoke("login", v), onFull: on("full"), onWake: on("wake"), onMic: on("mic"), onAgain: on("again"), onLocked: on("locked"), onNoCamera: on("noCamera"), onType: on("type"), open: () => ipcRenderer.send("open"), dance: (v) => ipcRenderer.send("dance", !!v), update: () => ipcRenderer.invoke("update"), onUpdate: on("update"),
});
