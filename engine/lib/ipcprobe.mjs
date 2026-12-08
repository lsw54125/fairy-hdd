import fs from "node:fs";

/** 逐个调用渲染进程用到的 IPC，抓出是哪一个把主进程炸掉 */
export async function runIpcProbe({ win, app }) {
  await new Promise((r) => win.webContents.once("did-finish-load", r));
  await new Promise((r) => setTimeout(r, 1200));

  const probes = ["status", "voicesList", "voicesSapiPresets", "pairInfo", "pairQr", "voicesPreview", "tts", "asr", "exportVideo"];
  for (const name of probes) {
    const js = `
      (async () => {
        const api = window.fairy;
        try {
          let r;
          switch (${JSON.stringify(name)}) {
            case "status": r = await api.status(); break;
            case "voicesList": r = await api.voices(); break;
            case "voicesSapiPresets": r = await api.voicesSapiPresets(); break;
            case "pairInfo": r = await api.pairInfo(); break;
            case "pairQr": r = await api.pairQr(); break;
            case "voicesPreview": r = { engine: (await api.voicesPreview("sapi-Huihui")).engine }; break;
            case "tts": r = { engine: (await api.tts("探针测试。")).engine }; break;
            case "asr": r = { text: (await api.asr(new ArrayBuffer(0))).text }; break;
            case "exportVideo": r = await api.exportVideo({ turns: [{ role: "user", text: "探针" }, { role: "assistant", text: "测试" }] }); break;
          }
          return JSON.stringify(r).slice(0, 160);
        } catch (e) {
          return "ERR " + (e && e.message ? e.message : String(e));
        }
      })()
    `;
    try {
      const out = await win.webContents.executeJavaScript(js);
      console.log(`PROBE ${name}: ${out}`);
    } catch (e) {
      console.log(`PROBE ${name}: IPC-THROW ${e.message}`);
    }
  }
  console.log("PROBE done");
  app.exit(0);
}
