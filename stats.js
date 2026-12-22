/* =====================================================
   СТАТИСТИКА: считается только из журнала Game.events.
   MIN и +/-: по стартовой пятёрке и событиям sub.
   ===================================================== */

const Stats = {
  // Строки по игрокам для идущей (или открытой) игры
  compute() {
    Game.sync();
    return this.computeFrom({
      events: Game.events, startLineup: Game.startLineup, roster: Game.roster,
      period: Game.period, clockMs: Game.clockMs, players: Team.pool()
    });
  },

  // То же по любому матчу. src: { events, startLineup, roster, period, clockMs, players }
  // players: состав (для порядка по номеру и заявки, если она пустая)
  computeFrom(src) {
    const nowT = Game.elapsedMs(src.period, src.clockMs);
    const rows = {};
    const get = (id) => rows[id] || (rows[id] = {
      id: id, min: 0, pm: 0, since: null, pts: 0,
      m1: 0, a1: 0, m2: 0, a2: 0, m3: 0, a3: 0,
      dreb: 0, oreb: 0, ast: 0, potential: 0, stl: 0, blk: 0, to: 0, foul: 0
    });

    const court = new Set(src.startLineup);
    court.forEach(id => { get(id).since = 0; });

    // Вся заявка в таблице, даже если игрок не выходил на площадку
    const roster = (src.roster && src.roster.length) ? src.roster : src.players.map(p => p.id);
    roster.forEach(id => get(id));

    src.events.forEach(e => {
      const t = Game.elapsedMs(e.period, e.clockMs);

      if (e.type === 'sub') {
        const o = get(e.outId);
        if (o.since !== null) { o.min += Math.max(0, t - o.since); o.since = null; }
        court.delete(e.outId);
        court.add(e.inId);
        get(e.inId).since = t;
        return;
      }

      if (e.type === 'shot') {
        if (e.made) {
          const d = e.team === 'us' ? e.pts : -e.pts;
          court.forEach(id => { get(id).pm += d; });
        }
        if (e.team === 'us' && e.playerId !== null) {
          const r = get(e.playerId);
          r['a' + e.pts]++;
          if (e.made) { r['m' + e.pts]++; r.pts += e.pts; }
        }
        return;
      }

      if (e.team !== 'us' || e.playerId === null) return;
      const r = get(e.playerId);
      if (e.type === 'rebound') r[e.kind === 'off' ? 'oreb' : 'dreb']++;
      else if (e.type === 'assist') r.ast++;
      else if (e.type === 'potential') r.potential++;      
      else if (e.type === 'steal') r.stl++;
      else if (e.type === 'block') r.blk++;
      else if (e.type === 'turnover') r.to++;
      else if (e.type === 'foul') r.foul++;
    });

    court.forEach(id => {
      const r = get(id);
      if (r.since !== null) r.min += Math.max(0, nowT - r.since);
    });

    const list = Object.keys(rows).map(k => rows[k]);
    const order = src.players.slice().sort((a, b) => {
      const x = parseInt(a.num, 10), y = parseInt(b.num, 10);
      if (isNaN(x) || isNaN(y)) return String(a.num).localeCompare(String(b.num));
      return x - y;
    }).map(p => p.id);
    list.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return list;
  },

  // Броски 2pt/3pt. scope: { team: 'us' | 'opp', playerId? }. Команда проверяется первой.
  shotList(scope) {
    return Game.events.filter(e => {
      if (e.type !== 'shot') return false;
      if (e.team !== scope.team) return false;
      if (e.pts === 1) return false;
      if (scope.team === 'us' && scope.playerId != null && e.playerId !== scope.playerId) return false;
      return true;
    });
  },

  // Попал-всего по 2pt и 3pt для списка
  shotSummary(list) {
    const s = { 2: { m: 0, a: 0 }, 3: { m: 0, a: 0 } };
    list.forEach(e => { s[e.pts].a++; if (e.made) s[e.pts].m++; });
    return s;
  },

  // Процент попаданий: число, а если бросков не было, null
  pct(m, a) { return a ? Math.round(m / a * 100) : null; },
  fmtPct(m, a) { return a ? Math.round(m / a * 100) + '%' : '-'; },

  // Подборы всего
  reb(r) { return r.dreb + r.oreb; },

  // Эффективность: очки + подборы + передачи + перехваты + блоки
  // − промахи с игры − промахи со штрафных − потери
  eff(r) {
    return r.pts + this.reb(r) + r.ast + r.stl + r.blk
      - ((r.a2 + r.a3) - (r.m2 + r.m3)) - (r.a1 - r.m1) - r.to;
  },

  // Нули и прочерки в таблице: тусклый цвет (класс stats__zero)
  dimZeros(table) {
    const zero = /^(0|0[.,]0)(-(0|0[.,]0))?$|^-$|^0:00$/;
    table.querySelectorAll('tbody td:not(.stats__player)').forEach(td => {
      if (zero.test(td.textContent.trim())) td.classList.add('stats__zero');
    });
  },

  // 125000 -> "2:05"
  fmtMin(ms) {
    const total = Math.round(ms / 1000);
    const s = total % 60;
    return Math.floor(total / 60) + ':' + (s < 10 ? '0' : '') + s;
  },

  // Сортировка таблицы: тап по шапке столбца. 1-й тап: от большего к меньшему,
  // 2-й: от меньшего к большему, 3-й: как было (по номеру игрока).
  sort: { key: null, dir: 0 },

  // Столбцы таблицы. v: что сравнивать при сортировке (у игрока сортировки нет;
  // по броскам сравниваем число попаданий)
  columns() {
    return [
      { key: 'player', cls: 'stats__player' },
      { key: 'min',  label: I18N.t('stMin'),  v: r => r.min },
      { key: 'pts',  label: I18N.t('stPts'),  v: r => r.pts },
      { key: 'm1',   label: '1pt',            v: r => r.m1 },
      { key: 'p1',   label: '%',              v: r => Stats.pct(r.m1, r.a1) },
      { key: 'm2',   label: '2pt',            v: r => r.m2 },
      { key: 'p2',   label: '%',              v: r => Stats.pct(r.m2, r.a2) },
      { key: 'm3',   label: '3pt',            v: r => r.m3 },
      { key: 'p3',   label: '%',              v: r => Stats.pct(r.m3, r.a3) },
      { key: 'dreb', label: I18N.t('stDreb'), v: r => r.dreb },
      { key: 'oreb', label: I18N.t('stOreb'), v: r => r.oreb },
      { key: 'reb',  label: I18N.t('stReb'),  v: r => Stats.reb(r) },
      { key: 'ast',  label: I18N.t('stAst'),  v: r => r.ast },
      { key: 'stl',  label: I18N.t('stStl'),  v: r => r.stl },
      { key: 'blk',  label: I18N.t('stBlk'),  v: r => r.blk },
      { key: 'to',   label: I18N.t('stTo'),   v: r => r.to },
      { key: 'foul', label: I18N.t('stFoul'), v: r => r.foul },
      { key: 'pm',   label: I18N.t('stPm'),   v: r => r.pm },
      { key: 'eff',  label: I18N.t('stEff'),  v: r => Stats.eff(r) }
    ];
  },

  // Готовая таблица (узел для вставки на экран). keepSort: перерисовка после тапа
  buildTable(onPlayer, keepSort) {
    if (!keepSort) this.sort = { key: null, dir: 0 };
    const rows = this.compute();
    const starters = new Set(Game.startLineup);
    const cols = this.columns();

    const sc = cols.find(c => c.key === this.sort.key);
    if (sc && sc.v && this.sort.dir) {
      const d = this.sort.dir;
      rows.sort((a, b) => {                              // порядок равных не меняется
        const x = sc.v(a), y = sc.v(b);
        if (x === null || y === null) return (x === null ? 1 : 0) - (y === null ? 1 : 0);   // без бросков всегда внизу
        return d * (x - y);
      });
    }

    const wrap = mk('div', 'stats');
    const table = mk('table', 'stats__table');

    const tap = (c) => {
      const s = this.sort;
      if (s.key !== c.key) this.sort = { key: c.key, dir: -1 };
      else if (s.dir === -1) this.sort = { key: c.key, dir: 1 };
      else this.sort = { key: null, dir: 0 };
      const next = this.buildTable(onPlayer, true);
      const l = wrap.scrollLeft, t = wrap.scrollTop;
      wrap.replaceWith(next);
      next.scrollLeft = l;
      next.scrollTop = t;
    };

    const hr = mk('tr');
    cols.forEach(c => {
      const th = mk('th', c.cls || '', c.label || '');
      if (c.v) {
        th.classList.add('stats__sortable');
        if (this.sort.key === c.key) {
          th.classList.add('stats__sorted');
          th.appendChild(Icon.el(this.sort.dir === -1 ? 'arrow-down' : 'arrow-up'));
        }
        th.addEventListener('click', () => tap(c));
      }
      hr.appendChild(th);
    });
    table.appendChild(mk('thead')).appendChild(hr);

    const body = mk('tbody');
    const tot = { pts: 0, m1: 0, a1: 0, m2: 0, a2: 0, m3: 0, a3: 0, dreb: 0, oreb: 0, ast: 0, stl: 0, blk: 0, to: 0, foul: 0 };

    const addRow = (name, r, cls, isTotal, starter) => {
      const tr = mk('tr', cls);
      tr.appendChild(mk('td', 'stats__player' + (starter ? ' stats__starter' : ''), name));
      tr.appendChild(mk('td', '', isTotal ? '' : this.fmtMin(r.min)));
      tr.appendChild(mk('td', '', r.pts));
      tr.appendChild(mk('td', '', r.m1 + '-' + r.a1));
      tr.appendChild(mk('td', 'stats__pct', this.fmtPct(r.m1, r.a1)));
      tr.appendChild(mk('td', '', r.m2 + '-' + r.a2));
      tr.appendChild(mk('td', 'stats__pct', this.fmtPct(r.m2, r.a2)));
      tr.appendChild(mk('td', '', r.m3 + '-' + r.a3));
      tr.appendChild(mk('td', 'stats__pct', this.fmtPct(r.m3, r.a3)));
      ['dreb', 'oreb'].forEach(k => tr.appendChild(mk('td', '', r[k])));
      tr.appendChild(mk('td', '', this.reb(r)));
      ['ast', 'stl', 'blk', 'to', 'foul'].forEach(k => tr.appendChild(mk('td', '', r[k])));
      if (isTotal) {
        tr.appendChild(mk('td', '', ''));
      } else {
        const pmCls = r.pm > 0 ? 'stats__pos' : (r.pm < 0 ? 'stats__neg' : '');
        tr.appendChild(mk('td', pmCls, (r.pm > 0 ? '+' : '') + r.pm));
      }
      tr.appendChild(mk('td', '', this.eff(r)));
      body.appendChild(tr);
      return tr;
    };

    rows.forEach(r => {
      Object.keys(tot).forEach(k => { tot[k] += r[k]; });
      const p = Team.player(r.id);
      const tr = addRow(p ? '#' + p.num + ' ' + Team.shortName(p) : '?', r, '', false, starters.has(r.id));
      if (onPlayer) {
        tr.classList.add('stats__row--tap');
        tr.addEventListener('click', () => onPlayer(r.id));
      }
    });
    addRow(I18N.t('statsTotal'), tot, 'stats__total', true, false);

    table.appendChild(body);
    this.dimZeros(table);
    wrap.appendChild(table);
    return wrap;
  }
};
