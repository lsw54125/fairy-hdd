/** 手机端页面（扫码后打开）：文字对话 + 按住说话 */
export const MOBILE_HTML = `<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<title>Fairy · 手机端</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;background:#0b1220;color:#e7eefc;display:flex;flex-direction:column;height:100dvh}
header{padding:14px 16px;font-weight:600;border-bottom:1px solid #1e293b;display:flex;gap:8px;align-items:center;flex:0 0 auto}
.dot{width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 8px #22c55e}
#st{margin-left:auto;font-size:12px;color:#7d8fb3;font-weight:400}
#log{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
.m{max-width:86%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;word-break:break-word}
.u{align-self:flex-end;background:#1d4ed8;color:#fff;border-bottom-right-radius:4px}
.a{align-self:flex-start;background:#151f33;border:1px solid #24344f;border-bottom-left-radius:4px}
.s{align-self:center;font-size:12px;color:#7d8fb3;background:#0e1728;border:1px solid #1e293b;padding:5px 12px;border-radius:999px}
form{display:flex;gap:8px;padding:10px;border-top:1px solid #1e293b;background:#0b1220;flex:0 0 auto}
input{flex:1;padding:11px 13px;border-radius:12px;border:1px solid #24344f;background:#101a2b;color:#e7eefc;font-size:15px;outline:none}
button{border:0;border-radius:12px;font-weight:600;color:#fff;background:#2563eb;cursor:pointer}
button:disabled{opacity:.5}
#send{padding:11px 15px}
#talk{width:100%;margin:0;padding:16px;font-size:16px;background:#12203a;border:1px solid #24344f}
#talk.rec{background:#dc2626;border-color:#dc2626}
.footbar{display:flex;gap:8px;padding:0 10px 12px;flex:0 0 auto}
</style>
<header><span class="dot"></span> Fairy<span id="st">已配对本机</span></header>
<div id="log"><div class="m a">手机已连上。可以直接打字，也可以按住下面的按钮说话。</div></div>
<form id="f"><input id="i" placeholder="和 Fairy 说话…" autocomplete="off"><button id="send">发送</button></form>
<div class="footbar"><button id="talk">按住说话</button></div>
<script>
const t = new URLSearchParams(location.search).get('t');
const log = document.getElementById('log'), i = document.getElementById('i'), b = document.getElementById('send');
const talk = document.getElementById('talk'), st = document.getElementById('st');
function add(cls, txt) { const d = document.createElement('div'); d.className = 'm ' + cls; d.textContent = txt; log.appendChild(d); log.scrollTop = 1e9; return d; }
function sys(txt) { add('s', txt); }

async function sendText(v) {
  if (!v) return;
  add('u', v);
  b.disabled = true;
  const w = add('a', '…');
  try {
    const r = await fetch('/api/chat?t=' + encodeURIComponent(t), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: v, speak: true })
    });
    const j = await r.json();
    w.textContent = j.text || ('出错：' + (j.error || '未知'));
    if (j.audio) new Audio('data:audio/wav;base64,' + j.audio).play().catch(() => {});
  } catch (e) { w.textContent = '请求失败：' + e.message; }
  finally { b.disabled = false; }
}
document.getElementById('f').onsubmit = (e) => { e.preventDefault(); const v = i.value.trim(); i.value = ''; sendText(v); };

/* ---- 按住说话 ---- */
let rec = null, chunks = [], recording = false;
async function startRec() {
  if (recording) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '' });
    chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop());
      talk.classList.remove('rec'); talk.textContent = '按住说话';
      const blob = new Blob(chunks, { type: 'audio/webm' });
      if (blob.size < 1500) { sys('录音太短'); return; }
      st.textContent = '听写中…';
      try {
        const r = await fetch('/api/asr?t=' + encodeURIComponent(t), {
          method: 'POST', headers: { 'content-type': 'audio/webm' }, body: blob
        });
        const j = await r.json();
        st.textContent = '已配对本机';
        if (j.text) { sys('🎤 ' + j.text + '（' + j.ms + 'ms）'); sendText(j.text); }
        else sys('没听清：' + (j.error || '再说一次？'));
      } catch (e) { st.textContent = '已配对本机'; sys('听写失败：' + e.message); }
    };
    rec.start();
    recording = true;
    talk.classList.add('rec'); talk.textContent = '松手结束';
    st.textContent = '录音中…';
  } catch (e) { sys('麦克风不可用：' + e.message); }
}
function stopRec() {
  if (!recording) return;
  recording = false;
  try { rec.stop(); } catch {}
}
talk.addEventListener('touchstart', (e) => { e.preventDefault(); startRec(); });
talk.addEventListener('touchend', (e) => { e.preventDefault(); stopRec(); });
talk.addEventListener('touchcancel', stopRec);
talk.addEventListener('mousedown', startRec);
talk.addEventListener('mouseup', stopRec);
talk.addEventListener('mouseleave', stopRec);
</script>`;
