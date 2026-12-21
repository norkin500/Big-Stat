/* =====================================================
   PDF ПРОФИЛЯ ИГРОКА: одна страница A4 в виде приложения
   (тёмный фон, «герой» с фото и логотипом, плитки, карты бросков).
   Что выбрано в приложении (весь сезон или одна лига), то и в PDF.
   Только средние за игру. Плитки берутся из тех же блоков, что и на
   экране профиля (Profile.buildTiles, PlayerAdv), поэтому цифры и
   подписи всегда совпадают с приложением. Блоки «Расширенная
   статистика» и «Команда с ним и без него» при нехватке данных
   в PDF не попадают.
   Оформление: цвета и шрифт из theme.css (--color-*, --tile-bg,
   --pf-*), размеры страницы и упаковка в PDF из pdf.js.
   ===================================================== */

const ProfilePdf = {
  COLS: 5,       // плиток в ряд
  GAP: 6,        // промежуток между плитками
  TH: 46,        // высота плитки
  HERO_H: 112,   // высота «героя»

  // ---------- Файл и окно «Поделиться» ----------
  clean(s) { return String(s || '').trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, ''); },

  async open(teamId, p) {
    const img = await this.loadImages(teamId, p);
    const bytes = this.build(teamId, p, img);
    if (!bytes) return;
    const team = Team.list.find(t => t.id === teamId);
    const base = [team ? team.name : '', p.first, p.last, LeagueFilter.name(teamId) || I18N.t('season')]
      .map(s => this.clean(s)).filter(Boolean).join('_');
    const list = mk('div', 'lang-list');
    const row = mk('div', 'exp-row');
    row.appendChild(mk('div', 'exp-row__name', I18N.t('exportPdf')));
    [['exportSend', 'share'], ['exportSave', 'save']].forEach(([key, mode]) => {
      const b = mk('button', 'btn', I18N.t(key));
      b.addEventListener('click', () => { Modal.close(); Exporter.deliver(base + '.pdf', 'application/pdf', bytes, mode); });
      row.appendChild(b);
    });
    list.appendChild(row);
    Modal.open([mk('div', 'modal__title', I18N.t('exportTitle')), list], 'modal--sheet');
  },

  loadImage(url) {
    return new Promise(res => {
      if (!url) { res(null); return; }
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = url;
    });
  },

  async loadImages(teamId, p) {
    const key = 'player:' + teamId + ':' + p.id;
    const photo = await this.loadImage(Images.url(key));
    return {
      mark: await this.loadImage(Images.url('team:' + teamId)),
      photo: photo && !Images.isCutout(key) ? photo : null,
      cut: photo && Images.isCutout(key) ? photo : null
    };
  },

  // Цвет плитки из экрана («var(--color-hit)») -> обычный цвет для холста
  color(c) {
    const m = /^var\((--[\w-]+)\)$/.exec(c || '');
    if (!m) return c || '';
    const pdf = { '--color-hit': '--pdf-us', '--color-miss': '--pdf-opp' }[m[1]];   // на светлой странице цвета темнее
    return Pdf.v(pdf || m[1], '');
  },

  // ---------- Данные: плитки из тех же блоков, что на экране ----------
  scrape(node) {
    return Array.from(node.querySelectorAll('.tile')).map(t => {
      const v = t.querySelector('.tile__value');
      const l = t.querySelector('.tile__label');
      const o = { value: v.textContent, label: l ? l.textContent : '', color: this.color(v.style.color), alt: '' };
      if (t.classList.contains('tile--tap')) { t.click(); o.alt = v.textContent; t.click(); }   // проценты бросков
      return o;
    });
  },

  sections(teamId, p, r) {
    const out = [];
    const saved = Profile.mode;
    Profile.mode = 'avg';                                   // в PDF только средние
    try { out.push({ title: I18N.t('seasonAvg'), tiles: this.scrape(Profile.buildTiles(r)) }); }
    finally { Profile.mode = saved; }
    [PlayerAdv.buildAdvanced(teamId, p), PlayerAdv.buildOnOff(teamId, p)].forEach(sec => {
      if (!sec) return;
      const tiles = this.scrape(sec);
      if (!tiles.length || tiles.slice(0, 3).every(t => t.value === '-')) return;   // мало данных
      out.push({ title: sec.querySelector('.mt__title').textContent, tiles: tiles });
    });
    return out;
  },

  // ---------- Рисование ----------
  rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  // Картинка в рамку: contain (вся, по центру или снизу) или cover (заполнить)
  fit(ctx, im, bx, by, bw, bh, mode, bottom) {
    const k = mode === 'cover' ? Math.max(bw / im.naturalWidth, bh / im.naturalHeight)
                               : Math.min(bw / im.naturalWidth, bh / im.naturalHeight);
    const w = im.naturalWidth * k, h = im.naturalHeight * k;
    const x = bx + (bw - w) / 2;
    const y = mode === 'cover' ? by + (bh - h) * 0.18 : (bottom ? by + bh - h : by + (bh - h) / 2);
    ctx.drawImage(im, x, y, w, h);
  },

  // Светлая страница (для печати): цвета из --pdf-* (те же, что у PDF матча),
  // как в приложении остаются расположение, плитки, шрифт и карты
  theme() {
    const T = Pdf.theme();
    T.font = Pdf.v('--font-main', T.font);
    T.surface = Pdf.v('--pdf-surface', '#f2f2f7');       // фон «героя» и плиток
    T.tile = T.surface;
    return T;
  },

  hero(ctx, T, team, p, r, img, y) {
    const x = Pdf.M, w = Pdf.W - 2 * Pdf.M, h = this.HERO_H;
    ctx.save();
    this.rr(ctx, x, y, w, h, 12);
    ctx.fillStyle = T.surface;
    ctx.fill();
    ctx.clip();
    if (img.mark) {
      const s = h * 1.3;
      ctx.globalAlpha = Pdf.n('--pf-mark-opacity', 0.08) * 1.5;      // на бумаге и экране логотип чуть заметнее
      this.fit(ctx, img.mark, x + w * 0.02, y + h / 2 - s / 2, s, s, 'contain');
      ctx.globalAlpha = 1;
    }
    if (img.cut) {
      this.fit(ctx, img.cut, x + w * 0.03, y + h * 0.04, w * 0.36, h * 0.96, 'contain', true);
    } else if (img.photo) {
      ctx.save();
      this.rr(ctx, x + 10, y + 10, w * 0.3, h - 20, 10);
      ctx.clip();
      this.fit(ctx, img.photo, x + 10, y + 10, w * 0.3, h - 20, 'cover');
      ctx.restore();
    }

    const tx = (img.cut || img.photo) ? x + w * 0.42 : x + 22;
    const tw = x + w - 14 - tx;
    const names = [p.first, p.last].map(s => (s || '').trim().toUpperCase()).filter(Boolean);
    let size = 26;
    ctx.font = '800 ' + size + 'px ' + T.font;
    names.forEach(n => { while (size > 14 && ctx.measureText(n).width > tw) { size -= 1; ctx.font = '800 ' + size + 'px ' + T.font; } });
    const meta = (team.name.trim() || I18N.t('ourTeam')) + '  ·  #' + p.num;
    const sub = [LeagueFilter.name(team.id) || I18N.t('season'), I18N.t('mhAvgSub', { n: r.gp })].join('  ·  ');
    const total = 12 + names.length * (size * 1.08) + 16;
    let ty = y + (h - total) / 2 + 10;
    Pdf.txt(ctx, T, meta, tx, ty, { size: 9, color: T.dim, maxW: tw });
    ty += 4;
    names.forEach(n => {
      ty += size * 1.08;
      ctx.font = '800 ' + size + 'px ' + T.font;
      ctx.fillStyle = T.text;
      ctx.textAlign = 'left';
      ctx.fillText(n, tx, ty);
    });
    ty += 15;
    Pdf.txt(ctx, T, sub, tx, ty, { size: 8, color: T.dim, maxW: tw });
    ctx.restore();
    return y + h + 12;
  },

  // Заголовок блока с тонкой линией сверху (как .mt в приложении)
  head(ctx, T, y, title) {
    ctx.strokeStyle = T.line;
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(Pdf.M, y); ctx.lineTo(Pdf.W - Pdf.M, y); ctx.stroke();
    Pdf.txt(ctx, T, title, Pdf.M, y + 15, { size: 11, bold: true });
    return y + 21;
  },

  tiles(ctx, T, y, list) {
    const cw = Pdf.W - 2 * Pdf.M;
    const tw = (cw - (this.COLS - 1) * this.GAP) / this.COLS;
    list.forEach((t, i) => {
      const x = Pdf.M + (i % this.COLS) * (tw + this.GAP);
      const ty = y + Math.floor(i / this.COLS) * (this.TH + this.GAP);
      this.rr(ctx, x, ty, tw, this.TH, 8);
      ctx.fillStyle = T.tile;
      ctx.fill();
      const cx = x + tw / 2;
      Pdf.txt(ctx, T, t.value, cx, ty + 24, { size: 17, bold: true, align: 'center', color: t.color || T.text, maxW: tw - 8 });
      if (t.alt) {                                   // проценты бросков: «FGM-A  58%»
        const lab = t.label + '  ';
        ctx.font = '400 7.5px ' + T.font;
        const a = ctx.measureText(lab).width, b = ctx.measureText(t.alt).width;
        const x0 = cx - (a + b) / 2;
        Pdf.txt(ctx, T, lab, x0, ty + 38, { size: 7.5, color: T.dim });
        Pdf.txt(ctx, T, t.alt, x0 + a, ty + 38, { size: 7.5, color: T.text });
      } else {
        Pdf.txt(ctx, T, t.label, cx, ty + 38, { size: 7.5, color: T.dim, align: 'center', maxW: tw - 8 });
      }
    });
    return y + Math.ceil(list.length / this.COLS) * (this.TH + this.GAP) + 2;
  },

  maps(ctx, T, y, shots) {
    y = this.head(ctx, T, y, I18N.t('mapTitle'));
    const gap = 14, labelH = 12;
    const full = (Pdf.W - 2 * Pdf.M - gap) / 2;
    const avail = Pdf.H - Pdf.M - y - labelH;
    const w = Math.min(full, avail * Court.VW / Court.VH);
    const ct = Object.assign({}, T, { courtLw: 0.8 });
    [2, 3].forEach((k, i) => {
      const x0 = Pdf.M + i * (full + gap) + (full - w) / 2;
      Pdf.txt(ctx, T, k + 'pt', x0, y + 8, { size: 8.5, bold: true, color: T.dim });
      Pdf.court(ctx, ct, x0, y + labelH, w, shots.filter(e => e.pts === k));
    });
  },

  // Холст страницы (отдельно от упаковки: так удобнее проверять)
  render(teamId, p, img) {
    const team = Team.list.find(t => t.id === teamId);
    const r = Profile.row(teamId, p);
    if (!team || !r.gp) return null;
    const T = this.theme();
    const S = Pdf.SCALE;
    const c = document.createElement('canvas');
    c.width = Math.round(Pdf.W * S);
    c.height = Math.round(Pdf.H * S);
    const ctx = c.getContext('2d');
    ctx.scale(S, S);
    ctx.fillStyle = T.bg;
    ctx.fillRect(0, 0, Pdf.W, Pdf.H);

    let y = this.hero(ctx, T, team, p, r, img, Pdf.M);
    this.sections(teamId, p, r).forEach(s => {
      y = this.head(ctx, T, y, s.title);
      y = this.tiles(ctx, T, y, s.tiles) + 4;
    });
    this.maps(ctx, T, y, Profile.shots(teamId, p.id));
    return c;
  },

  build(teamId, p, img) {
    const c = this.render(teamId, p, img);
    if (!c) return null;
    const b64 = c.toDataURL('image/jpeg', Pdf.theme().quality).split(',')[1];
    const bin = atob(b64);
    const jpeg = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i);
    return Pdf.pack(jpeg, c.width, c.height);
  }
};
