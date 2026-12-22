/* =====================================================
   ОТЧЁТ В PDF (из сводки): одна вертикальная страница A4.
   Сверху шапка, счёт по периодам, таблица игроков, ниже график
   хода игры и две карты бросков. Страница рисуется на белом холсте
   (для печати и пересылки), потом упаковывается в PDF как картинка.
   Цвета, шрифты и толщина линий: только в theme.css (--pdf-*).
   Корт рисуется теми же линиями, что и в court.js (единицы: см).
   Матч должен быть открыт в Game (Stats считает из него).
   ===================================================== */

const Pdf = {
  W: 595,        // A4 в пунктах
  H: 842,
  M: 28,         // поля страницы
  GAP: 14,       // промежуток между колонками
  SCALE: 2.5,    // резкость картинки

  // Линии корта (как в court.js)
  COURT: [
    'M0 1400 V0 H1500 V1400 Z',
    'M90 0 V299 A675 675 0 0 0 1410 299 V0',
    'M505 0 V580 H995 V0',
    'M570 580 A180 180 0 0 0 930 580',
    'M625 157.5 A125 125 0 0 0 875 157.5',
    'M660 120 H840',
    'M485 175 H505 M485 388 H505 M485 480 H505',
    'M1015 175 H995 M1015 388 H995 M1015 480 H995',
    'M570 1400 A180 180 0 0 1 930 1400'
  ],

  // ---------- Оформление из theme.css ----------
  v(name, def) {
    const s = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return s || def;
  },
  n(name, def) {
    const x = parseFloat(this.v(name, ''));
    return isNaN(x) ? def : x;
  },
  theme() {
    return {
      font: this.v('--pdf-font', 'Arial, sans-serif'),
      bg: this.v('--pdf-bg', '#ffffff'), text: this.v('--pdf-text', '#111111'),
      dim: this.v('--pdf-dim', '#6e6e73'), line: this.v('--pdf-line', '#d2d2d7'),
      us: this.v('--pdf-us', '#1e8e3e'), opp: this.v('--pdf-opp', '#d93025'),
      starter: this.v('--pdf-starter', '#c25e00'), court: this.v('--pdf-court-line', '#8a8a8f'),
      fTitle: this.n('--pdf-font-title', 18), fScore: this.n('--pdf-font-score', 26),
      fSub: this.n('--pdf-font-sub', 9.5), fTable: this.n('--pdf-font-table', 7.5),
      fHead: this.n('--pdf-font-head', 7), fChart: this.n('--pdf-font-chart', 7),
      fSection: this.n('--pdf-font-section', 9),
      row: this.n('--pdf-row-height', 14), lw: this.n('--pdf-line-width', 0.5),
      chartLw: this.n('--pdf-chart-line-width', 1.3), courtLw: this.n('--pdf-court-line-width', 0.7),
      shotLw: this.n('--pdf-shot-line-width', 1), shotR: this.n('--pdf-shot-radius', 17),
      quality: this.n('--pdf-jpeg-quality', 0.92)
    };
  },

  // ---------- Рисование ----------
  txt(ctx, T, s, x, y, o) {
    o = o || {};
    ctx.font = (o.bold ? '600 ' : '400 ') + (o.size || T.fTable) + 'px ' + T.font;
    ctx.fillStyle = o.color || T.text;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = 'alphabetic';
    let t = String(s);
    if (o.maxW && ctx.measureText(t).width > o.maxW) {
      while (t.length > 1 && ctx.measureText(t + '…').width > o.maxW) t = t.slice(0, -1);
      t += '…';
    }
    ctx.fillText(t, x, y);
    return ctx.measureText(t).width;
  },

  hline(ctx, T, x1, x2, y, color, lw) {
    ctx.strokeStyle = color || T.line;
    ctx.lineWidth = lw || T.lw;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
  },

  // ---------- Шапка ----------
  header(ctx, T, rec, y) {
    const half = this.W / 2 - this.M - 56;
    const s = Games.score(rec);
    this.txt(ctx, T, Matchup.ourName(rec), this.M, y + T.fTitle, { size: T.fTitle, bold: true, maxW: half });
    this.txt(ctx, T, Home.oppOf(rec), this.W - this.M, y + T.fTitle, { size: T.fTitle, bold: true, align: 'right', maxW: half });
    this.txt(ctx, T, s.us + ' : ' + s.opp, this.W / 2, y + T.fScore * 0.85, { size: T.fScore, bold: true, align: 'center' });
    const sub = [Games.dateText(rec), I18N.t(rec.venue === 'away' ? 'venueAway' : 'venueHome'), (rec.league || '').trim()]
      .filter(Boolean).join('  ·  ');
    this.txt(ctx, T, sub, this.W / 2, y + T.fScore + 12, { size: T.fSub, color: T.dim, align: 'center' });
    return y + T.fScore + 28;
  },

  // ---------- Счёт по периодам ----------
  quarters(ctx, T, rec, y) {
    const periods = Matchup.periodList(rec);
    const nameW = 110, colW = 34, totW = 40;
    const x0 = this.M, x1 = x0 + nameW + periods.length * colW + totW;
    const cell = (s, x, yy, o) => this.txt(ctx, T, s, x, yy, o);
    const hy = y + T.row - 4;

    periods.forEach((p, i) => cell(Matchup.periodLabel(p), x0 + nameW + i * colW + colW / 2, hy, { size: T.fHead, color: T.dim, align: 'center' }));
    cell(I18N.t('statsTotal'), x1 - totW / 2, hy, { size: T.fHead, color: T.dim, align: 'center' });
    this.hline(ctx, T, x0, x1, y + T.row);

    [['us', Matchup.ourName(rec), T.us], ['opp', Home.oppOf(rec), T.opp]].forEach(([team, name, color], k) => {
      const yy = y + T.row * (k + 2) - 4;
      cell(name, x0, yy, { bold: true, color: color, maxW: nameW - 6 });
      let sum = 0;
      periods.forEach((p, i) => {
        const pts = Matchup.calc(rec.events.filter(e => e.period === p), team).pts;
        sum += pts;
        cell(pts, x0 + nameW + i * colW + colW / 2, yy, { align: 'center' });
      });
      cell(sum, x1 - totW / 2, yy, { bold: true, align: 'center' });
      this.hline(ctx, T, x0, x1, y + T.row * (k + 2));
    });
    return y + T.row * 3 + 12;
  },

  // ---------- Таблица игроков ----------
  players(ctx, T, rec, y) {
    const rows = Stats.compute();
    const starters = new Set(rec.startLineup || []);
    const tot = { pts: 0, m1: 0, a1: 0, m2: 0, a2: 0, m3: 0, a3: 0, dreb: 0, oreb: 0, ast: 0, stl: 0, blk: 0, to: 0, foul: 0 };
    rows.forEach(r => Object.keys(tot).forEach(k => { tot[k] += r[k]; }));

    const P = (m, a) => Stats.fmtPct(m, a);
    const cols = [
      { h: I18N.t('stMin'),  g: (r, t) => (t ? '' : Stats.fmtMin(r.min)) },
      { h: I18N.t('stPts'),  g: r => r.pts, bold: true },
      { h: '1pt', g: r => r.m1 + '-' + r.a1 }, { h: '%', g: r => P(r.m1, r.a1), dim: true },
      { h: '2pt', g: r => r.m2 + '-' + r.a2 }, { h: '%', g: r => P(r.m2, r.a2), dim: true },
      { h: '3pt', g: r => r.m3 + '-' + r.a3 }, { h: '%', g: r => P(r.m3, r.a3), dim: true },
      { h: I18N.t('stDreb'), g: r => r.dreb }, { h: I18N.t('stOreb'), g: r => r.oreb },
      { h: I18N.t('stReb'),  g: r => Stats.reb(r) },
      { h: I18N.t('stAst'),  g: r => r.ast }, { h: I18N.t('stStl'), g: r => r.stl },
      { h: I18N.t('stBlk'),  g: r => r.blk }, { h: I18N.t('stTo'), g: r => r.to },
      { h: I18N.t('stFoul'), g: r => r.foul },
      { h: I18N.t('stPm'),   g: (r, t) => (t ? '' : (r.pm > 0 ? '+' : '') + r.pm), pm: true },
      { h: I18N.t('stEff'),  g: r => Stats.eff(r), bold: true }
    ];
    const nameW = 96;
    const colW = (this.W - 2 * this.M - nameW) / cols.length;
    const x0 = this.M, x1 = this.W - this.M;
    const cx = i => x0 + nameW + i * colW + colW / 2;
    const base = T.row - 4;

    cols.forEach((c, i) => this.txt(ctx, T, c.h, cx(i), y + base, { size: T.fHead, color: T.dim, align: 'center' }));
    this.hline(ctx, T, x0, x1, y + T.row, T.dim);

    const line = (k, name, r, isTotal, starter) => {
      const yy = y + T.row * (k + 1);
      this.txt(ctx, T, name, x0, yy + base, { bold: isTotal || starter, color: starter ? T.starter : T.text, maxW: nameW - 6 });
      cols.forEach((c, i) => {
        let color = c.dim ? T.dim : T.text;
        if (c.pm && !isTotal) color = r.pm > 0 ? T.us : (r.pm < 0 ? T.opp : T.text);
        this.txt(ctx, T, c.g(r, isTotal), cx(i), yy + base, { bold: isTotal || c.bold, color: color, align: 'center' });
      });
      this.hline(ctx, T, x0, x1, yy + T.row, isTotal ? T.dim : T.line);
    };

    rows.forEach((r, k) => {
      const p = Team.player(r.id);
      line(k, p ? '#' + p.num + ' ' + Team.shortName(p) : '?', r, false, starters.has(r.id));
    });
    line(rows.length, I18N.t('statsTotal'), tot, true, false);

    // Строка соперника: только командные цифры. Минуты, +/- и эффективность: прочерк
    const opp = Matchup.calc(rec.events, 'opp');
    const oy = y + T.row * (rows.length + 2);
    this.txt(ctx, T, Home.oppOf(rec), x0, oy + base, { bold: true, color: T.opp, maxW: nameW - 6 });
    cols.forEach((c, i) => {
      const none = i === 0 || i >= cols.length - 2;
      this.txt(ctx, T, none ? '-' : c.g(opp, true), cx(i), oy + base, { bold: c.bold, color: c.dim || none ? T.dim : T.text, align: 'center' });
    });
    this.hline(ctx, T, x0, x1, oy + T.row, T.dim);
    return y + T.row * (rows.length + 3) + 12;
  },

  // ---------- График: счёт или разница ----------
  chart(ctx, T, x, y, w, h, pts, rec, diff) {
    const n = pts.length - 1;
    if (n < 1) return;
    const px = x + 22, py = y + 12, pw = w - 28, ph = h - 16;
    let lo = 0, hi, step;
    const last = pts[pts.length - 1];
    if (diff) {
      let lead = 0, def = 0;
      pts.forEach(p => { const d = p.us - p.opp; if (d > lead) lead = d; if (-d > def) def = -d; });
      const m0 = Math.max(lead, def, 1);
      step = Timeline.niceStep(m0 * 2);
      hi = Math.ceil(m0 / step) * step;
      lo = -hi;
    } else {
      const max = Math.max(last.us, last.opp, 1);
      step = Timeline.niceStep(max);
      hi = Math.ceil(max / step) * step;
    }
    const sx = i => px + i / n * pw;
    const sy = v => py + (1 - (v - lo) / (hi - lo)) * ph;

    for (let v = lo; v <= hi; v += step) {
      this.hline(ctx, T, px, px + pw, sy(v), v === 0 && diff ? T.dim : T.line, T.lw);
      this.txt(ctx, T, (diff && v > 0 ? '+' : '') + v, px - 4, sy(v) + 2.5, { size: T.fChart, color: T.dim, align: 'right' });
    }

    // Концы периодов
    let lastP = 1;
    pts.forEach(p => { if (p.period > lastP) lastP = p.period; });
    lastP = Math.max(lastP, rec.period || 1);
    let prev = -1;
    for (let p = 1; p <= lastP; p++) {
      let idx = 0;
      pts.forEach((q, i) => { if (i > 0 && q.period <= p) idx = i; });
      if (p === lastP) idx = n;
      if (idx === prev) continue;
      prev = idx;
      ctx.save();
      ctx.setLineDash([2, 2]);
      ctx.lineWidth = T.lw;
      ctx.strokeStyle = T.line;
      ctx.beginPath(); ctx.moveTo(sx(idx), py); ctx.lineTo(sx(idx), py + ph); ctx.stroke();
      ctx.restore();
      this.txt(ctx, T, Matchup.periodLabel(p), sx(idx), py - 3, { size: T.fChart, color: T.dim, align: 'center' });
    }

    const trace = (get, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = T.chartLw;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((p, i) => { if (i === 0) ctx.moveTo(sx(i), sy(get(p))); else ctx.lineTo(sx(i), sy(get(p))); });
      ctx.stroke();
    };
    if (!diff) {
      trace(p => p.opp, T.opp);
      trace(p => p.us, T.us);
    } else {
      const zy = sy(0);
      [[py, zy, T.us], [zy, py + ph, T.opp]].forEach(([a, b, color]) => {
        ctx.save();
        ctx.beginPath(); ctx.rect(px, a, pw, b - a); ctx.clip();
        trace(p => p.us - p.opp, color);
        ctx.restore();
      });
    }
  },

  charts(ctx, T, rec, y) {
    const pts = Timeline.series(rec);
    const w = (this.W - 2 * this.M - this.GAP) / 2;
    const h = 104;
    const x2 = this.M + w + this.GAP;

    this.txt(ctx, T, I18N.t('tlTitle'), this.M, y + T.fSection, { size: T.fSection, bold: true });
    const oppW = this.txt(ctx, T, Home.oppOf(rec), this.M + w, y + T.fSection, { size: T.fChart, color: T.opp, align: 'right', maxW: w / 3 });
    this.txt(ctx, T, Matchup.ourName(rec), this.M + w - oppW - 8, y + T.fSection, { size: T.fChart, color: T.us, align: 'right', maxW: w / 3 });

    this.txt(ctx, T, I18N.t('tlDiffTitle'), x2, y + T.fSection, { size: T.fSection, bold: true });
    let lead = 0, def = 0;
    pts.forEach(p => { const d = p.us - p.opp; if (d > lead) lead = d; if (-d > def) def = -d; });
    const info = [];
    if (lead > 0) info.push(I18N.t('tlMaxLead', { n: lead }));
    if (def > 0) info.push(I18N.t('tlMaxDeficit', { n: def }));
    this.txt(ctx, T, info.join('  ·  '), x2 + w, y + T.fSection, { size: T.fChart, color: T.dim, align: 'right', maxW: w * 0.7 });

    this.chart(ctx, T, this.M, y + 12, w, h, pts, rec, false);
    this.chart(ctx, T, x2, y + 12, w, h, pts, rec, true);
    return y + 12 + h + 10;
  },

  // ---------- Карты бросков ----------
  shots(rec, team) {
    return rec.events.filter(e => e.type === 'shot' && e.team === team && e.pts !== 1);
  },

  court(ctx, T, x, y, w, list, all) {
    const k = w / Court.VW;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.translate(Court.M, Court.M);
    if (all) Zones.paintFills(ctx, list, all);    
    ctx.strokeStyle = T.court;
    ctx.fillStyle = T.court;
    ctx.lineWidth = T.courtLw / k;
    this.COURT.forEach(d => ctx.stroke(new Path2D(d)));
    ctx.setLineDash([18, 16]);
    ctx.stroke(new Path2D('M570 580 A180 180 0 0 1 930 580'));
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(750, 157.5, 22.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillRect(480, 260, 25, 50);
    ctx.fillRect(995, 260, 25, 50);

    if (all) { Zones.paintLabels(ctx, list, T.font); ctx.restore(); return; }
    const r = T.shotR;
    list.forEach(e => {
      if (e.x === null || e.x === undefined || e.y === null || e.y === undefined) return;
      const cx = e.x * Court.VW - Court.M, cy = e.y * Court.VH - Court.M;
      if (e.made) {
        ctx.fillStyle = T.us;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = T.opp;
        ctx.lineWidth = T.shotLw * 2 / k;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
        ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
        ctx.stroke();
      }
    });
    ctx.restore();
  },

  maps(ctx, T, rec, y) {
    let w = (this.W - 2 * this.M - this.GAP) / 2;
    const labelH = 14;
    const legendH = 16;
    const avail = this.H - this.M - y - labelH - legendH;
    w = Math.min(w, avail * Court.VW / Court.VH);       // если места мало, корт уменьшается
    const h = w * Court.VH / Court.VW;
    const full = (this.W - 2 * this.M - this.GAP) / 2;

    [['us', Matchup.ourName(rec), T.us, this.M], ['opp', Home.oppOf(rec), T.opp, this.M + full + this.GAP]].forEach(([team, name, color, x0]) => {
      const list = this.shots(rec, team);
      const sum = Stats.shotSummary(list);
      const text = [2, 3].map(k => I18N.t('mapSummary', { k: k, m: sum[k].m, a: sum[k].a })).join('  ·  ');
      const x = x0 + (full - w) / 2;
      this.txt(ctx, T, name, x, y + T.fSection, { size: T.fSection, bold: true, color: color, maxW: w * 0.55 });
      this.txt(ctx, T, text, x + w, y + T.fSection, { size: T.fChart, color: T.dim, align: 'right' });
      this.court(ctx, T, x, y + labelH, w, list, Zones.baseShots(rec));
    });

    // Шкала цветов под площадками
    const ly = y + labelH + h + 11, mid = this.W / 2 - 90;
    this.txt(ctx, T, I18N.t('zoneWorse'), mid - 4, ly, { size: 7, color: T.dim, align: 'right' });
    [1, 2, 3, 4, 5].forEach((n, i) => {
      ctx.fillStyle = this.v('--zone-' + n, '#888');
      ctx.fillRect(mid + i * 13, ly - 6, 11, 7);
    });
    const better = I18N.t('zoneBetter') + '  ·  ' + I18N.t('zoneHint');
    this.txt(ctx, T, better, mid + 68, ly, { size: 7, color: T.dim, maxW: this.W - this.M - mid - 68 });
  },

  // ---------- Страница -> PDF ----------
  build(rec) {
    if (Game.id !== rec.id) Game.load(rec, true);
    const T = this.theme();
    const S = this.SCALE;
    const c = document.createElement('canvas');
    c.width = Math.round(this.W * S);
    c.height = Math.round(this.H * S);
    const ctx = c.getContext('2d');
    ctx.scale(S, S);
    ctx.fillStyle = T.bg;
    ctx.fillRect(0, 0, this.W, this.H);

    let y = this.M;
    y = this.header(ctx, T, rec, y);
    y = this.quarters(ctx, T, rec, y);
    y = this.players(ctx, T, rec, y);
    y = this.charts(ctx, T, rec, y);
    this.maps(ctx, T, rec, y);

    const b64 = c.toDataURL('image/jpeg', T.quality).split(',')[1];
    const bin = atob(b64);
    const jpeg = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i);
    return this.pack(jpeg, c.width, c.height);
  },

  // Минимальный PDF: одна страница, одна картинка (JPEG)
  pack(jpeg, wPx, hPx) {
    const enc = new TextEncoder();
    const parts = [];
    const off = [];
    let len = 0;
    const put = (d) => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; };

    put('%PDF-1.4\n');
    off[1] = len; put('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    off[2] = len; put('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    off[3] = len; put('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + this.W + ' ' + this.H +
      '] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n');
    const content = 'q ' + this.W + ' 0 0 ' + this.H + ' 0 0 cm /Im0 Do Q';
    off[4] = len; put('4 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n');
    off[5] = len;
    put('5 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + wPx + ' /Height ' + hPx +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
    put(jpeg);
    put('\nendstream\nendobj\n');
    const xref = len;
    let x = 'xref\n0 6\n0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) x += String(off[i]).padStart(10, '0') + ' 00000 n \n';
    x += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    put(x);

    const out = new Uint8Array(len);
    let p = 0;
    parts.forEach(b => { out.set(b, p); p += b.length; });
    return out;
  }
};
