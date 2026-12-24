/* =====================================================
   ПРОФИЛЬ ИГРОКА (шаг 10а): открывается тапом по карточке
   в «Состав». Сверху: фото (вырезанный игрок стоит прямо на
   большом полупрозрачном логотипе команды, обычное фото в
   скруглённой рамке), команда, номер, имя. Ниже плитки
   статистики за сезон («В среднем» / «Всего») и карта бросков.
   Считается по завершённым матчам команды, как «Статистика
   игроков» (Season.collect): минуты и +/- совпадают с таблицей.
   Изменить игрока: карандаш в шапке.
   Вид только в theme.css (классы pf-*).
   ===================================================== */

const Profile = {
  mode: 'avg',       // 'avg' | 'total'
  filter: 0,         // карта бросков: 0 = все, 2, 3
  mapMode: 'dots',   // 'dots' точки | 'zones' зоны  
  playerId: null,

  // Открыть профиль (из «Состав»)
  open(teamId, playerId) {
    if (this.playerId !== playerId) { this.mode = 'avg'; this.filter = 0; this.playerId = playerId; }
    Home.show('profile', teamId, playerId);
  },

  // ---------- Данные ----------
  row(teamId, p) {
    const found = Season.collect(teamId).rows.find(r => r.id === p.id);
    return found || Object.assign({ id: p.id, info: p }, Season.zero());
  },

  // Броски игрока (2pt и 3pt) за все завершённые матчи команды
  shots(teamId, pid) {
    const list = [];
    Games.byTeam(teamId).filter(r => r.status === 'done').forEach(rec => {
      rec.events.forEach(e => {
        if (e.type === 'shot' && e.team === 'us' && e.playerId === pid && e.pts !== 1) list.push(e);
      });
    });
    return list;
  },

  // Матчи игрока, где он выходил на площадку: [{ rec, r }], новые сверху
  games(teamId, p) {
    const out = [];
    Games.byTeam(teamId).filter(r => r.status === 'done').forEach(rec => {
      const rows = Stats.computeFrom({
        events: rec.events, startLineup: rec.startLineup, roster: rec.roster,
        period: rec.period, clockMs: rec.clockMs, players: rec.snapshot.players
      });
      const r = rows.find(x => x.id === p.id);
      if (!r) return;
      const played = r.min > 0 || r.pts || r.a1 || r.a2 || r.a3 || r.dreb || r.oreb || r.ast || r.stl || r.blk || r.to || r.foul;
      if (played) out.push({ rec: rec, r: r });
    });
    return out;
  },

  shortDate(rec) {
    return new Date(rec.created).toLocaleDateString(I18N.current, { day: 'numeric', month: 'short' });
  },

  // «@Triglav» (в гостях) или «Triglav»
  oppTitle(rec) { return (rec.venue === 'away' ? '@' : '') + Home.oppOf(rec); },

  // ---------- Верх профиля ----------
  hero(team, p) {
    const hero = mk('div', 'pf-hero');
    const mark = Images.url('team:' + team.id);
    if (mark) {
      const m = mk('div', 'pf-hero__mark');
      m.style.backgroundImage = 'url("' + mark + '")';
      hero.appendChild(m);
    }
    const key = 'player:' + team.id + ':' + p.id;
    const photo = Images.url(key);
    if (photo) {
      const ph = mk('div', Images.isCutout(key) ? 'pf-hero__cut' : 'pf-hero__photo');
      ph.style.backgroundImage = 'url("' + photo + '")';
      hero.appendChild(ph);
    } else {
      hero.classList.add('pf-hero--nophoto');
    }
    const text = mk('div', 'pf-hero__text');
    text.appendChild(mk('div', 'pf-hero__meta', (team.name.trim() || I18N.t('ourTeam')) + '  ·  #' + p.num));
    [p.first, p.last].forEach(s => {
      const t = (s || '').trim();
      if (t) text.appendChild(mk('div', 'pf-hero__name', t.toUpperCase()));
    });
    hero.appendChild(text);
    return hero;
  },

  // ---------- Плитки ----------
  signed(x, avg) {
    const s = avg ? Season.loc(x, 1) : String(x);
    return (x > 0 ? '+' : '') + s;
  },

  buildTiles(r) {
    const avg = this.mode === 'avg';
    const n = avg ? r.gp : 1;
    const f = x => Matchup.fmt(x, n);
    const pct = (m, a) => Stats.fmtPct(m, a);
    const shot = (m, a) => ({ text: f(m) + '-' + f(a), alt: pct(m, a) });
    const fg = shot(r.m2 + r.m3, r.a2 + r.a3);
    const defs = [
      { key: 'pfGames', text: String(r.gp) },
      { key: 'pfMinutes', text: Stats.fmtMin(avg ? r.min / r.gp : r.min) },
      { key: 'mPts', text: f(r.pts) },
      Object.assign({ key: 'tFg' }, fg),
      Object.assign({ key: 't2p' }, shot(r.m2, r.a2)),
      Object.assign({ key: 'tTp' }, shot(r.m3, r.a3)),
      Object.assign({ key: 'tFt' }, shot(r.m1, r.a1)),
      { key: 'tReb', text: f(r.dreb + r.oreb) },
      { key: 'tAst', text: f(r.ast) },
      { key: 'pfPotential', text: f(r.potential) },      
      { key: 'tStl', text: f(r.stl) },
      { key: 'tBlk', text: f(r.blk) },
      { key: 'tTo', text: f(r.to) },
      { key: 'tFoul', text: f(r.foul) },
      { key: 'stPm', text: this.signed(avg ? r.pm / r.gp : r.pm, avg) },
      { key: 'stEff', text: f(Stats.eff(r)) }
    ];
    const grid = mk('div', 'tiles tiles--avg');      // один размер цифр в обоих режимах, плитки не прыгают
    defs.forEach(d => {
      const tile = mk(d.alt ? 'button' : 'div', 'tile' + (d.alt ? ' tile--tap' : ''));
      const val = mk('span', 'tile__value', d.text);
      tile.append(val, mk('span', 'tile__label', I18N.t(d.key)));
      if (d.alt) {
        let alt = false;
        tile.addEventListener('click', () => { alt = !alt; val.textContent = alt ? d.alt : d.text; });
      }
      grid.appendChild(tile);
    });
    return grid;
  },

  // ---------- Рекорды сезона ----------
  RECORDS: [
    { key: 'mPts', get: r => r.pts },
    { key: 'tReb', get: r => r.dreb + r.oreb },
    { key: 'tAst', get: r => r.ast },
    { key: 'tStl', get: r => r.stl },
    { key: 'tBlk', get: r => r.blk },
    { key: 'pfThrees', get: r => r.m3 },
    { key: 'stEff', get: r => Stats.eff(r) }
  ],

  buildRecords(games) {
    const grid = mk('div', 'tiles');
    this.RECORDS.forEach(d => {
      let best = null;
      games.forEach(g => {                       // новые сверху: при равенстве остаётся самый свежий матч
        const v = d.get(g.r);
        if (best === null || v > best.v) best = { v: v, rec: g.rec };
      });
      if (!best || best.v <= 0) return;
      const tile = mk('div', 'tile');
      tile.append(mk('span', 'tile__value', String(best.v)), mk('span', 'tile__label', I18N.t(d.key)),
        mk('span', 'pf-rec__sub', this.oppTitle(best.rec) + '  ·  ' + this.shortDate(best.rec)));
      grid.appendChild(tile);
    });
    if (!grid.children.length) return null;
    const sec = mk('div', 'mt');
    sec.append(mk('div', 'mt__title', I18N.t('pfRecords')), grid);
    return sec;
  },

  // ---------- Последние матчи против среднего за сезон ----------
  LAST_COLS: [
    { key: 'stMin', get: r => r.min, fmt: v => Stats.fmtMin(v), cmp: false },
    { key: 'stPts', get: r => r.pts },
    { key: 'stReb', get: r => r.dreb + r.oreb },
    { key: 'stAst', get: r => r.ast },
    { key: 'stStl', get: r => r.stl },
    { key: 'stBlk', get: r => r.blk },
    { key: 'stTo', get: r => r.to, low: true },
    { key: 'stFoul', get: r => r.foul, low: true },
    { key: 'stPm', get: r => r.pm, sign: true },
    { key: 'stEff', get: r => Stats.eff(r) }
  ],

  buildLast(games, season) {
    if (!games.length) return null;
    const last = games.slice(0, 5);
    const sec = mk('div', 'mt pf-last');
    sec.appendChild(mk('div', 'mt__title', I18N.t('pfLast')));

    const table = mk('table', 'stats__table');
    const hr = mk('tr');
    hr.appendChild(mk('th', 'stats__player', ''));
    this.LAST_COLS.forEach(c => hr.appendChild(mk('th', '', I18N.t(c.key))));
    table.appendChild(mk('thead')).appendChild(hr);

    const body = mk('tbody');
    const avgOf = c => c.get(season) / season.gp;
    const avg = mk('tr', 'pf-last__avg');                  // среднее за сезон: сверху, как эталон
    avg.appendChild(mk('td', 'stats__player', I18N.t('seasonAvg')));
    this.LAST_COLS.forEach(c => {
      const a = avgOf(c);
      avg.appendChild(mk('td', '', c.fmt ? c.fmt(a) : (c.sign && a > 0 ? '+' : '') + Season.loc(a, 1)));
    });
    body.appendChild(avg);
    last.forEach(g => {
      const tr = mk('tr');
      const s = Games.score(g.rec);
      const win = s.us > s.opp, loss = s.us < s.opp;
      const name = mk('td', 'stats__player');
      const cell = mk('div', 'pf-game');
      const sub = mk('div', 'pf-game__sub');
      sub.append(this.shortDate(g.rec) + '  ·  ',
        mk('span', win ? 'stats__pos' : (loss ? 'stats__neg' : ''), (win ? 'W ' : (loss ? 'L ' : '')) + s.us + '-' + s.opp));
      cell.append(mk('div', '', this.oppTitle(g.rec)), sub);
      name.appendChild(cell);
      tr.appendChild(name);
      this.LAST_COLS.forEach(c => {
        const v = c.get(g.r);
        let cls = '';
        if (c.sign) cls = v > 0 ? 'stats__pos' : (v < 0 ? 'stats__neg' : '');
        else if (c.cmp !== false) {
          const a = avgOf(c);
          if (v !== a) cls = ((v > a) !== !!c.low) ? 'stats__pos' : 'stats__neg';
        }
        tr.appendChild(mk('td', cls, c.fmt ? c.fmt(v) : (c.sign && v > 0 ? '+' : '') + v));
      });
      body.appendChild(tr);
    });

    table.appendChild(body);
    Stats.dimZeros(table);
    // Тусклый ноль остаётся тусклым, только если он не лучше и не хуже среднего
    table.querySelectorAll('td.stats__zero.stats__pos, td.stats__zero.stats__neg').forEach(td => td.classList.remove('stats__zero'));

    const wrap = mk('div', 'stats');
    wrap.appendChild(table);
    sec.appendChild(wrap);
    return sec;
  },

  // ---------- Карта бросков ----------
  summaryText(list) {
    const sum = Stats.shotSummary(list);
    const parts = [];
    [2, 3].forEach(k => {
      if (this.filter && this.filter !== k) return;
      parts.push(I18N.t('mapSummary', { k: k, m: sum[k].m, a: sum[k].a }));
    });
    return parts.join('  ·  ');
  },

  buildMap(teamId, pid) {
    const sec = mk('div', 'mt pf-map');
    const redo = () => sec.replaceWith(this.buildMap(teamId, pid));
    sec.appendChild(mk('div', 'mt__title', I18N.t('mapTitle')));

    const filters = mk('div', 'btn-row shotmap__filters');
    [[0, I18N.t('mapAll')], [2, '2pt'], [3, '3pt']].forEach(([f, text]) => {
      const b = mk('button', 'btn btn--sm' + (this.filter === f ? ' btn--active' : ''), text);
      b.addEventListener('click', () => { this.filter = f; redo(); });
      filters.appendChild(b);
    });
    sec.appendChild(filters);

    const modes = mk('div', 'btn-row shotmap__filters');
    [['dots', 'mapDots'], ['zones', 'mapZones'], ['heat', 'mapHeat']].forEach(([m, key]) => {
      const b = mk('button', 'btn btn--sm' + (this.mapMode === m ? ' btn--active' : ''), I18N.t(key));
      b.addEventListener('click', () => { this.mapMode = m; redo(); });
      modes.appendChild(b);
    });
    const bar = mk('div', 'shotmap__bar');
    bar.append(filters, modes);
    sec.appendChild(bar);

    const list = this.shots(teamId, pid).filter(e => !this.filter || e.pts === this.filter);
    const wrap = mk('div', 'pf-map__court');
    const box = mk('div', 'court-box');
    wrap.append(box, mk('div', 'map__summary', this.summaryText(list)));
    sec.appendChild(wrap);
    const court = Court.create(box);
    if (this.mapMode === 'zones') {
      Zones.draw(court, list, Zones.allShots(teamId));
      wrap.appendChild(Zones.legend());
    } else if (this.mapMode === 'heat') {
      Zones.heat(court, list);
      wrap.appendChild(Zones.heatLegend());
    } else {
      court.showShots(list, '--shotmap-mark-radius');
    }
    return sec;
  },

  // ---------- Экран ----------
  build() {
    const team = Team.list.find(t => t.id === Home.id);
    const p = team ? team.players.find(x => x.id === Home.gid) : null;
    if (!p) { Home.view = 'roster'; return Home.buildRoster(); }
    const teamId = team.id;
    const r = this.row(teamId, p);
    const w = mk('div', 'menu');

    // Шапка: назад, заголовок, справа «В среднем / Всего» и карандаш
    const right = mk('div', 'jr-head-right');
    if (r.gp) {
      const seg = mk('div', 'seg');
      const btns = [['avg', 'seasonAvg'], ['total', 'seasonTotal']].map(([m, key]) => {
        const b = mk('button', 'btn btn--sm', I18N.t(key));
        b.addEventListener('click', () => {
          this.mode = m;
          btns.forEach(([mm, bb]) => bb.classList.toggle('btn--active', this.mode === mm));
          const cur = w.querySelector('.pf-tiles .tiles');
          if (cur) cur.replaceWith(this.buildTiles(r));
        });
        seg.appendChild(b);
        return [m, b];
      });
      btns.forEach(([m, b]) => b.classList.toggle('btn--active', this.mode === m));
      right.appendChild(seg);
    }
    const edit = Icon.btn('btn btn--fixed', 'edit');
    edit.addEventListener('click', () => {
      Team.use(teamId);
      Home.startPlayerEdit(p, () => Home.show('profile', teamId, p.id));
    });
    if (r.gp) {
      const share = Icon.btn('btn btn--fixed', 'share');
      share.addEventListener('click', () => ProfilePdf.open(teamId, p));
      right.appendChild(share);
      right.appendChild(Compare.button(teamId, p));      
    }
    right.appendChild(edit);
    w.appendChild(Home.head(I18N.t('profile'), () => Home.show('roster', teamId), right));

    const body = mk('div', 'match pf');
    body.appendChild(this.hero(team, p));
    if (!r.gp) {
      body.appendChild(mk('p', 'hint', I18N.t('profileNoGames')));
    } else {
      const tiles = mk('div', 'pf-tiles');
      tiles.appendChild(this.buildTiles(r));
      const games = this.games(teamId, p);
      [tiles, PlayerAdv.buildAdvanced(teamId, p), PlayerAdv.buildOnOff(teamId, p), this.buildRecords(games), this.buildLast(games, r), this.buildMap(teamId, p.id)].forEach(n => { if (n) body.appendChild(n); });
    }
    w.appendChild(body);
    return w;
  }
};
