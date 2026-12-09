(() => {
  'use strict';

  /* ---------- konfiguracja ---------- */
  const FRAMES = 721;                       // 30 s × 24 kl./s (pełny film)
  const isMobile = () => window.innerWidth / window.innerHeight < 0.8;
  const SET = {
    d: { dir: 'frames/d/', w: 1920, h: 1080, sx: 1920 / 1916, ox: 0 },
    m: { dir: 'frames/m/', w: 810, h: 1440, sx: 810 / 608, ox: 654 }
  };
  // wieża na pierwszej klatce, współrzędne źródła 1916×1080
  const TOWER = { x0: 770, x1: 1146, top: 147, bottom: 898, floors: 17 };

  // oś scrolla sekcji (0–1)
  const T = {
    introOut: [0.01, 0.035],
    floorsIn: [0.03, 0.05],
    sweep: [0.045, 0.14],    // podświetlanie pięter 1 → 17
    cardIn: [0.05, 0.075],
    overlayOut: [0.185, 0.21],
    play: [0.195, 0.93],     // przelot: cały film, klatka 0 → 720
    heroIn: [0.91, 0.965]
  };

  // dane mieszkań na każdym piętrze (demo)
  const FLOORS = Array.from({ length: 17 }, (_, i) => {
    const n = i + 1;
    if (n === 17) return { n, type: 'Penthouse', m2: 186, rooms: 5, extra: [2, 'tarasy'], price: 3950000, status: 'Dostępny' };
    const m2 = Math.round(58 + n * 6.4 + (n % 3) * 4);
    const rooms = m2 < 75 ? 3 : m2 < 105 ? 4 : 5;
    const price = Math.round((m2 * (14800 + n * 420)) / 1000) * 1000;
    return { n, type: n > 12 ? 'Apartament z widokiem' : n > 6 ? 'Apartament' : 'Apartament przy parku', m2, rooms,
      extra: n % 2 ? [1, 'balkon'] : [1, 'taras'], price, status: [4, 9, 13].includes(n) ? 'Rezerwacja' : 'Dostępny' };
  });
  const fmt = v => v.toLocaleString('pl-PL').replace(/ /g, ' ');

  /* ---------- pomocnicze ---------- */
  const $ = s => document.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const range = (p, [a, b]) => clamp((p - a) / (b - a));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  const canvas = $('#canvas');
  const ctx = canvas.getContext('2d');
  const flight = $('#flight');
  const intro = $('#intro'), floorsPanel = $('#floorsPanel'), floorNum = $('#floorNum'),
        floorTxt = $('#floorTxt'), floorCard = $('#floorCard'), hero = $('#hero'),
        shadeBottom = $('#shadeBottom'), progressBar = $('#progressBar'), nav = $('#nav');
  const chapters = [...document.querySelectorAll('#chapters li')];
  const captions = [...document.querySelectorAll('.caption')].map(el => ({
    el, from: +el.dataset.from, to: +el.dataset.to
  }));

  /* ---------- ładowanie klatek ---------- */
  let mode = isMobile() ? 'm' : 'd';
  const cache = { d: [], m: [] };
  function load(set, onProgress) {
    let done = 0;
    const list = cache[set];
    const order = [];
    // najpierw co 8. klatka (szybki podgląd całości), potem reszta
    for (let i = 0; i < FRAMES; i += 8) order.push(i);
    for (let i = 0; i < FRAMES; i++) if (i % 8) order.push(i);
    return new Promise(res => {
      order.forEach(i => {
        const img = new Image();
        img.decoding = 'async';
        const fin = ok => {
          img._ok = ok;
          done++;
          onProgress && onProgress(done / FRAMES);
          if (done === FRAMES) res();
        };
        img.src = SET[set].dir + String(i + 1).padStart(4, '0') + '.webp';
        // dekodowanie z góry: przy scrollu klatka jest już gotowa, bez zacięć
        img.decode().then(() => fin(true), () => fin(img.naturalWidth > 0));
        list[i] = img;
      });
    });
  }
  function frameImg(i) {
    const list = cache[mode];
    if (list[i] && list[i]._ok) return list[i];
    for (let d = 1; d < FRAMES; d++) {          // najbliższa załadowana
      const a = list[i - d], b = list[i + d];
      if (a && a._ok) return a;
      if (b && b._ok) return b;
    }
    return null;
  }

  /* ---------- rysowanie ---------- */
  let geo = null;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    const next = isMobile() ? 'm' : 'd';
    if (next !== mode) {
      mode = next;
      if (!cache[mode].length) load(mode);
    }
    const s = SET[mode];
    const scale = Math.max(canvas.width / s.w, canvas.height / s.h);
    geo = { dpr, scale, dx: (canvas.width - s.w * scale) / 2, dy: (canvas.height - s.h * scale) / 2 };
    lastKey = '';
  }
  // źródło 1916×1080 → piksele canvasa
  function toCanvas(x, y) {
    const s = SET[mode];
    return [geo.dx + (x - s.ox) * s.sx * geo.scale, geo.dy + y * s.sx * geo.scale];
  }

  function drawFloors(level, alpha) {
    if (alpha <= 0) return;
    const fh = (TOWER.bottom - TOWER.top) / TOWER.floors;
    const idx = Math.min(TOWER.floors - 1, Math.floor(level));     // 0 = parter mieszkalny (1. piętro)
    const yTop = TOWER.bottom - (idx + 1) * fh;
    const [x0, y0] = toCanvas(TOWER.x0, yTop);
    const [x1, y1] = toCanvas(TOWER.x1, yTop + fh);
    const w = x1 - x0, h = y1 - y0;
    ctx.save();
    ctx.globalAlpha = alpha;
    // przyciemnienie pozostałych pięter
    const [tx0, ty0] = toCanvas(TOWER.x0, TOWER.top);
    const [, ty1] = toCanvas(TOWER.x0, TOWER.bottom);
    ctx.fillStyle = 'rgba(12,10,8,.38)';
    ctx.fillRect(tx0, ty0, w, y0 - ty0);
    ctx.fillRect(tx0, y1, w, ty1 - y1);
    // podświetlone piętro
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(216,178,122,.10)');
    g.addColorStop(.5, 'rgba(216,178,122,.38)');
    g.addColorStop(1, 'rgba(216,178,122,.10)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = 'rgba(240,210,160,.95)';
    ctx.lineWidth = Math.max(1, 1.5 * geo.dpr);
    ctx.strokeRect(x0 + .5, y0 + .5, w - 1, h - 1);
    ctx.restore();
    return { x1: x1 / geo.dpr, yMid: (y0 + h / 2) / geo.dpr };
  }

  let lastKey = '', shownFloor = 0;
  // fpos to pozycja ułamkowa (np. 312.4): rysujemy 312 i nakładamy 313 z przezroczystością 0.4,
  // więc obraz płynie bez skoków niezależnie od prędkości scrolla
  function draw(fpos, level, floorAlpha) {
    const f0 = Math.floor(fpos), t = fpos - f0;
    const key = fpos.toFixed(3) + '|' + level.toFixed(2) + '|' + floorAlpha.toFixed(3) + '|' + canvas.width;
    if (key === lastKey) return null;
    const a = frameImg(f0);
    if (!a) return null;
    lastKey = key;
    const s = SET[mode], W = s.w * geo.scale, H = s.h * geo.scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 1;
    ctx.drawImage(a, geo.dx, geo.dy, W, H);
    if (t > .02 && f0 + 1 < FRAMES) {
      const b = cache[mode][f0 + 1];
      if (b && b._ok) {
        ctx.globalAlpha = t;
        ctx.drawImage(b, geo.dx, geo.dy, W, H);
        ctx.globalAlpha = 1;
      }
    }
    return drawFloors(level, floorAlpha);
  }

  /* ---------- scroll ---------- */
  let target = 0, current = 0;
  function readScroll() {
    const r = flight.getBoundingClientRect();
    target = clamp(-r.top / (r.height - innerHeight));
    nav.classList.toggle('on-light', flight.getBoundingClientRect().bottom < 60);
  }

  function set(el, o, y = 0) {
    el.style.opacity = o.toFixed(3);
    el.style.transform = el.dataset.t ? el.dataset.t.replace('Y', y.toFixed(1)) : `translateY(${y.toFixed(1)}px)`;
    el.style.visibility = o < .005 ? 'hidden' : 'visible';
  }

  function render() {
    const p = current;

    // klatka filmu
    const play = range(p, T.play);   // liniowo: stała prędkość filmu względem scrolla
    const fpos = play * (FRAMES - 1);
    const frame = Math.round(fpos);

    // piętra
    const sweep = ease(range(p, T.sweep));
    const level = sweep * (TOWER.floors - 1) + .0001;
    const floorAlpha = range(p, [T.floorsIn[0], T.floorsIn[1]]) * (1 - range(p, T.overlayOut));
    const hit = draw(fpos, level, floorAlpha);

    // intro
    const io = 1 - range(p, T.introOut);
    intro.style.opacity = io;
    intro.style.visibility = io < .005 ? 'hidden' : 'visible';
    intro.style.translate = `0 ${(-40 * (1 - io)).toFixed(1)}px`;

    // licznik pięter
    const fo = range(p, T.floorsIn) * (1 - range(p, T.overlayOut));
    floorsPanel.style.opacity = fo;
    floorsPanel.style.visibility = fo < .005 ? 'hidden' : 'visible';
    const n = Math.min(TOWER.floors, Math.floor(level) + 1);
    floorNum.textContent = String(n).padStart(2, '0');
    floorTxt.textContent = n >= TOWER.floors ? 'Penthouse z dwoma tarasami' :
      n > 11 ? 'Widok ponad koronami drzew' : n > 5 ? 'Panorama parku i jeziora' : 'Zieleń tuż za oknem';

    // karta apartamentu przy podświetlonym piętrze
    if (n !== shownFloor) {
      shownFloor = n;
      const f = FLOORS[n - 1];
      $('#fcLabel').textContent = `Piętro ${n} · ${f.type}`;
      $('#fcTitle').textContent = `Apartament ${n}.1`;
      $('#fcM2').textContent = f.m2;
      $('#fcRooms').textContent = f.rooms;
      $('#fcRoomsTxt').textContent = f.rooms < 5 ? 'pokoje' : 'pokoi';
      $('#fcExtraN').textContent = f.extra[0];
      $('#fcExtraTxt').textContent = f.extra[1];
      $('#fcPrice').textContent = fmt(f.price);
      const st = $('#fcStatus');
      st.textContent = f.status;
      st.classList.toggle('is-res', f.status !== 'Dostępny');
      floorCard.classList.remove('is-swap'); void floorCard.offsetWidth; floorCard.classList.add('is-swap');
    }
    const co = easeOut(range(p, T.cardIn)) * (1 - range(p, T.overlayOut));
    floorCard.style.opacity = co;
    floorCard.style.visibility = co < .005 ? 'hidden' : 'visible';
    if (hit && !isMobile()) {
      floorCard.style.left = (hit.x1 + 54 + 20 * (1 - co)) + 'px';
      const ct = clamp(hit.yMid - floorCard.offsetHeight / 2, 96, innerHeight - floorCard.offsetHeight - 40);
      floorCard.style.top = ct + 'px';
      floorCard.querySelector('.floorcard__dot').style.top = (hit.yMid - ct) + 'px';
    }

    // napisy w trakcie przelotu
    const playing = p >= T.play[0] && p <= T.play[1] + .02;
    captions.forEach(c => {
      let o = 0;
      if (playing) {
        const fade = 20;
        o = clamp((frame - c.from) / fade) * clamp((c.to - frame) / fade);
      }
      c.el.style.setProperty('--o', easeOut(o).toFixed(3));
      c.el.style.visibility = o < .005 ? 'hidden' : 'visible';
      c.o = o;
    });

    // hero
    const ho = easeOut(range(p, T.heroIn));
    hero.style.opacity = Math.min(1, ho * 1.6);
    hero.style.setProperty('--o', ho.toFixed(3));
    hero.classList.toggle('is-active', ho > .5);
    shadeBottom.style.opacity = Math.max(ho, Math.max(...captions.map(c => c.o || 0)) * .7, fo * .6, io * .5);

    progressBar.style.height = (p * 100).toFixed(2) + '%';
    let act = 0;
    chapters.forEach((li, i) => { if (p >= +li.dataset.at) act = i; });
    chapters.forEach((li, i) => li.classList.toggle('is-active', i === act));
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(64, now - last); last = now;
    const k = 1 - Math.pow(1 - .085, dt / 16.67);   // miękkie dociąganie scrolla, takie samo przy 60 i 120 Hz
    const d = target - current;
    current += Math.abs(d) < .00002 ? d : d * k;
    render();
    requestAnimationFrame(loop);
  }

  /* ---------- start ---------- */
  resize();
  readScroll();
  current = target;
  addEventListener('resize', () => { resize(); readScroll(); });
  addEventListener('scroll', readScroll, { passive: true });

  const bar = $('#loaderBar'), pct = $('#loaderPct'), loader = $('#loader');
  let shown = false;
  load(mode, f => {
    bar.style.width = (f * 100) + '%';
    pct.textContent = Math.round(f * 100) + '%';
    if (!shown && f > .12 && cache[mode][0] && cache[mode][0]._ok) { shown = true; reveal(); }
  }).then(reveal);
  function reveal() {
    if (document.body.classList.contains('is-in')) return;
    loader.classList.add('is-done');
    setTimeout(() => document.body.classList.add('is-in'), 250);
  }

  requestAnimationFrame(loop);
  // podgląd bez animacji (testy)
  window.__snap = () => { readScroll(); current = target; lastKey = ''; render(); };
})();
