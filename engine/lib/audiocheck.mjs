import fs from "node:fs";

/** 在渲染进程里用 Audio 播一段 TTS 结果，回报真实播放状态 */
export async function runAudioCheck({ win, tts, llm, app }) {
  await new Promise((r) => win.webContents.once("did-finish-load", r));
  await new Promise((r) => setTimeout(r, 1500));

  const r = await tts.speak("音频链路测试，如果你能听到这句话，就说明正常。");
  const b64 = fs.readFileSync(r.file).toString("base64");

  const js = `
    (async () => {
      const out = { autoplayPolicyHint: navigator.userActivation ? navigator.userActivation.hasBeenActive : null };
      const a = new Audio(${JSON.stringify("data:audio/wav;base64,")} + ${JSON.stringify(b64)});
      out.duration = a.duration;
      try { await a.play(); out.played = true; } catch (e) { out.played = false; out.playError = e.name + ": " + e.message; }
      await new Promise((res) => setTimeout(res, 1200));
      out.currentTime = +(a.currentTime || 0).toFixed(2);
      out.paused = a.paused;
      out.volume = a.volume;
      out.engine = "gpt-sovits";
      return JSON.stringify(out);
    })()
  `;
  const report = await win.webContents.executeJavaScript(js);
  console.log("AUDIOCHECK " + report);
  tts.stop();
  await llm.dispose();
  app.exit(0);
}
