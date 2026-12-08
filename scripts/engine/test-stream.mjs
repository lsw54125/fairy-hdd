// 流式朗读后端测试：逐句合成回调的时序与音频大小
import fs from "node:fs";
import { TtsClient } from "../../engine/lib/tts.mjs";

const tts = new TtsClient();
const text = "你好！我是 Fairy。现在文字会跟着语音一个字一个字出现。你听到的每一句，都是刚从本机合成出来的。";
const t0 = Date.now();
let n = 0;
const segs = [];

await tts.speakStream(text, (seg) => {
  n++;
  segs.push(seg);
  console.log(
    `  #${seg.index + 1} +${((Date.now() - t0) / 1000).toFixed(2)}s  ${seg.text.length}字  ${Math.round(seg.bytes / 1024)}KB  ${seg.engine}  「${seg.text.slice(0, 18)}」`,
  );
});

console.log(`[完成] ${segs.length} 段 / ${((Date.now() - t0) / 1000).toFixed(1)}s（首段 +${((segs[0] ? 0 : 0) + 0).toFixed(1)}s 之后为后台继续）`);
tts.stop();
process.exit(0);
