/* =====================================================
   ХОД ИГРЫ (страница «Сводка»): два графика из журнала матча.
   1) счёт каждой команды, 2) разница в счёте (+ мы впереди).
   По горизонтали: порядок набранных очков, как в референсе.
   Цвета, толщина линий, шрифт: только в theme.css (классы tl-*).
   Размеры внутри viewBox: условные единицы графика.
   ===================================================== */

const Timeline = {
  NS: 'http://www.w3.org/2000/svg',
  W: 1000,      // ширина графика (условные единицы)
  H: 340,       // высота графика
  L: 70,        // поле слева (подписи оси)
  R: 40,        // поле справа
  T: 50,        // поле сверху (подписи периодов)
  B: 20,        // поле снизу
  uid: 0,       // номер графика (для уникальных id)

  el(tag, cls, attrs) {
    const n = document.createElementNS(this.NS, tag);
    if (cls) n.setAttribute('class', cls);
    if (attrs) Object.keys(attrs).forEach(k => n.setAttribute(k, attrs[k]));
    return n;
  },

  text(cls, x, y, str) {
    const t = this.el('text', cls, { x: x, y: y });
    t.textContent = str;
    return t;
  },

  // Шаг сетки: чтобы было не больше 6 делений
  niceStep(max) {
    const steps = [5, 10, 20, 25, 50, 100];
    for (let i = 0; i < steps.length; i++) if (max / steps[i] <= 6) return steps[i];
    return 100;
  },

  // Счёт после каждого заброшенного: [{ us, opp }], первый элемент 0-0
  series(rec) {
    const pts = [{ us: 0, opp: 0, period: 1 }];
    let us = 0, opp = 0;
    rec.events.forEach(e => {
      if (e.type !== 'shot' || !e.made) return;
      if (e.team === 'us') us += e.pts; else opp += e.pts;
      pts.push({ us: us, opp: opp, period: e.period });
    });
    return pts;
  },

  // Каркас графика: сетка, подписи по вертикали, линии периодов.
  // lo..hi: диапазон по вертикали, step: шаг сетки
  frame(pts, rec, lo, hi, step, zeroLine) {
    const n = pts.length - 1;
    const svg = this.el('svg', 'tl-svg', { viewBox: '0 0 ' + this.W + ' ' + this.H });
    const sx = i => this.L + i / n * (this.W - this.L - this.R);
    const sy = v => this.T + (1 - (v - lo) / (hi - lo)) * (this.H - this.T - this.B);

    for (let v = lo; v <= hi; v += step) {
      const y = sy(v);
      svg.appendChild(this.el('line', 'tl-grid' + (zeroLine && v === 0 ? ' tl-zero' : ''),
        { x1: this.L, x2: this.W - this.R, y1: y, y2: y }));
      svg.appendChild(this.text('tl-ylabel', this.L - 10, y + 6, (zeroLine && v > 0 ? '+' : '') + v));
    }

    // Линии периодов: в конце каждого периода (по порядку очков)
    let last = 1;
    pts.forEach(p => { if (p.period > last) last = p.period; });
    last = Math.max(last, rec.period || 1);
    let prev = -1;
    for (let p = 1; p <= last; p++) {
      let idx = 0;
      pts.forEach((q, i) => { if (i > 0 && q.period <= p) idx = i; });
      if (p === last) idx = n;
      if (idx === prev) continue;
      prev = idx;
      const x = sx(idx);
      svg.appendChild(this.el('line', 'tl-qline', { x1: x, x2: x, y1: this.T, y2: this.H - this.B }));
      svg.appendChild(this.text('tl-qlabel', x, this.T - 14, Matchup.periodLabel(p)));
    }
    return { svg: svg, sx: sx, sy: sy };
  },

  dotRadius() {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--tl-dot-radius');
    return parseFloat(v) || 6;
  },

  // ---------- График 1: счёт команд ----------
  scoreChart(pts, rec) {
    const max = Math.max(pts[pts.length - 1].us, pts[pts.length - 1].opp, 1);
    const step = this.niceStep(max);
    const hi = Math.ceil(max / step) * step;
    const f = this.frame(pts, rec, 0, hi, step, false);
    const r = this.dotRadius();

    ['opp', 'us'].forEach(k => {
      const line = pts.map((p, i) => f.sx(i) + ',' + f.sy(p[k])).join(' ');
      f.svg.appendChild(this.el('polyline', 'tl-line tl-line--' + k, { points: line }));
      pts.forEach((p, i) => {
        if (i === 0 || pts[i][k] === pts[i - 1][k]) return;
        f.svg.appendChild(this.el('circle', 'tl-dot tl-dot--' + k, { cx: f.sx(i), cy: f.sy(p[k]), r: r }));
      });
    });
    return f.svg;
  },

  // ---------- График 2: разница (выше нуля мы впереди) ----------
  diffChart(pts, rec, maxLead, maxDef) {
    const m0 = Math.max(maxLead, maxDef, 1);
    const step = this.niceStep(m0 * 2);
    const m = Math.ceil(m0 / step) * step;
    const f = this.frame(pts, rec, -m, m, step, true);
    const diff = pts.map(p => p.us - p.opp);
    const line = diff.map((d, i) => f.sx(i) + ',' + f.sy(d)).join(' ');
    const zeroY = f.sy(0);

    // Выше нуля линия зелёная, ниже красная
    const id = ++this.uid;
    const defs = this.el('defs');
    const up = this.el('clipPath', '', { id: 'tlUp' + id });
    up.appendChild(this.el('rect', '', { x: 0, y: 0, width: this.W, height: zeroY }));
    const down = this.el('clipPath', '', { id: 'tlDown' + id });
    down.appendChild(this.el('rect', '', { x: 0, y: zeroY, width: this.W, height: this.H - zeroY }));
    defs.append(up, down);
    f.svg.appendChild(defs);
    f.svg.appendChild(this.el('polyline', 'tl-diff tl-diff--up', { points: line, 'clip-path': 'url(#tlUp' + id + ')' }));
    f.svg.appendChild(this.el('polyline', 'tl-diff tl-diff--down', { points: line, 'clip-path': 'url(#tlDown' + id + ')' }));

    // Отметки максимального отрыва и отставания
    const mark = (val, cls, sign) => {
      const i = diff.indexOf(val);
      if (i < 0 || val === 0) return;
      const x = f.sx(i), y = f.sy(val);
      f.svg.appendChild(this.el('circle', 'tl-mark tl-mark--' + cls, { cx: x, cy: y, r: this.dotRadius() * 2 }));
      const high = sign > 0 && y - 18 < this.T + 14;     // у верхнего края: подпись слева, чтобы не наезжала на «Ч4»
      const label = this.text('tl-marktext tl-marktext--' + cls, high ? x - this.dotRadius() * 2 - 6 : x,
        high ? y + 6 : (sign > 0 ? y - 18 : y + 34), (sign > 0 ? '+' : '−') + Math.abs(val));
      if (high) label.style.textAnchor = 'end';
      f.svg.appendChild(label);
    };
    mark(maxLead, 'up', 1);
    mark(-maxDef, 'down', -1);
    return f.svg;
  },

  build(rec) {
    const pts = this.series(rec);
    if (pts.length < 2) return document.createDocumentFragment();

    let maxLead = 0, maxDef = 0;
    pts.forEach(p => {
      const d = p.us - p.opp;
      if (d > maxLead) maxLead = d;
      if (-d > maxDef) maxDef = -d;
    });

    const sec = mk('div', 'mt');
    sec.append(mk('div', 'mt__title', I18N.t('tlTitle')), mk('div', 'mt__sub mt__sub--hint', I18N.t('tlSub')));
    const names = mk('div', 'mt__names');
    names.append(mk('span', 'mt__name--us', Matchup.ourName(rec)), mk('span', 'mt__name--opp', Home.oppOf(rec)));
    sec.append(names, this.scoreChart(pts, rec));

    sec.appendChild(mk('div', 'mt__title', I18N.t('tlDiffTitle')));
    const info = [];
    if (maxLead > 0) info.push(I18N.t('tlMaxLead', { n: maxLead }));
    if (maxDef > 0) info.push(I18N.t('tlMaxDeficit', { n: maxDef }));
    if (info.length) sec.appendChild(mk('div', 'mt__sub', info.join('  ·  ')));
    sec.appendChild(this.diffChart(pts, rec, maxLead, maxDef));
    return sec;
  }
};
