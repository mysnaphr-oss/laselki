const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("Net", { send: (s) => ipcRenderer.send("send", s), on: (cb) => ipcRenderer.on("msg", (_, s) => cb(s)) });
