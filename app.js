// XDown — baixa vídeos de posts do X/Twitter direto no navegador.
// Usa as APIs públicas do FxTwitter (principal) e VxTwitter (reserva),
// que retornam os links MP4 do vídeo com CORS liberado.

const $ = (sel) => document.querySelector(sel);
const form = $('#form');
const input = $('#url');
const statusEl = $('#status');
const result = $('#result');
const goBtn = $('#go');

// ---------- Utilidades ----------

function setStatus(msg, type = '') {
  statusEl.textContent = msg;
  statusEl.className = `status ${type}`;
}

/** Extrai o ID numérico do post a partir de qualquer link do X/Twitter. */
function extractTweetId(text) {
  if (!text) return null;
  const m = text.match(
    /(?:twitter\.com|x\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com|fixvx\.com)\/(?:[^/\s]+\/)?(?:status|statuses)\/(\d{5,25})/i
  );
  if (m) return m[1];
  const onlyId = text.trim().match(/^\d{5,25}$/);
  return onlyId ? onlyId[0] : null;
}

function qualityLabel(url, width, height, bitrate) {
  const m = url.match(/\/(\d{2,5})x(\d{2,5})\//);
  const h = m ? Math.min(+m[1], +m[2]) : (width && height ? Math.min(width, height) : 0);
  if (h) return `${h}p`;
  if (bitrate) return `${Math.round(bitrate / 1000)} kbps`;
  return 'MP4';
}

function formatBytes(n) {
  if (!n) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i ? 1 : 0)} ${u[i]}`;
}

// ---------- APIs ----------

/** Normaliza para: { author, handle, avatar, text, id, videos: [{thumb, variants:[{url,label,bitrate}]}] } */
async function fetchFx(id) {
  const r = await fetch(`https://api.fxtwitter.com/status/${id}`);
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.code !== 200 || !data.tweet) throw new Error(data.message || `HTTP ${r.status}`);
  const t = data.tweet;

  const collect = (tw) => (tw?.media?.all || tw?.media?.videos || [])
    .filter((m) => m.type === 'video' || m.type === 'gif')
    .map((m) => {
      let variants = (m.formats || [])
        .filter((f) => f.container === 'mp4')
        .map((f) => ({ url: f.url, bitrate: f.bitrate || 0 }));
      if (!variants.length) {
        variants = (m.variants || [])
          .filter((v) => v.content_type === 'video/mp4')
          .map((v) => ({ url: v.url, bitrate: v.bitrate || 0 }));
      }
      if (!variants.length && m.url) variants = [{ url: m.url, bitrate: 0 }];
      variants = variants
        .map((v) => ({ ...v, label: qualityLabel(v.url, m.width, m.height, v.bitrate) }))
        .sort((a, b) => b.bitrate - a.bitrate);
      return { thumb: m.thumbnail_url, type: m.type, variants };
    })
    .filter((v) => v.variants.length);

  let videos = collect(t);
  if (!videos.length && t.quote) videos = collect(t.quote); // vídeo em post citado

  return {
    id,
    author: t.author?.name,
    handle: t.author?.screen_name,
    avatar: t.author?.avatar_url,
    text: t.text,
    videos,
  };
}

async function fetchVx(id) {
  const r = await fetch(`https://api.vxtwitter.com/Twitter/status/${id}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const t = await r.json();
  const videos = (t.media_extended || [])
    .filter((m) => m.type === 'video' || m.type === 'gif')
    .map((m) => ({
      thumb: m.thumbnail_url,
      type: m.type,
      variants: [{ url: m.url, bitrate: 0, label: qualityLabel(m.url, m.size?.width, m.size?.height) }],
    }));
  return {
    id,
    author: t.user_name,
    handle: t.user_screen_name,
    avatar: t.user_profile_image_url,
    text: t.text,
    videos,
  };
}

async function getTweet(id) {
  try {
    const fx = await fetchFx(id);
    if (fx.videos.length) return fx;
    // Sem vídeo no FxTwitter: tenta o VxTwitter antes de desistir.
    const vx = await fetchVx(id).catch(() => null);
    return vx?.videos.length ? vx : fx;
  } catch (e) {
    console.warn('FxTwitter falhou, tentando VxTwitter', e);
    return fetchVx(id);
  }
}

// ---------- Download ----------

async function downloadBlob(url, onProgress) {
  // Sem Referer: o CDN do Twitter bloqueia (403) pedidos vindos de outros sites.
  const r = await fetch(url, { referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const total = +r.headers.get('content-length') || 0;
  if (!r.body || !total) return r.blob();

  const reader = r.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress(loaded, total);
  }
  return new Blob(chunks, { type: 'video/mp4' });
}

function saveBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

// ---------- Renderização ----------

function render(tweet) {
  result.replaceChildren();

  const head = document.createElement('article');
  head.className = 'card';
  head.innerHTML = `
    <div class="tweet-head">
      <img alt="" hidden>
      <div><b></b><span></span></div>
    </div>
    <p class="tweet-text"></p>`;
  if (tweet.avatar) Object.assign(head.querySelector('img'), { src: tweet.avatar, hidden: false });
  head.querySelector('b').textContent = tweet.author || '';
  head.querySelector('span').textContent = tweet.handle ? `@${tweet.handle}` : '';
  head.querySelector('.tweet-text').textContent = tweet.text || '';
  result.append(head);

  const canShareFiles = !!navigator.canShare &&
    navigator.canShare({ files: [new File([''], 'x.mp4', { type: 'video/mp4' })] });

  tweet.videos.forEach((v, idx) => {
    const node = $('#tpl-media').content.firstElementChild.cloneNode(true);
    const video = node.querySelector('video');
    const qBox = node.querySelector('.qualities');
    const prog = node.querySelector('.progress');
    const bar = prog.querySelector('.bar');
    const pct = prog.querySelector('.pct');

    video.poster = v.thumb || '';
    video.src = v.variants[Math.min(1, v.variants.length - 1)].url; // prévia leve
    if (v.type === 'gif') { video.loop = true; video.muted = true; }

    let lastBlob = null;
    let lastName = '';

    const buttons = v.variants.map((variant, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = i === 0 ? 'primary' : 'ghost';
      b.textContent = `⬇ ${variant.label}`;
      b.addEventListener('click', async () => {
        const name = `x_${tweet.handle || 'video'}_${tweet.id}${tweet.videos.length > 1 ? `_${idx + 1}` : ''}_${variant.label}.mp4`
          .replace(/[^\w.-]+/g, '_');
        buttons.forEach((x) => (x.disabled = true));
        prog.hidden = false;
        bar.style.width = '0';
        pct.textContent = 'Baixando…';
        try {
          const blob = await downloadBlob(variant.url, (l, t) => {
            const p = Math.round((l / t) * 100);
            bar.style.width = `${p}%`;
            pct.textContent = `${p}% · ${formatBytes(l)} / ${formatBytes(t)}`;
          });
          bar.style.width = '100%';
          pct.textContent = `Pronto · ${formatBytes(blob.size)}`;
          lastBlob = blob;
          lastName = name;
          saveBlob(blob, name);
          if (shareBtn) shareBtn.hidden = false;
          setStatus('Download concluído ✔', 'ok');
        } catch (e) {
          console.error(e);
          // Reserva: abre o MP4 numa nova aba (no celular: ⋮ → Baixar).
          pct.textContent = 'Abrindo o vídeo em nova aba…';
          window.open(variant.url, '_blank', 'noopener,noreferrer');
          setStatus('Não deu pra baixar direto. Na nova aba, use "Baixar"/"Salvar vídeo".', 'error');
        } finally {
          buttons.forEach((x) => (x.disabled = false));
        }
      });
      qBox.append(b);
      return b;
    });

    // No celular, "Compartilhar/Salvar" permite mandar pra Galeria, WhatsApp etc.
    let shareBtn = null;
    if (canShareFiles) {
      shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'ghost share';
      shareBtn.textContent = '📤 Compartilhar / Salvar na galeria';
      shareBtn.hidden = true;
      shareBtn.addEventListener('click', async () => {
        if (!lastBlob) return;
        try {
          await navigator.share({ files: [new File([lastBlob], lastName, { type: 'video/mp4' })] });
        } catch (e) {
          if (e.name !== 'AbortError') setStatus('Não foi possível compartilhar.', 'error');
        }
      });
      qBox.append(shareBtn);
    }

    result.append(node);
  });

  result.hidden = false;
}

// ---------- Fluxo principal ----------

async function handle(raw) {
  const id = extractTweetId(raw);
  if (!id) {
    setStatus('Link inválido. Cole um link do tipo x.com/usuario/status/123…', 'error');
    return;
  }
  goBtn.disabled = true;
  result.hidden = true;
  setStatus('Buscando vídeo…');
  try {
    const tweet = await getTweet(id);
    if (!tweet.videos.length) {
      setStatus('Esse post não tem vídeo ou GIF.', 'error');
      return;
    }
    render(tweet);
    setStatus(tweet.videos.length > 1 ? `${tweet.videos.length} vídeos encontrados.` : 'Escolha a qualidade:', 'ok');
  } catch (e) {
    console.error(e);
    setStatus('Não encontrei o post. Ele pode ser privado, removido ou com restrição de idade.', 'error');
  } finally {
    goBtn.disabled = false;
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  handle(input.value);
});

$('#paste').addEventListener('click', async () => {
  try {
    input.value = (await navigator.clipboard.readText()).trim();
    if (extractTweetId(input.value)) handle(input.value);
  } catch {
    input.focus();
    setStatus('Permita o acesso à área de transferência ou cole manualmente.', 'error');
  }
});

// Recebe links via "Compartilhar" (Web Share Target) ou ?url=...
{
  const p = new URLSearchParams(location.search);
  const shared = [p.get('url'), p.get('text'), p.get('title')].filter(Boolean).join(' ');
  if (shared) {
    const link = shared.match(/https?:\/\/\S+/)?.[0] || shared;
    input.value = link;
    history.replaceState(null, '', location.pathname);
    handle(link);
  }
}

// ---------- PWA ----------

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(console.warn);
}

let deferredPrompt = null;
const installBtn = $('#install');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.hidden = false;
});
installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.hidden = true;
});
