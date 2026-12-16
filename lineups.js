/* =====================================================
   РЕЙТИНГ СОЧЕТАНИЙ (шаг 7б): пятёрки на площадке за все
   завершённые матчи команды. Сочетание = ровно 5 игроков
   (определяются по id). Считается из журнала так же, как
   MIN и +/- в Stats.computeFrom: пятёрка меняется на каждом
   событии sub, всё между заменами относится к текущей пятёрке.
   У пятёрки считаем: время вместе, очки за и против (+/-),
   наши подборы, передачи, перехваты, блоки, потери, фолы и
   эффективность (та же формула, что у игрока: Stats.eff).
   Экран: простой список «фамилии в одну строку, время, показатель».
   Кнопки: Фильтр (показатель), Игрок, Время вместе, порядок
   сортировки, «Всего / За 10 мин».
   ===================================================== */

const Lineups = {
  MIN_OPTIONS: [0, 1, 2, 3, 5, 7, 10, 15],   // варианты «время вместе от N минут» (0: любое)
  DEFAULT_MIN: 3,                            // по умолчанию: от 3 минут
  PER_MS: 10 * 60 * 1000,                    // «за 10 минут»
  LOW_MS: 60 * 1000,                         // меньше минуты вместе: «мало времени» (в режиме «За 10 мин»)

  // Показатели. get(r): значение для пятёрки. low: меньшее значение лучше
  METRICS: [
    { id: 'pm',   key: 'stPm',          get: r => r.pf - r.pa, signed: true },
    { id: 'eff',  key: 'stEff',         get: r => Lineups.eff(r) },
    { id: 'pf',   key: 'lnPtsFor',      get: r => r.pf },
    { id: 'pa',   key: 'lnPtsAgainst',  get: r => r.pa, low: true },
    { id: 'reb',  key: 'tReb',          get: r => r.oreb + r.dreb },
    { id: 'ast',  key: 'tAst',          get: r => r.ast },
    { id: 'stl',  key: 'tStl',          get: r => r.stl },
    { id: 'blk',  key: 'tBlk',          get: r => r.blk },
    { id: 'to',   key: 'tTo',           get: r => r.to, low: true },
    { id: 'foul', key: 'tFoul',         get: r => r.foul, low: true }
  ],

  data: null,          // { teamId, games, info, rows }
  metric: 'pm',
  dir: -1,             // -1: от большего к меньшему, 1: от меньшего к большему
  minMin: 3,           // время вместе от N минут
  playerId: null,      // null: все игроки
  per10: true,         // true: значения за 10 минут, false: суммы

  // Открыть экран (из «Сезон»)
  open(teamId) {
    this.metric = 'pm';
    this.dir = -1;
    this.minMin = this.DEFAULT_MIN;
    this.playerId = null;
    this.per10 = true;
    this.data = this.collect(teamId);
    Home.show('lineups', teamId);
  },

  zero() {
    return { ms: 0, pf: 0, pa: 0, m1: 0, a1: 0, m2: 0, a2: 0, m3: 0, a3: 0,
      dreb: 0, oreb: 0, ast: 0, stl: 0, blk: 0, to: 0, foul: 0 };
  },

  // Эффективность пятёрки: формула игрока (очки пятёрки = очки её игроков)
  eff(r) { return Stats.eff(Object.assign({ pts: r.pf }, r)); },

  metricDef() { return this.METRICS.find(m => m.id === this.metric) || this.METRICS[0]; },

  // ---------- Расчёт ----------
  collect(teamId) {
    const team = Team.list.find(t => t.id === teamId);
    const games = Games.byTeam(teamId).filter(r => r.status === 'done');
    const info = {};
    const map = {};
    games.slice().reverse().forEach(rec => {            // от старых к новым
      rec.snapshot.players.forEach(p => { info[p.id] = p; });
      this.addGame(rec, map);
    });
    if (team) team.players.forEach(p => { info[p.id] = p; });
    return { teamId: teamId, games: games.length, info: info, rows: Object.keys(map).map(k => map[k]) };
  },

  // Один матч: идём по журналу, пятёрка меняется на каждой замене
  addGame(rec, map) {
    const get = (ids) => {
      const sorted = ids.slice().sort((a, b) => a - b);
      const key = sorted.join('-');
      return map[key] || (map[key] = Object.assign({ key: key, ids: sorted }, this.zero()));
    };
    const court = new Set(rec.startLineup);
    const five = () => (court.size === 5 ? get(Array.from(court)) : null);
    let cur = five();
    let since = 0;

    rec.events.forEach(e => {
      if (e.type === 'sub') {
        const t = Game.elapsedMs(e.period, e.clockMs);
        if (cur) cur.ms += Math.max(0, t - since);
        since = t;
        court.delete(e.outId);
        court.add(e.inId);
        cur = five();
        return;
      }
      if (!cur) return;

      if (e.type === 'shot') {
        if (e.made) { if (e.team === 'us') cur.pf += e.pts; else cur.pa += e.pts; }
        if (e.team === 'us') {
          cur['a' + e.pts]++;
          if (e.made) cur['m' + e.pts]++;
        }
        return;
      }
      if (e.team !== 'us') return;
      if (e.type === 'rebound') cur[e.kind === 'off' ? 'oreb' : 'dreb']++;
      else if (e.type === 'assist') cur.ast++;
      else if (e.type === 'steal') cur.stl++;
      else if (e.type === 'block') cur.blk++;
      else if (e.type === 'turnover') cur.to++;
      else if (e.type === 'foul') cur.foul++;
    });

    if (cur) cur.ms += Math.max(0, Game.elapsedMs(rec.period, rec.clockMs) - since);
  },

  // ---------- Значения и подписи ----------
  val(r, m) { return this.per10 ? m.get(r) * this.PER_MS / r.ms : m.get(r); },

  isPos(x) { return this.per10 ? x >= 0.05 : x > 0; },
  isNeg(x) { return this.per10 ? x <= -0.05 : x < 0; },

  fmt(x, m) {
    const s = this.per10 ? Season.loc(x, 1) : String(x);
    return (m.signed && this.isPos(x) ? '+' : '') + s;
  },

  surname(p) {
    if (!p) return '?';
    return (p.last || '').trim() || (p.first || '').trim() || ('#' + p.num);
  },

  namesText(r) {
    const list = r.ids.map(id => this.data.info[id]).sort((a, b) => Season.byNum(a || {}, b || {}));
    const count = {};
    list.forEach(p => { const k = this.surname(p).toLowerCase(); count[k] = (count[k] || 0) + 1; });
    // одинаковые фамилии в одной пятёрке: с инициалом
    return list.map(p => (p && count[this.surname(p).toLowerCase()] > 1) ? Team.shortName(p) : this.surname(p)).join(', ');
  },

  minLabel(n) { return n ? I18N.t('lnMinFrom', { n: n }) : I18N.t('lnMinAny'); },

  playerLabel(p) { return '#' + p.num + ' ' + Team.shortName(p); },

  // Игроки, которые есть хотя бы в одной пятёрке
  players() {
    const ids = new Set();
    this.data.rows.forEach(r => r.ids.forEach(id => ids.add(id)));
    return Array.from(ids).map(id => this.data.info[id]).filter(Boolean).sort((a, b) => Season.byNum(a, b));
  },

  // ---------- Окна выбора ----------
  pick(title, items, onPick) {
    const grid = mk('div', 'metric-list');
    items.forEach(it => {
      const b = mk('button', 'btn' + (it.on ? ' btn--active' : ''), it.text);
      b.addEventListener('click', () => { Modal.close(); onPick(it.value); Home.render(); });
      grid.appendChild(b);
    });
    Modal.open([mk('div', 'modal__title', title), grid]);
  },

  pickMetric() {
    this.pick(I18N.t('pickMetric'),
      this.METRICS.map(m => ({ value: m.id, text: I18N.t(m.key), on: m.id === this.metric })),
      id => {
        this.metric = id;
        this.dir = this.metricDef().low ? 1 : -1;     // сначала лучшие
      });
  },

  pickPlayer() {
    const items = [{ value: null, text: I18N.t('mapAll'), on: this.playerId === null }]
      .concat(this.players().map(p => ({ value: p.id, text: this.playerLabel(p), on: p.id === this.playerId })));
    this.pick(I18N.t('smPickPlayer'), items, id => { this.playerId = id; });
  },

  pickMin() {
    this.pick(I18N.t('lnMinTitle'),
      this.MIN_OPTIONS.map(n => ({ value: n, text: this.minLabel(n), on: n === this.minMin })),
      n => { this.minMin = n; });
  },

    // ---------- Фильтр: значения по умолчанию ----------
  isDefault() {
    return this.metric === 'pm' && this.minMin === this.DEFAULT_MIN && this.playerId === null && this.per10;
  },

  reset() {
    this.metric = 'pm';
    this.dir = -1;
    this.minMin = this.DEFAULT_MIN;
    this.playerId = null;
    this.per10 = true;
    Home.render();
  },

  // Строка под шапкой: что сейчас выбрано
  captionText() {
    const p = this.playerId !== null ? this.data.info[this.playerId] : null;
    return [I18N.t(this.metricDef().key),
      I18N.t(this.per10 ? 'lnPer10' : 'seasonTotal'),
      this.minLabel(this.minMin),
      I18N.t('smPickPlayer') + ': ' + (p ? this.playerLabel(p) : I18N.t('mapAll'))].join('  ·  ');
  },

  // ---------- Экран «Рейтинг сочетаний» ----------
  build() {
    if (!this.data || this.data.teamId !== Home.id) this.data = this.collect(Home.id);
    const d = this.data;
    const w = mk('div', 'menu');

    // Справа: порядок и «Фильтр»
    const right = mk('div', 'jr-head-right');
    const sort = Icon.btn('btn btn--fixed', this.dir === -1 ? 'arrow-down' : 'arrow-up');
    sort.addEventListener('click', () => { this.dir = -this.dir; Home.render(); });
    const filter = mk('button', 'btn btn--sm ln-filter-btn');
    filter.appendChild(Icon.text('filter', I18N.t('lnFilter')));
    filter.addEventListener('click', () => Home.show('lnfilter', Home.id));
    right.append(sort, filter);

    w.appendChild(Home.head(I18N.t('seasonLineups'), () => Home.show('season', Home.id), d.games ? right : null));
    if (!d.games) {
      w.appendChild(mk('p', 'hint', I18N.t('seasonEmpty')));
      return w;
    }
    const m = this.metricDef();
    w.appendChild(mk('div', 'ln-caption', this.captionText()));

    // Список
    const minMs = this.minMin * 60000;
    const rows = d.rows.filter(r => r.ms > 0 && r.ms >= minMs &&
      (this.playerId === null || r.ids.includes(this.playerId)));
    rows.sort((a, b) => {
      const x = this.dir * (this.val(a, m) - this.val(b, m));
      return x || (b.ms - a.ms);                         // равные: у кого больше времени вместе
    });

    const list = mk('div', 'ln-list');
    if (!rows.length) list.appendChild(mk('p', 'hint', I18N.t('lnEmpty')));
    rows.forEach(r => {
      const x = this.val(r, m);
      const low = this.per10 && r.ms < this.LOW_MS;       // за 10 минут по малому времени: шум
      const row = mk('div', 'ln-row' + (low ? ' ln-row--low' : ''));
      const main = mk('div', 'ln-main');
      main.append(mk('div', 'ln-names', this.namesText(r)),
        mk('div', 'ln-sub', Stats.fmtMin(r.ms) + ' ' + I18N.t('lnTogether') + (low ? '  ·  ' + I18N.t('lnLow') : '')));
      let cls = 'ln-val';
      if (m.signed && this.isPos(x)) cls += ' stats__pos';
      else if (m.signed && this.isNeg(x)) cls += ' stats__neg';
      row.append(main, mk('div', cls, this.fmt(x, m)));
      list.appendChild(row);
    });
    w.appendChild(list);
    return w;
  },

  // ---------- Экран «Фильтр» ----------
  buildFilter() {
    if (!this.data || this.data.teamId !== Home.id) this.data = this.collect(Home.id);
    const w = mk('div', 'menu');
    const reset = mk('button', 'btn btn--sm', I18N.t('lnReset'));
    reset.disabled = this.isDefault();
    reset.addEventListener('click', () => this.reset());
    const right = mk('div', 'jr-head-right');
    right.appendChild(reset);
    w.appendChild(Home.head(I18N.t('lnFilter'), () => Home.show('lineups', Home.id), right));

    const p = this.playerId !== null ? this.data.info[this.playerId] : null;
    const list = mk('div', 'ln-filter');
    const row = (label, value, fn) => {
      const b = mk('button', 'ln-frow');
      b.append(mk('span', 'ln-frow__label', label), mk('span', 'ln-frow__value', value),
        Icon.span('ln-frow__arrow', 'chevron-right'));
      b.addEventListener('click', fn);
      list.appendChild(b);
    };
    row(I18N.t('pickMetric'), I18N.t(this.metricDef().key), () => this.pickMetric());
    row(I18N.t('smPickPlayer'), p ? this.playerLabel(p) : I18N.t('mapAll'), () => this.pickPlayer());
    row(I18N.t('lnMinTitle'), this.minLabel(this.minMin), () => this.pickMin());

    const vals = mk('div', 'ln-frow ln-frow--static');
    const seg = mk('div', 'seg');
    [[false, 'seasonTotal'], [true, 'lnPer10']].forEach(([v, key]) => {
      const b = mk('button', 'btn btn--sm' + (this.per10 === v ? ' btn--active' : ''), I18N.t(key));
      b.addEventListener('click', () => { this.per10 = v; Home.render(); });
      seg.appendChild(b);
    });
    vals.append(mk('span', 'ln-frow__label', I18N.t('lnRowValues')), seg);
    list.appendChild(vals);
    w.appendChild(list);
    return w;
  }
};
