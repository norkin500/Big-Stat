/* =====================================================
   МАТЧАП И РАЗБИВКА ПО ПЕРИОДАМ (страница «Сводка»).
   Всё считается из журнала матча (rec.events), живая игра
   не нужна. У соперника нет перехватов, блоков и передач:
   там прочерк.
   ===================================================== */

const Matchup = {
  // Показатель разбивки (запоминается, пока открыт тот же матч)
  recId: null,
  metric: 'pts',
  expanded: false,

  // Строки матчапа. get(t) -> число или [попал, всего]
  ROWS: [
    { key: 'tFg',   get: t => [t.m2 + t.m3, t.a2 + t.a3] },
    { key: 't2p',   get: t => [t.m2, t.a2] },
    { key: 'tTp',   get: t => [t.m3, t.a3] },
    { key: 'tFt',   get: t => [t.m1, t.a1] },
    { key: 'tReb',  get: t => t.oreb + t.dreb },
    { key: 'tOreb', get: t => t.oreb },
    { key: 'tDreb', get: t => t.dreb },
    { key: 'tFoul', get: t => t.foul },
    { key: 'tStl',  get: t => t.stl, usOnly: true },
    { key: 'tTo',   get: t => t.to },
    { key: 'tBlk',  get: t => t.blk, usOnly: true },
    { key: 'tAst',  get: t => t.ast, usOnly: true }
  ],

  // Показатели для разбивки по периодам (список выбора)
  METRICS: [
    { id: 'pts',  key: 'mPts',  get: t => t.pts },
    { id: 'ft',   key: 'tFt',   get: t => [t.m1, t.a1] },
    { id: 'p2',   key: 't2p',   get: t => [t.m2, t.a2] },
    { id: 'p3',   key: 'tTp',   get: t => [t.m3, t.a3] },
    { id: 'reb',  key: 'tReb',  get: t => t.oreb + t.dreb },
    { id: 'oreb', key: 'tOreb', get: t => t.oreb },
    { id: 'dreb', key: 'tDreb', get: t => t.dreb },
    { id: 'stl',  key: 'tStl',  get: t => t.stl, usOnly: true },
    { id: 'to',   key: 'tTo',   get: t => t.to },
    { id: 'foul', key: 'tFoul', get: t => t.foul },
    { id: 'blk',  key: 'tBlk',  get: t => t.blk, usOnly: true },
    { id: 'ast',  key: 'tAst',  get: t => t.ast, usOnly: true }
  ],

  // Итоги по журналу: команда ('us' / 'opp'), при желании один игрок
  calc(events, team, pid) {
    const t = { pts: 0, m1: 0, a1: 0, m2: 0, a2: 0, m3: 0, a3: 0, oreb: 0, dreb: 0, to: 0, foul: 0, stl: 0, blk: 0, ast: 0 };
    events.forEach(e => {
      if (e.team !== team) return;
      if (pid != null && e.playerId !== pid) return;
      if (e.type === 'shot') {
        t['a' + e.pts]++;
        if (e.made) { t['m' + e.pts]++; t.pts += e.pts; }
      }
      else if (e.type === 'rebound') t[e.kind === 'off' ? 'oreb' : 'dreb']++;
      else if (e.type === 'turnover') t.to++;
      else if (e.type === 'foul') t.foul++;
      else if (e.type === 'steal') t.stl++;
      else if (e.type === 'block') t.blk++;
      else if (e.type === 'assist') t.ast++;
    });
    return t;
  },

  // «37-67 (55%)» для бросков, число для остального.
  // n > 1: среднее за игру (одна цифра после запятой), процент от сумм
  fmt(v, n) {
    n = n || 1;
    const f = x => (n > 1
      ? (x / n).toLocaleString(I18N.current, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : String(x));
    if (!Array.isArray(v)) return f(v);
    const pct = v[1] ? Math.round(v[0] / v[1] * 100) + '%' : '-';
    return f(v[0]) + '-' + f(v[1]) + ' (' + pct + ')';
  },

  // Что сравнивать на шкале: число или «попал»
  num(v) { return Array.isArray(v) ? v[0] : v; },

  ourName(rec) { return ((rec.snapshot && rec.snapshot.name) || '').trim() || I18N.t('ourTeam'); },

  // rec: один матч. recs (необязательно): несколько матчей, тогда среднее за игру
  buildMatchup(rec, recs) {
    const list = recs || [rec];
    const n = list.length;
    const events = [].concat(...list.map(r => r.events));
    const us = this.calc(events, 'us');
    const opp = this.calc(events, 'opp');
    const sec = mk('div', 'mt' + (recs ? ' mt--avg' : ''));
    sec.append(mk('div', 'mt__title', I18N.t('mtTitle')),
            mk('div', 'mt__sub' + (recs ? '' : ' mt__sub--hint'), recs ? I18N.t('mhAvgSub', { n: n }) : I18N.t('mtSub')));

    const names = mk('div', 'mt__names');
    names.append(mk('span', 'mt__name--us', this.ourName(rec)), mk('span', 'mt__name--opp', Home.oppOf(rec)));
    sec.appendChild(names);

    this.ROWS.forEach(r => {
      const a = r.get(us);
      const b = r.usOnly ? null : r.get(opp);
      const row = mk('div', 'mt__row');
      row.appendChild(mk('div', 'mt__label', I18N.t(r.key)));

      const bar = mk('div', 'mt__bar');
      if (b !== null && this.num(a) + this.num(b) > 0) {
        const sa = mk('span', 'mt__seg mt__seg--us');
        const sb = mk('span', 'mt__seg mt__seg--opp');
        sa.style.flexGrow = this.num(a);
        sb.style.flexGrow = this.num(b);
        bar.append(sa, sb);
      }
      const line = mk('div', 'mt__line');
      line.append(
        mk('span', 'mt__val mt__val--us', this.fmt(a, n)),
        bar,
        mk('span', 'mt__val mt__val--opp', b === null ? '-' : this.fmt(b, n))
      );
      row.appendChild(line);
      sec.appendChild(row);
    });
    return sec;
  },

  // ---------- Разбивка по периодам ----------
  periodList(rec) {
    let max = Math.max(Game.config.regularPeriods, rec.period || 1);
    rec.events.forEach(e => { if (e.period > max) max = e.period; });
    const list = [];
    for (let p = 1; p <= max; p++) list.push(p);
    return list;
  },

  periodLabel(p) {
    const reg = Game.config.regularPeriods;
    if (p <= reg) return I18N.t('periodLetter') + p;
    return I18N.t('periodOT') + (p - reg > 1 ? p - reg : '');
  },

  // Игроки, которые были в матче (по номеру)
  players(rec) {
    const ids = new Set(rec.startLineup);
    rec.events.forEach(e => {
      if (e.type === 'sub') { ids.add(e.inId); ids.add(e.outId); }
      else if (e.team === 'us' && e.playerId != null) ids.add(e.playerId);
    });
    return rec.snapshot.players.filter(p => ids.has(p.id)).sort((a, b) => {
      const x = parseInt(a.num, 10), y = parseInt(b.num, 10);
      if (isNaN(x) || isNaN(y)) return String(a.num).localeCompare(String(b.num));
      return x - y;
    });
  },

  pickMetric(onPick) {
    const grid = mk('div', 'metric-list');
    this.METRICS.forEach(m => {
      const b = mk('button', 'btn' + (m.id === this.metric ? ' btn--active' : ''), I18N.t(m.key));
      b.addEventListener('click', () => { this.metric = m.id; Modal.close(); onPick(); });
      grid.appendChild(b);
    });
    Modal.open([mk('div', 'modal__title', I18N.t('pickMetric')), grid]);
  },

  buildBreakdown(rec) {
    if (this.recId !== rec.id) { this.recId = rec.id; this.metric = 'pts'; this.expanded = false; }
    const m = this.METRICS.find(x => x.id === this.metric) || this.METRICS[0];
    const periods = this.periodList(rec);
    const sec = mk('div', 'mt');
    const redo = () => sec.replaceWith(this.buildBreakdown(rec));
    sec.append(mk('div', 'mt__title', I18N.t('qtTitle')), mk('div', 'mt__sub mt__sub--hint', I18N.t('qtSub')));

    const table = mk('table', 'stats__table');
    const hr = mk('tr');
    hr.appendChild(mk('th', 'stats__player', ''));
    periods.forEach(p => hr.appendChild(mk('th', '', this.periodLabel(p))));
    const hm = mk('th', 'mt__metric', I18N.t(m.key));
    hm.addEventListener('click', () => this.pickMetric(redo));
    hr.appendChild(hm);
    table.appendChild(mk('thead')).appendChild(hr);

    const body = mk('tbody');
    const addRow = (label, cls, team, pid, onTap) => {
      const tr = mk('tr', cls);
      const nameCell = mk('td', 'stats__player');
      if (typeof label === 'string') nameCell.textContent = label; else nameCell.appendChild(label);
      tr.appendChild(nameCell);
      const val = (events) => (m.usOnly && team === 'opp') ? '-' : this.fmt(m.get(this.calc(events, team, pid)));
      periods.forEach(p => tr.appendChild(mk('td', '', val(rec.events.filter(e => e.period === p)))));
      tr.appendChild(mk('td', 'mt__total', val(rec.events)));
      if (onTap) {
        tr.classList.add('stats__row--tap');
        tr.addEventListener('click', onTap);
      }
      body.appendChild(tr);
    };

    addRow(Icon.text(this.expanded ? 'chevron-down' : 'chevron-right', this.ourName(rec)), '', 'us', null, () => { this.expanded = !this.expanded; redo(); });
    if (this.expanded) {
      this.players(rec).forEach(p => addRow('#' + p.num + ' ' + Team.shortName(p), 'mt__subrow', 'us', p.id, null));
    }
    addRow(Home.oppOf(rec), '', 'opp', null, null);

    table.appendChild(body);
    Stats.dimZeros(table);
    const wrap = mk('div', 'mt__table');
    wrap.appendChild(table);
    sec.appendChild(wrap);
    return sec;
  }
};
