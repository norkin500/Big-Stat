/* =====================================================
   КАРТА БРОСКОВ ПО ЗОНАМ (9 зон).
   Цвет зоны: процент игрока против среднего в той же зоне
   по всем броскам обеих команд (матчи выбранной лиги).
   Зона без бросков не красится. 2pt или 3pt берётся из записи
   броска, а место только решает, в какой зоне он окажется.
   Цвета и шрифт подписей: в theme.css (zone*).
   ===================================================== */

const Zones = {
  // d: контур зоны, x/y: место подписи (сантиметры площадки), v: вертикально
  LIST: {
    c3l:   { d: 'M0 0 H90 V299 H0 Z', x: 45, y: 150, v: true },
    c3r:   { d: 'M1410 0 H1500 V299 H1410 Z', x: 1455, y: 150, v: true },
    t3l:   { d: 'M0 299 H90 A675 675 0 0 0 475.5 774.1 L197 1400 H0 Z', x: 190, y: 850 },
    t3c:   { d: 'M475.5 774.1 A675 675 0 0 0 1024.5 774.1 L1303 1400 H197 Z', x: 750, y: 1080 },
    t3r:   { d: 'M1024.5 774.1 A675 675 0 0 0 1410 299 H1500 V1400 H1303 Z', x: 1310, y: 850 },
    paint: { d: 'M505 0 H995 V580 H505 Z', x: 750, y: 400 },
    m2l:   { d: 'M90 0 H505 V580 L411.4 741.4 A675 675 0 0 1 90 299 Z', x: 300, y: 330 },
    m2c:   { d: 'M505 580 H995 L1088.6 741.4 A675 675 0 0 1 411.4 741.4 Z', x: 750, y: 700 },
    m2r:   { d: 'M995 0 H1410 V299 A675 675 0 0 1 1088.6 741.4 L995 580 Z', x: 1200, y: 330 }
  },

  // В какой зоне бросок (null: без точки)
  zoneOf(e) {
    if (e.x === null || e.x === undefined || e.y === null || e.y === undefined) return null;
    const x = e.x * Court.VW - Court.M, y = e.y * Court.VH - Court.M;
    const a = Math.atan2(x - 750, y - 157.5) * 180 / Math.PI;     // угол от кольца, 0: прямо
    if (e.pts === 3) {
      if (y <= 299) return x < 750 ? 'c3l' : 'c3r';
      return Math.abs(a) <= 24 ? 't3c' : (a < 0 ? 't3l' : 't3r');
    }
    if (x >= 505 && x <= 995 && y <= 580) return 'paint';
    if (y > 580 && Math.abs(a) <= 30.1) return 'm2c';
    return x < 750 ? 'm2l' : 'm2r';
  },

  count(list) {
    const out = {};
    list.forEach(e => {
      const z = this.zoneOf(e);
      if (!z) return;
      const c = out[z] || (out[z] = { m: 0, a: 0 });
      c.a++;
      if (e.made) c.m++;
    });
    return out;
  },

  // Все броски 2pt и 3pt обеих команд в матчах выбранной лиги
  allShots(teamId) {
    const lg = LeagueFilter.leagueTest(teamId);      // среднее не зависит от фильтра матчей
    return [].concat(...Games.byTeam(teamId, true).filter(r => r.status === 'done' && (!lg || lg(r)))
      .map(r => r.events.filter(e => e.type === 'shot' && e.pts !== 1)));
  },

  // С чем сравнивать в отчёте одного матча: все матчи его лиги (без лиги: все матчи)
  baseShots(rec) {
    const k = League.key(rec.league);
    const recs = Games.list.filter(r => r.teamId === rec.teamId && r.status === 'done' && r.id !== rec.id &&
      (!k || League.key(r.league) === k)).concat(rec);
    return [].concat(...recs.map(r => r.events.filter(e => e.type === 'shot' && e.pts !== 1)));
  },

  // ---------- Для PDF (холст в сантиметрах площадки) ----------
  // Заливка зон (до линий площадки)
  paintFills(ctx, list, all) {
    const mine = this.count(list), base = this.count(all);
    Object.keys(mine).forEach(k => {
      ctx.fillStyle = Pdf.v('--zone-' + this.level(mine[k], base[k]), '#888');
      ctx.fill(new Path2D(this.LIST[k].d));
    });
  },

  // Подписи (после линий)
  paintLabels(ctx, list, font) {
    const mine = this.count(list);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillStyle = '#fff';
    const text = (s, x, y) => { ctx.strokeText(s, x, y, 280); ctx.fillText(s, x, y, 280); };   // 280: чтобы влезло в угол
    Object.keys(mine).forEach(k => {
      const z = this.LIST[k], c = mine[k], pct = Stats.fmtPct(c.m, c.a);
      ctx.save();
      ctx.translate(z.x, z.y);
      if (z.v) {
        ctx.rotate(-Math.PI / 2);
        ctx.font = '700 60px ' + font;
        text(c.m + '/' + c.a + ' · ' + pct, 0, 0);
      } else {
        ctx.font = '700 76px ' + font;
        text(c.m + '/' + c.a, 0, -42);
        text(pct, 0, 42);
      }
      ctx.restore();
    });
    ctx.restore();
  },

  // Уровень 1 (намного хуже) .. 5 (намного лучше); разница в процентных пунктах
  level(mine, base) {
    const d = (mine.m / mine.a - base.m / base.a) * 100;
    if (d >= 10) return 5;
    if (d >= 5) return 4;
    if (d > -5) return 3;
    if (d > -10) return 2;
    return 1;
  },

  el(tag, attrs, text) {
    const n = document.createElementNS(Court.SVG_NS, tag);
    Object.keys(attrs).forEach(k => n.setAttribute(k, attrs[k]));
    if (text !== undefined) n.textContent = text;
    return n;
  },

  // Раскрасить корт: зоны под линиями, подписи поверх
  draw(court, list, all) {
    const mine = this.count(list), base = this.count(all);
    const fills = this.el('g', {});
    Object.keys(this.LIST).forEach(k => {
      const z = this.LIST[k], c = mine[k];
      if (!c) return;
      fills.appendChild(this.el('path', { d: z.d, class: 'zone zone--' + this.level(c, base[k]) }));
      const pct = Stats.fmtPct(c.m, c.a);
      const t = this.el('text', { x: z.x, y: z.y, class: 'zone-label' + (z.v ? ' zone-label--v' : '') });
      if (z.v) {
        t.setAttribute('transform', 'rotate(-90 ' + z.x + ' ' + z.y + ')');
        t.textContent = c.m + '/' + c.a + ' · ' + pct;
        if (t.textContent.length > 9) { t.setAttribute('textLength', 280); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
      } else {
        t.append(this.el('tspan', { x: z.x, dy: '-0.55em' }, c.m + '/' + c.a),
          this.el('tspan', { x: z.x, dy: '1.1em' }, pct));
      }
      court.svg.appendChild(t);
    });
    court.svg.insertBefore(fills, court.svg.firstChild);
  },

  filter: 0,       // карта команды: 0 = все, 2, 3
  mode: 'zones',   // карта команды: 'dots' | 'zones' | 'heat'
  SPREAD: 85,      // радиус пятна хит мэпа, см площадки

  // ---------- Хит мэп: чем чаще бросают из места, тем ярче ----------
  heat(court, list) {
    const node = this.el('image', { x: 0, y: 0, width: Court.W, height: Court.H, preserveAspectRatio: 'none', href: this.heatCanvas(list).toDataURL() });
    court.svg.insertBefore(node, court.svg.firstChild);
  },

  // Картинка пятен (для экрана и для PDF)
  heatCanvas(list) {
    const step = 10, w = Court.W / step, h = Court.H / step;
    const pts = list.filter(e => e.x !== null && e.x !== undefined && e.y !== null && e.y !== undefined)
      .map(e => [(e.x * Court.VW - Court.M) / step, (e.y * Court.VH - Court.M) / step]);
    const k = 2 * Math.pow(this.SPREAD / step, 2);
    const v = new Float32Array(w * h);
    let max = 1.6;                        // одиночный бросок не горит как самое частое место
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        let s = 0;
        pts.forEach(p => { s += Math.exp(-((i - p[0]) ** 2 + (j - p[1]) ** 2) / k); });
        v[j * w + i] = s;
        if (s > max) max = s;
      }
    }
    const css = getComputedStyle(document.documentElement);
    const stops = [0, 1, 2, 3, 4, 5, 6].map(n => {
      const c = css.getPropertyValue('--heat-' + n).trim();
      return [1, 3, 5].map(a => parseInt(c.slice(a, a + 2), 16));
    });
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    v.forEach((s, n) => {
      const t = s / max * 6, a = Math.min(5, Math.floor(t)), f = t - a;
      for (let c = 0; c < 3; c++) img.data[n * 4 + c] = stops[a][c] + (stops[a + 1][c] - stops[a][c]) * f;
      img.data[n * 4 + 3] = 255;
    });
    ctx.putImageData(img, 0, 0);
    return canvas;
  },

  heatLegend() {
    const box = mk('div', 'zone-legend');
    const row = mk('div', 'zone-legend__row');
    row.append(mk('span', '', I18N.t('heatLow')), mk('span', 'heat-scale'), mk('span', '', I18N.t('heatHigh')));
    box.appendChild(row);
    return box;
  },

  // Блок «Карта бросков» на странице команды: все наши игроки вместе
  section(teamId) {
    const sec = mk('div', 'mt pf-map');
    const redo = () => sec.replaceWith(this.section(teamId));
    sec.appendChild(mk('div', 'mt__title', I18N.t('mapTitle')));

    const filters = mk('div', 'btn-row shotmap__filters');
    [[0, I18N.t('mapAll')], [2, '2pt'], [3, '3pt']].forEach(([f, text]) => {
      const b = mk('button', 'btn btn--sm' + (this.filter === f ? ' btn--active' : ''), text);
      b.addEventListener('click', () => { this.filter = f; redo(); });
      filters.appendChild(b);
    });
    const modes = mk('div', 'btn-row shotmap__filters');
    [['dots', 'mapDots'], ['zones', 'mapZones'], ['heat', 'mapHeat']].forEach(([m, key]) => {
      const b = mk('button', 'btn btn--sm' + (this.mode === m ? ' btn--active' : ''), I18N.t(key));
      b.addEventListener('click', () => { this.mode = m; redo(); });
      modes.appendChild(b);
    });
    const bar = mk('div', 'shotmap__bar');
    bar.append(filters, modes);
    sec.appendChild(bar);

    const all = this.allShots(teamId);
    const list = all.filter(e => e.team === 'us' && (!this.filter || e.pts === this.filter));
    const sum = Stats.shotSummary(list);
    const text = [2, 3].filter(k => !this.filter || this.filter === k)
      .map(k => I18N.t('mapSummary', { k: k, m: sum[k].m, a: sum[k].a })).join('  ·  ');

    const wrap = mk('div', 'pf-map__court');
    const box = mk('div', 'court-box');
    wrap.append(box, mk('div', 'map__summary', text));
    sec.appendChild(wrap);
    const court = Court.create(box);
    if (this.mode === 'zones') { this.draw(court, list, all); wrap.appendChild(this.legend()); }
    else if (this.mode === 'heat') { this.heat(court, list); wrap.appendChild(this.heatLegend()); }
    else court.showShots(list, '--shotmap-mark-radius');
    return sec;
  },

  // Шкала цветов и пояснение под картой
  legend() {
    const box = mk('div', 'zone-legend');
    const row = mk('div', 'zone-legend__row');
    row.appendChild(mk('span', '', I18N.t('zoneWorse')));
    [1, 2, 3, 4, 5].forEach(n => row.appendChild(mk('span', 'zone-legend__box zone-bg--' + n)));
    row.appendChild(mk('span', '', I18N.t('zoneBetter')));
    box.append(row, mk('div', '', I18N.t('zoneHint')));
    return box;
  }
};
