/* =====================================================
   СЕЗОН: статистика игроков за все завершённые матчи команды.
   Таблица «В среднем» (на игру, где игрок выходил на площадку)
   или «Всего». Проценты всегда считаются от суммы бросков.
   Игроков различаем по id (не по номеру и не по имени): номер
   может переходить от одного игрока к другому, у игрока он
   может меняться. Игроки, которых уже нет в составе, остаются
   в таблице: их матчи сыграны (имя берётся из снимка матча).
   Каждый матч считает Stats.computeFrom по записи матча.
   Вид таблицы: те же классы, что у «Статистики игры».
   ===================================================== */

const Season = {
  mode: 'avg',                 // 'avg' | 'total'
  sort: { key: null, dir: 0 }, // как в Stats: 1 тап убыв., 2 возр., 3 как было
  data: null,                  // { teamId, games, rows }

  FIELDS: ['min', 'pm', 'pts', 'm1', 'a1', 'm2', 'a2', 'm3', 'a3', 'dreb', 'oreb', 'ast', 'potential', 'stl', 'blk', 'to', 'foul'],

  // Открыть таблицу сезона команды
  open(teamId) {
    this.mode = 'avg';
    this.sort = { key: null, dir: 0 };
    this.data = this.collect(teamId);
    Home.show('splayers', teamId);
  },

  zero() {
    const z = { gp: 0 };
    this.FIELDS.forEach(f => { z[f] = 0; });
    return z;
  },

  byNum(a, b) {
    const x = parseInt(a.num, 10), y = parseInt(b.num, 10);
    if (isNaN(x) || isNaN(y)) return String(a.num).localeCompare(String(b.num));
    return x - y;
  },

  // Суммы по игрокам за все завершённые матчи команды
  collect(teamId) {
    const team = Team.list.find(t => t.id === teamId);
    const games = Games.byTeam(teamId).filter(r => r.status === 'done');
    const acc = {};
    const info = {};
    if (team) team.players.forEach(p => { acc[p.id] = this.zero(); info[p.id] = p; });

    games.slice().reverse().forEach(rec => {           // от старых к новым
      rec.snapshot.players.forEach(p => { if (!info[p.id]) info[p.id] = p; else if (!team || !team.players.some(q => q.id === p.id)) info[p.id] = p; });
      Stats.computeFrom({
        events: rec.events, startLineup: rec.startLineup, roster: rec.roster,
        period: rec.period, clockMs: rec.clockMs, players: rec.snapshot.players
      }).forEach(r => {
        const a = acc[r.id] || (acc[r.id] = this.zero());
        const played = r.min > 0 || r.pts || r.a1 || r.a2 || r.a3 || r.dreb || r.oreb || r.ast || r.stl || r.blk || r.to || r.foul;
        if (played) a.gp++;
        this.FIELDS.forEach(f => { a[f] += r[f]; });
      });
    });

    const rows = Object.keys(acc).map(id => Object.assign({ id: Number(id), info: info[id] || { num: '', first: '', last: '?' } }, acc[id]));
    rows.sort((a, b) => this.byNum(a.info, b.info));
    return { teamId: teamId, games: games.length, rows: rows };
  },

  // ---------- Значения и подписи ----------
  loc(x, d) {
    const v = Math.abs(x) < 0.05 && d === 1 ? 0 : x;
    return v.toLocaleString(I18N.current, { minimumFractionDigits: d, maximumFractionDigits: d });
  },

  get(r, f) {
    if (f === 'reb') return r.dreb + r.oreb;
    if (f === 'eff') return Stats.eff(r);
    return r[f];
  },

  // Число для сравнения: среднее на игру или сумма (null: у игрока нет матчей)
  val(r, f) {
    if (this.mode === 'total') return this.get(r, f);
    return r.gp ? this.get(r, f) / r.gp : null;
  },

  cols() {
    const avg = this.mode === 'avg';
    const num = f => r => { const x = this.val(r, f); return x === null ? '-' : (avg ? this.loc(x, 1) : String(x)); };
    const shot = (m, a) => r => {
      const x = this.val(r, m), y = this.val(r, a);
      return x === null ? '-' : (avg ? this.loc(x, 1) + '-' + this.loc(y, 1) : x + '-' + y);
    };
    const pct = (m, a) => r => Stats.fmtPct(r[m], r[a]);
    const pctV = (m, a) => r => Stats.pct(r[m], r[a]);
    const signed = f => r => {
      const x = this.val(r, f);
      if (x === null) return '-';
      const s = avg ? this.loc(x, 1) : String(x);
      return (x > 0 ? '+' : '') + s;
    };
    const minutes = r => {
      const x = this.val(r, 'min');
      return x === null ? '-' : Stats.fmtMin(x);
    };
    const c = (key, label, v, f, opt) => Object.assign({ key: key, label: label, v: v, f: f }, opt || {});
    return [
      c('player', '', null, null, { cls: 'stats__player' }),
      c('gp',   I18N.t('seasonGp'), r => r.gp, r => String(r.gp)),
      c('min',  I18N.t('stMin'),   r => this.val(r, 'min'), minutes, { skipTeam: true }),
      c('pts',  I18N.t('stPts'),   r => this.val(r, 'pts'), num('pts')),
      c('m1',   '1pt', r => this.val(r, 'm1'), shot('m1', 'a1')),
      c('p1',   '%',   pctV('m1', 'a1'), pct('m1', 'a1'), { dim: true }),
      c('m2',   '2pt', r => this.val(r, 'm2'), shot('m2', 'a2')),
      c('p2',   '%',   pctV('m2', 'a2'), pct('m2', 'a2'), { dim: true }),
      c('m3',   '3pt', r => this.val(r, 'm3'), shot('m3', 'a3')),
      c('p3',   '%',   pctV('m3', 'a3'), pct('m3', 'a3'), { dim: true }),
      c('dreb', I18N.t('stDreb'), r => this.val(r, 'dreb'), num('dreb')),
      c('oreb', I18N.t('stOreb'), r => this.val(r, 'oreb'), num('oreb')),
      c('reb',  I18N.t('stReb'),  r => this.val(r, 'reb'),  num('reb')),
      c('ast',  I18N.t('stAst'),  r => this.val(r, 'ast'),  num('ast')),
      c('stl',  I18N.t('stStl'),  r => this.val(r, 'stl'),  num('stl')),
      c('blk',  I18N.t('stBlk'),  r => this.val(r, 'blk'),  num('blk')),
      c('to',   I18N.t('stTo'),   r => this.val(r, 'to'),   num('to')),
      c('foul', I18N.t('stFoul'), r => this.val(r, 'foul'), num('foul')),
      c('pm',   I18N.t('stPm'),   r => this.val(r, 'pm'),   signed('pm'), { skipTeam: true, pm: true }),
      c('eff',  I18N.t('stEff'),  r => this.val(r, 'eff'),  num('eff'))
    ];
  },

  // ---------- Таблица ----------
  buildTable() {
    const d = this.data;
    const cols = this.cols();
    const rows = d.rows.slice();

    const sc = cols.find(c => c.key === this.sort.key);
    if (sc && sc.v && this.sort.dir) {
      const dir = this.sort.dir;
      rows.sort((a, b) => {
        const x = sc.v(a), y = sc.v(b);
        if (x === null || y === null) return (x === null ? 1 : 0) - (y === null ? 1 : 0);   // без данных всегда внизу
        return dir * (x - y);
      });
    }

    const team = this.zero();
    team.gp = d.games;
    d.rows.forEach(r => this.FIELDS.forEach(f => { team[f] += r[f]; }));

    const wrap = mk('div', 'stats');
    const table = mk('table', 'stats__table');

    const tap = (c) => {
      const s = this.sort;
      if (s.key !== c.key) this.sort = { key: c.key, dir: -1 };
      else if (s.dir === -1) this.sort = { key: c.key, dir: 1 };
      else this.sort = { key: null, dir: 0 };
      this.redo(wrap);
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
    const addRow = (name, r, isTeam) => {
      const tr = mk('tr', isTeam ? 'stats__total' : '');
      tr.appendChild(mk('td', 'stats__player', name));
      cols.slice(1).forEach(c => {
        let cls = c.dim ? 'stats__pct' : '';
        let text = (isTeam && c.skipTeam) ? '' : c.f(r);
        if (c.pm && !isTeam) {
          const x = this.val(r, 'pm');
          if (x !== null && x > 0) cls = 'stats__pos'; else if (x !== null && x < 0) cls = 'stats__neg';
        }
        tr.appendChild(mk('td', cls, text));
      });
      body.appendChild(tr);
    };
    rows.forEach(r => addRow('#' + r.info.num + ' ' + Team.shortName(r.info), r, false));
    addRow(I18N.t('seasonTeam'), team, true);

    table.appendChild(body);
    Stats.dimZeros(table);
    wrap.appendChild(table);
    return wrap;
  },

  // Перерисовать таблицу на месте (прокрутка сохраняется)
  redo(wrap) {
    const next = this.buildTable();
    const l = wrap.scrollLeft, t = wrap.scrollTop;
    wrap.replaceWith(next);
    next.scrollLeft = l;
    next.scrollTop = t;
  },

  // ---------- Страница команды: рекорд, очки и средние за игру ----------
  buildTeamTiles(teamId) {
    const games = Games.byTeam(teamId).filter(r => r.status === 'done');
    const n = games.length;
    const box = mk('div', 'team-stats');
    if (!n) {
      box.appendChild(mk('p', 'hint', I18N.t('seasonEmpty')));
      return box;
    }
    let pf = 0, pa = 0;
    games.forEach(r => { const s = Games.score(r); pf += s.us; pa += s.opp; });
    const tile = (key, text) => {
      const t = mk('div', 'tile');
      t.append(mk('span', 'tile__value', text), mk('span', 'tile__label', I18N.t(key)));
      return t;
    };
    const grid = Summary.buildTiles([].concat(...games.map(r => r.events)), n);
    grid.prepend(
      tile('teamRecord', Games.record(teamId)),
      tile('venueHome', Games.record(teamId, 'home')),
      tile('venueAway', Games.record(teamId, 'away')),
      tile('teamPts', Matchup.fmt(pf, n)),
      tile('teamPtsOpp', Matchup.fmt(pa, n)));
    box.append(mk('p', 'hint', I18N.t('mhAvgSub', { n: n }) + '. ' + I18N.t('tilesHint')), grid);
    box.appendChild(Advanced.build(games, I18N.t('advOpps')));
    box.appendChild(Zones.section(teamId));    
    return box;
  },

  // ---------- Экран «Статистика игроков» ----------
  build() {
    if (!this.data || this.data.teamId !== Home.id) this.data = this.collect(Home.id);
    const w = mk('div', 'menu');

    const right = mk('div', 'jr-head-right seg');
    const body = mk('div', 'season-body');
    const paint = () => btns.forEach(([m, b]) => b.classList.toggle('btn--active', this.mode === m));
    const btns = [['avg', 'seasonAvg'], ['total', 'seasonTotal']].map(([m, key]) => {
      const b = mk('button', 'btn btn--sm', I18N.t(key));
      b.addEventListener('click', () => {
        this.mode = m;
        paint();
        const cur = body.querySelector('.stats');
        if (cur) this.redo(cur);
      });
      right.appendChild(b);
      return [m, b];
    });
    paint();

    w.appendChild(Home.head(I18N.t('seasonPlayers'), () => Home.show('season', Home.id), this.data.games ? right : null));
    if (!this.data.games) {
      w.appendChild(mk('p', 'hint', I18N.t('seasonEmpty')));
      return w;
    }
    body.appendChild(this.buildTable());
    w.appendChild(body);
    return w;
  }
};
