(() => {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const span = (v, a, b) => clamp((v - a) / (b - a));          // progresso de v entre a e b
  const outCubic = t => 1 - Math.pow(1 - t, 3);
  const inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1 · Filme ------------------------------------------------------------ */
  const film = $('.film'), video = $('.film__video'), bleed = $('.film__bleed');
  const soundBtn = $('[data-sound]'), soundLabel = $('[data-sound-label]'), playBtn = $('[data-play]');
  let wantsPlay = true, withSound = false, filmVisible = true;

  const paint = () => {
    const ended = video.ended;
    film.classList.toggle('has-sound', withSound && !ended);
    film.classList.toggle('is-paused', !wantsPlay);
    film.classList.toggle('is-ended', ended);
    soundLabel.textContent = ended ? 'Rever com som' : withSound ? 'Silenciar' : 'Assista com som';
    playBtn.setAttribute('aria-label', wantsPlay ? 'Pausar filme' : 'Reproduzir filme');
  };
  const play = () => {
    wantsPlay = true;
    const p = video.play();
    // Navegador recusou a reprodução (ex.: economia de bateria): libera o controle
    if (p) p.catch(e => {
      if (e.name !== 'NotAllowedError') return;
      wantsPlay = false; paint();
    });
    paint();
  };

  soundBtn.addEventListener('click', () => {
    if (withSound && !video.ended) {
      withSound = false; video.muted = true; paint(); return;
    }
    // Com som, o filme é visto desde o início
    withSound = true; video.muted = false; video.currentTime = 0;
    film.classList.remove('is-ended');
    play();
  });
  playBtn.addEventListener('click', () => {
    if (wantsPlay) { wantsPlay = false; video.pause(); paint(); } else play();
  });
  video.addEventListener('ended', () => { drawBleed(); paint(); });
  video.addEventListener('playing', () => { wantsPlay = true; paint(); });

  if (reduced) { video.autoplay = false; video.pause(); wantsPlay = false; paint(); }
  else play();

  /* O filme é 2.33:1. As bordas de cada quadro se prolongam até os limites
     da tela, para que ele ocupe 100% sem cortar os letreiros. */
  const BW = 640;
  const layer = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const bctx = bleed.getContext('2d');
  const strip = layer(3, 2), sctx = strip.getContext('2d', { willReadFrequently: true });
  const mirror = layer(BW, 2), mctx = mirror.getContext('2d');
  let bar = 0, readable = true, tall = false, fade;
  bleed.width = BW;
  const sizeBleed = () => {
    bleed.height = Math.max(1, Math.round(BW * film.clientHeight / film.clientWidth));
    bar = 0;
  };
  // reflexo contínuo na emenda, dissolvendo na cor média da borda
  const edge = (top, vw, vh) => {
    const H = mirror.height, src = H / BW * vw;
    mctx.globalCompositeOperation = 'source-over';
    mctx.clearRect(0, 0, BW, H);
    mctx.save(); mctx.translate(0, H); mctx.scale(1, -1);
    mctx.drawImage(video, 0, top ? 2 : vh - src - 2, vw, src, 0, 0, BW, H);
    mctx.restore();
    const g = mctx.createLinearGradient(0, top ? H : 0, 0, top ? 0 : H);
    g.addColorStop(0, '#000'); g.addColorStop(.35, 'rgba(0,0,0,.94)'); g.addColorStop(1, H >= bar - 1 ? 'rgba(0,0,0,.6)' : 'transparent');
    mctx.globalCompositeOperation = 'destination-in';
    mctx.fillStyle = g; mctx.fillRect(0, 0, BW, H);
    const y = top ? 0 : bleed.height - bar;
    bctx.drawImage(strip, 0, top ? 0 : 1, 3, 1, 0, y, BW, bar);
    bctx.drawImage(mirror, 0, top ? bar - H : y);
  };
  const drawBleed = () => {
    const w = video.videoWidth, h = video.videoHeight;
    if (!w || video.readyState < 2) return;
    sctx.drawImage(video, 0, 2, w, 24, 0, 0, 3, 1);
    sctx.drawImage(video, 0, h - 26, w, 24, 0, 1, 3, 1);
    if (!bar) {
      bar = Math.ceil((bleed.height - BW * h / w) / 2) + 1;
      // na vertical, a luz da borda se dissolve no preto do filme
      const fh = BW * h / w, B = bleed.height; tall = bar > fh * .6;
      film.classList.toggle('is-tall', tall);
      if (tall) {
        fade = bctx.createLinearGradient(0, 0, 0, B);
        const reach = Math.min(bar, fh * .95), G = a => `rgba(0,0,0,${a})`;
        [[bar - reach, 1], [bar - reach * .66, .88], [bar - reach * .33, .5], [bar, 0],
         [B - bar, 0], [B - bar + reach * .33, .5], [B - bar + reach * .66, .88], [B - bar + reach, 1]]
          .forEach(([y, a]) => fade.addColorStop(clamp(y / B), G(a)));
      }
      const px = (film.clientHeight - film.clientWidth * h / w) / 2;
      const soft = film.clientWidth * h / w * .09;
      const mask = px > 0 ? `linear-gradient(transparent ${px + 1.5}px, #000 ${px + soft}px, #000 calc(100% - ${px + soft}px), transparent calc(100% - ${px + 1.5}px))` : '';
      video.style.webkitMaskImage = mask; video.style.maskImage = mask;
      mirror.height = Math.max(1, Math.round(Math.min(bar, BW * h / w * .2)));
    }
    if (bar > 1) {
      bctx.drawImage(video, 0, bar - 1, BW, BW * h / w);   // base para o desfoque não abrir emenda
      edge(true, w, h); edge(false, w, h);
      if (tall) { bctx.fillStyle = fade; bctx.fillRect(0, 0, BW, bleed.height); }
    }
    // controles pretos sobre quadros claros, brancos sobre escuros
    // (aberto direto do disco, o navegador não deixa ler os pixels: vale o CSS)
    if (readable) try {
      const d = sctx.getImageData(0, 1, 3, 1).data;
      film.classList.add('is-read');
      film.classList.toggle('is-light', !tall && (d[0] + d[4] + d[8]) / 3 > 135);
    } catch (e) { readable = false; }
  };
  video.addEventListener('seeked', drawBleed);
  video.addEventListener('loadeddata', drawBleed);

  /* 2 · Frase: − entra da esquerda, | desce de cima, o + toma a tela ------- */
  const phrase = $('[data-phrase]'), stage = $('.phrase__stage'), plus = $('[data-plus]');
  const texts = phrase.querySelectorAll('.phrase__text');
  const rect = (x0, y0, x1, y1) => `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
  const drawPlus = p => {
    const W = stage.clientWidth, H = stage.clientHeight, cx = W / 2, cy = H / 2;
    const arm = Math.min(W * .16, H * .2, 170) / 2 * (W < H ? 1.2 : 1);
    const a = outCubic(span(p, .08, .34)), b = outCubic(span(p, .26, .52));
    const grow = Math.pow(span(p, .62, 1), 2.6), reach = inOut(span(p, .6, .82));
    const hx = lerp(-arm - 2, cx, a), vy = lerp(-arm - 2, cy, b);
    const ax = lerp(arm, cx + 2, reach), ay = lerp(arm, cy + 2, reach);
    const tx = lerp(1.25, cx + 2, grow), ty = lerp(1.25, cy + 2, grow);
    plus.style.clipPath = `path("${rect(hx - ax, cy - ty, hx + ax, cy + ty)}${rect(cx - tx, vy - ay, cx + tx, vy + ay)}")`;
    const open = inOut(span(p, .04, .4)).toFixed(4);
    texts.forEach(t => t.style.setProperty('--open', open));
  };

  /* 3 · Propósito: um único sinal que muda a cada frase -------------------- */
  const purpose = $('[data-purpose]');
  const steps = [...document.querySelectorAll('[data-step]')];
  const lines = [...document.querySelectorAll('[data-line]')];
  const sign = $('[data-sign]');
  const A = $('[data-a]'), B = $('[data-b]'), D1 = $('[data-d1]'), D2 = $('[data-d2]');
  const mobileMQ = matchMedia('(max-width: 800px), (max-aspect-ratio: 1/1)');
  //              ÷ · o mesmo sinal, visto de outro ângulo · − · × · +
  const KEYS = [
    { a: 0,   b: 0,   len: 0, dot: 1 },
    { a: 90,  b: 90,  len: 0, dot: 1 },
    { a: 180, b: 180, len: 0, dot: 0 },
    { a: 225, b: 135, len: 1, dot: 0 },
    { a: 270, b: 180, len: 1, dot: 0 },
  ];
  const drawSign = f => {
    const i = Math.min(Math.floor(f), KEYS.length - 2), t = inOut(span(f - i, .12, .88));
    const k = KEYS[i], n = KEYS[i + 1], s = sign.clientWidth;
    const ra = lerp(k.a, n.a, t), rb = lerp(k.b, n.b, t), dot = lerp(k.dot, n.dot, t), len = lerp(k.len, n.len, t);
    A.style.transform = `rotate(${ra}deg)`;
    B.style.transform = `rotate(${rb}deg) scaleX(${len})`;
    const d = s * .3 * dot;
    D1.style.transform = `rotate(${ra}deg) translateY(${-d}px) scale(${dot})`;
    D2.style.transform = `rotate(${ra}deg) translateY(${d}px) scale(${dot})`;
  };

  /* 4 · Assinatura -------------------------------------------------------- */
  const sig = $('[data-sig]');
  const brand = $('[data-brand]');
  const role = $('[data-role]');
  new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) sig.classList.add('is-in');
    if (brand) brand.classList.toggle('is-hidden', e.isIntersecting);
    if (role) role.classList.toggle('is-hidden', e.isIntersecting);
  }), { threshold: .35 }).observe(sig);

  if (brand) brand.addEventListener('click', e => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  });

  if (role) role.addEventListener('click', e => {
    e.preventDefault();
    const vh = innerHeight;
    const pr = phrase.getBoundingClientRect();
    if (pr.top > 10) {
      scrollTo({ top: scrollY + pr.top, behavior: reduced ? 'auto' : 'smooth' });
      return;
    }
    const qr = purpose.getBoundingClientRect();
    if (qr.top > vh * .2) {
      scrollTo({ top: scrollY + Math.min(qr.top, vh * .9), behavior: reduced ? 'auto' : 'smooth' });
      return;
    }
    const stacked = mobileMQ.matches;
    const pinTop = stacked ? vh * .38 : vh * .25;
    const nextStep = steps.find(s => s.getBoundingClientRect().top > pinTop + 20);
    const targetTop = nextStep
      ? scrollY + nextStep.getBoundingClientRect().top - pinTop
      : scrollY + sig.getBoundingClientRect().top;
    scrollTo({ top: targetTop, behavior: reduced ? 'auto' : 'smooth' });
  });

  /* Laço único ------------------------------------------------------------ */
  let pCur = -1, fCur = -1, last = 0;
  const frame = now => {
    const k = last ? 1 - Math.exp(-(now - last) / 90) : 1; last = now;   // suavização independente de fps
    const vh = innerHeight;

    // filme
    const pr = phrase.getBoundingClientRect();
    const seen = clamp(pr.top / vh);
    const visible = seen > 0;
    if (visible !== filmVisible) {
      filmVisible = visible;
      if (!visible) video.pause();
      else if (wantsPlay && !video.ended) play();
    }
    if (visible) {
      if (withSound) video.volume = seen;
      if (!video.paused) drawBleed();
    }

    // frase
    if (!reduced && pr.top < vh && pr.bottom > -vh) {
      const target = clamp(-pr.top / (pr.height - stage.clientHeight));
      pCur = pCur < 0 ? target : Math.abs(target - pCur) < .0004 ? target : lerp(pCur, target, k);
      // ao sair do palco, o preto precisa estar completo
      if (target === 1 && pCur > .97) pCur = 1;
      drawPlus(pCur);
    }

    // propósito
    const qr = purpose.getBoundingClientRect();
    if (qr.top < vh && qr.bottom > 0) {
      const stacked = mobileMQ.matches;
      const pinTop = stacked ? vh * .38 : vh * .25;
      const pinBottom = stacked ? vh * .78 : vh * .75;
      let f = 0;
      for (let i = 0; i < steps.length - 1; i++) {
        f += span(steps[i + 1].getBoundingClientRect().top, pinBottom, pinTop);
      }
      fCur = fCur < 0 || reduced ? f : lerp(fCur, f, k);
      drawSign(fCur);
      // surge em fade, pausa no centro e desaparece antes de alcançar o topo (ou o sinal no mobile)
      const signBottom = stacked ? sign.getBoundingClientRect().bottom : 0;
      const minGap = Math.max(44, vh * .07);
      lines.forEach(l => {
        if (reduced) { l.style.opacity = 1; return; }
        const r = l.getBoundingClientRect();
        const y = (r.top + r.height / 2) / vh;
        const enter = stacked ? span(y, .86, .62) : span(y, .8, .54);
        const exit = stacked
          ? span(r.top, signBottom + minGap, Math.max(signBottom + minGap + 40, vh * .58 - r.height / 2 - 4))
          : span(y, .28, .47);
        l.style.opacity = Math.min(enter, exit).toFixed(3);
      });
      const signIn = span(qr.top / vh, .5, .05);
      const signOut = stacked ? span(qr.bottom / vh, .55, .88) : span(qr.bottom / vh, .6, .95);
      sign.style.opacity = reduced ? 1 : Math.min(signIn, signOut).toFixed(3);
    }
    requestAnimationFrame(frame);
  };

  addEventListener('resize', () => { sizeBleed(); drawBleed(); if (reduced) drawPlus(.56); });
  sizeBleed();
  if (reduced) drawPlus(.56);
  requestAnimationFrame(frame);
})();
