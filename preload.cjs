const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("fairyCall", {
  /** 人设文本（从 persona/*.json 组装，主进程读好注入） */
  persona: (name) => ipcRenderer.invoke("fairy:persona", name),
  engineUrl: () => ipcRenderer.invoke("fairy:engine"),
});
