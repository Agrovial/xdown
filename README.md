# XDown — Baixar vídeos do X/Twitter

Um mini app web (PWA) feito só com HTML/CSS/JS, sem backend. Roda no **GitHub Pages** e
dá para **instalar no Android** como se fosse um app, inclusive aparecendo no menu **Compartilhar** do app do X.

## Como funciona

1. Você cola (ou compartilha) o link de um post, por exemplo `https://x.com/user/status/123…`
2. O app consulta a API pública do [FxTwitter](https://github.com/FixTweet/FxTwitter) (com o [VxTwitter](https://github.com/dylanpdx/BetterTwitFix) como reserva) para pegar os links MP4
3. Você escolhe a qualidade e o vídeo é baixado direto do CDN do Twitter (`video.twimg.com`), com barra de progresso
4. No celular também aparece **Compartilhar / Salvar na galeria**

## Publicar no GitHub Pages

```bash
git init
git add .
git commit -m "XDown"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/xdown.git
git push -u origin main
```

No GitHub, vá em **Settings → Pages → Build and deployment → Source: Deploy from a branch**, escolha `main` / `/ (root)` e salve.
Em 1–2 minutos o app fica em `https://SEU_USUARIO.github.io/xdown/`.

## Instalar no Android

1. Abra a URL do GitHub Pages no **Chrome**
2. Toque em **📲 Instalar como app** (ou ⋮ → *Instalar app* / *Adicionar à tela inicial*)
3. Pronto: no app do X, toque em **Compartilhar → XDown** num post com vídeo e ele já abre buscando

## Testar localmente

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

## Arquivos

| Arquivo | Função |
|---|---|
| `index.html` | Interface |
| `style.css` | Visual |
| `app.js` | Lógica (extrai o ID, consulta as APIs, faz o download) |
| `manifest.webmanifest` | Torna o app instalável + recebe links pelo menu "Compartilhar" |
| `sw.js` | Service worker (cache do app) |
| `tools/make_icons.py` | Gera os ícones em `icons/` |

## Limitações

- Depende de serviços de terceiros (FxTwitter/VxTwitter). Se os dois caírem, a busca falha.
- Posts privados, apagados ou com restrição de idade podem não funcionar.
- Baixe só conteúdo que você tem direito de usar.
