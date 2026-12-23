/* =====================================================
   ЭКРАН ИГРЫ: кнопки, табло, лента действий,
   цепочка «действие -> игрок -> точка на корте».
   Данные игры лежат в game.js, состав в team.js.
   ===================================================== */

const GameUI = {
  r: {},          // ссылки на элементы экрана
  acts: [],       // кнопки действий справа (пока выключены)
  flow: null,     // текущее действие: { pts, made, team, playerId }

  // Простые действия справа. opp: нужна ли карточка соперника
  ACTIONS: [
    { key: 'actDreb', type: 'rebound', kind: 'def', opp: true },
    { key: 'actOreb', type: 'rebound', kind: 'off', opp: true },
    { key: 'actTo',   type: 'turnover', opp: true },
    { key: 'actStl',  type: 'steal',    opp: true },
    { key: 'actPass', type: 'pass',     opp: true },
    { key: 'actBlk',  type: 'block',    opp: true }
  ],
  FOUL: { key: 'actFoul', type: 'foul', opp: true },
  subOut: null,   // кто выбран на выход в окне замены

  build() {
    const root = document.getElementById('screenGame');
    root.innerHTML = '';
    const g = mk('div', 'g');

    // ----- Слева: броски и инструменты -----
    const left = mk('div', 'g__left');
    const shots = mk('div', 'shots');
    [[2, true], [2, false], [3, true], [3, false], [1, true], [1, false]].forEach(([pts, made]) => {
      const b = mk('button', 'round ' + (made ? 'round--hit' : 'round--miss'), pts + 'pt');
      b.addEventListener('click', () => this.startFlow(pts, made));
      shots.appendChild(b);
    });
    const toolsL = mk('div', 'btn-row');
    const menu = Icon.btn('btn', 'menu');
    menu.addEventListener('click', () => this.openMenu());
    const undo = Icon.btn('btn', 'undo');
    undo.addEventListener('click', () => Game.undo());
    toolsL.append(menu, undo);
    left.append(shots, toolsL);

    // ----- По центру: табло, лента, время -----
    const center = mk('div', 'g__center');
    const board = mk('div', 'board');
    const rowUs = mk('div', 'board__row');
    const rowOpp = mk('div', 'board__row');
    this.r.ourName = mk('span', 'board__name');
    this.r.foulsUs = mk('span', 'board__fouls');
    this.r.scoreUs = mk('span', 'board__score', '0');
    this.r.oppName = mk('span', 'board__name');
    this.r.foulsOpp = mk('span', 'board__fouls');
    this.r.scoreOpp = mk('span', 'board__score', '0');
    rowUs.append(this.r.ourName, this.r.foulsUs, this.r.scoreUs);
    rowOpp.append(this.r.oppName, this.r.foulsOpp, this.r.scoreOpp);
    board.append(rowUs, rowOpp);

    this.r.log = mk('div', 'log');

    const clockRow = mk('div', 'clock-row');
    this.r.q = mk('button', 'btn btn--fixed');
    this.r.q.addEventListener('click', () => this.nextPeriod());
    // Поверх времени невидимый переключатель iPhone: от касания идёт лёгкий щелчок
    this.r.clock = mk('label', 'clock');
    this.r.clockText = mk('span');
    const tick = mk('input', 'clock__tick');
    tick.type = 'checkbox';
    tick.setAttribute('switch', '');
    tick.addEventListener('change', () => Game.toggle());
    this.r.clock.append(this.r.clockText, tick);
    const edit = Icon.btn('btn btn--fixed', 'edit');
    edit.addEventListener('click', () => this.editClock());
    clockRow.append(this.r.q, this.r.clock, edit);
    center.append(board, this.r.log, clockRow);

    // ----- Справа: действия -----
    const right = mk('div', 'g__right');
    const acts = mk('div', 'acts');
    this.ACTIONS.forEach(a => {
      const b = mk('button', 'round');
      b.addEventListener('click', () => this.startAction(a));
      this.acts.push({ el: b, key: a.key });
      acts.appendChild(b);
    });
    const toolsR = mk('div', 'btn-row');
    const subBtn = mk('button', 'btn btn--pill');
    subBtn.addEventListener('click', () => this.openSub());
    this.acts.push({ el: subBtn, key: 'actSub' });
    const foulBtn = mk('button', 'btn btn--pill');
    foulBtn.addEventListener('click', () => this.startAction(this.FOUL));
    this.acts.push({ el: foulBtn, key: 'actFoul' });
    toolsR.append(subBtn, foulBtn);
    right.append(acts, toolsR);

    g.append(left, center, right);
    root.appendChild(g);
    this.r.undo = undo;

    Game.onChange = () => this.render();

    // Табло времени обновляется 10 раз в секунду
    setInterval(() => {
      if (!this.isActive()) return;
      const was = Game.running;
      Game.sync();
      if (was && !Game.running) Game.changed();
      else this.renderClock();
    }, 100);
  },

  isActive() {
    return document.getElementById('screenGame').classList.contains('screen--active');
  },

  // ---------- Отрисовка ----------
  render() {
    if (!this.isActive()) return;
    const r = this.r;
    r.ourName.textContent = Team.ourName();
    r.oppName.textContent = Team.oppDisplay();
    const sc = Game.score();
    r.scoreUs.textContent = sc.us;
    r.scoreOpp.textContent = sc.opp;
        const fu = Game.teamFouls('us');
    const fo = Game.teamFouls('opp');
    r.foulsUs.textContent = I18N.t('foulsShort', { n: fu });
    r.foulsOpp.textContent = I18N.t('foulsShort', { n: fo });
    r.foulsUs.classList.toggle('board__fouls--bonus', fu >= Game.config.foulLimit);
    r.foulsOpp.classList.toggle('board__fouls--bonus', fo >= Game.config.foulLimit);

    const regular = Game.period <= Game.config.regularPeriods;
    r.q.textContent = regular ? I18N.t('periodLetter') + Game.period : I18N.t('periodOT');
    r.q.disabled = !regular;

    this.acts.forEach(a => { a.el.textContent = I18N.t(a.key); });
    r.undo.disabled = Game.events.length === 0 && !Game.pendingPass;
    this.renderClock();
    this.renderLog();
  },

  renderClock() {
    this.r.clockText.textContent = Game.formatClock(Game.clockMs);
    this.r.clock.classList.toggle('timer--running', Game.running);
  },

  // Последние действия, новые сверху
  renderLog() {
    const log = this.r.log;
    log.innerHTML = '';
    if (Game.pendingPass) {                          // пас ждёт броска
      const pp = Team.player(Game.pendingPass.playerId);
      const wait = mk('div', 'log__item log__item--pending');
      wait.append(mk('div', 'log__head', this.actLabel('actPass')),
        mk('div', '', pp ? '#' + pp.num + ' ' + Team.shortName(pp) : ''),
        mk('div', 'log__dim', I18N.t('passWait')));
      log.appendChild(wait);
    }    
    const ev = Game.events;
    for (let i = ev.length - 1; i >= Math.max(0, ev.length - 8); i--) {
      log.appendChild(this.logItem(ev, i));
    }
  },

  logItem(ev, i) {
    const e = ev[i];
    const item = mk('div', 'log__item');
    if (e.type === 'sub') {
      const o = Team.player(e.outId);
      const n = Team.player(e.inId);
      item.appendChild(mk('div', 'log__head', I18N.t('logSub')));
      const outRow = mk('div');
      outRow.appendChild(Icon.text('arrow-down', o ? '#' + o.num + ' ' + Team.shortName(o) : ''));
      const inRow = mk('div');
      inRow.appendChild(Icon.text('arrow-up', n ? '#' + n.num + ' ' + Team.shortName(n) : ''));
      item.append(outRow, inRow);
      return item;
    }
    if (e.type !== 'shot') {
      let key = null;
      if (e.type === 'rebound') key = e.kind === 'off' ? 'actOreb' : 'actDreb';
      else key = { turnover: 'actTo', steal: 'actStl', assist: 'actAst', potential: 'actPotential', block: 'actBlk', foul: 'actFoul' }[e.type];
      if (!key) return item;
      item.appendChild(mk('div', 'log__head', this.actLabel(key)));
      if (e.team === 'us') {
        const p = Team.player(e.playerId);
        item.appendChild(mk('div', '', p ? '#' + p.num + ' ' + Team.shortName(p) : ''));
      } else {
        item.appendChild(mk('div', '', Team.oppDisplay()));
      }
      return item;
    }

    const res = I18N.t(e.made ? 'logMade' : 'logMiss');
    item.appendChild(mk('div', 'log__head ' + (e.made ? 'log__head--hit' : 'log__head--miss'), e.pts + 'pt ' + res));

    if (e.team === 'us') {
      const p = Team.player(e.playerId);
      item.appendChild(mk('div', '', p ? '#' + p.num + ' ' + Team.shortName(p) : ''));
      // Очки игрока и попадания этого типа бросков на момент события
      let pts = 0, m = 0, a = 0;
      for (let j = 0; j <= i; j++) {
        const s = ev[j];
        if (s.type === 'shot' && s.team === 'us' && s.playerId === e.playerId) {
          if (s.made) pts += s.pts;
          if (s.pts === e.pts) { a++; if (s.made) m++; }
        }
      }
      item.appendChild(mk('div', 'log__dim', I18N.t('logPlayerStat', { pts: pts, m: m, a: a, k: e.pts })));
    } else {
      item.appendChild(mk('div', '', Team.oppDisplay()));
    }
    return item;
  },

  // ---------- Время и период ----------
  editClock() {
    if (Game.running) Game.toggle();
    const text = prompt(I18N.t('clockPrompt'), Game.formatClock(Game.clockMs));
    if (text === null) return;
    const ms = Game.parseClock(text);
    if (ms === null) { alert(I18N.t('clockInvalid')); return; }
    Game.setClock(ms);
  },

  nextPeriod() {
    if (Game.period > Game.config.regularPeriods) return;
    const n = Game.period + 1;
    const msg = n <= Game.config.regularPeriods
      ? I18N.t('nextPeriodConfirm', { n: n })
      : I18N.t('overtimeConfirm');
    if (confirm(msg)) Game.setPeriod(n);
  },

  // ---------- Меню ----------
  openMenu() {
    const stats = mk('button', 'btn', I18N.t('statsTitle'));
    stats.addEventListener('click', () => { Modal.close(); this.openStats(); });
    const toMenu = mk('button', 'btn', I18N.t('toMenu'));
    toMenu.addEventListener('click', () => {
      Modal.close();
      Game.leave();
      App.showHome();
    });
    const finish = mk('button', 'btn btn--danger', I18N.t('finishGame'));
    finish.addEventListener('click', () => {
      if (!confirm(I18N.t('finishConfirm'))) return;
      Modal.close();
      Game.finish();
      App.showHome();
    });

    const close = mk('button', 'btn', I18N.t('close'));
    close.addEventListener('click', () => Modal.close());
    Modal.open([stats, toMenu, finish, close]);
  },

  // ---------- Цепочка: действие -> игрок -> точка ----------
  startFlow(pts, made) {
    Game.sync();                                     // время запоминается в момент нажатия кнопки
    this.flow = { pts: pts, made: made, team: null, playerId: null, done: false, clockMs: Math.round(Game.clockMs) };
    this.showPlayers();
  },

  showOverlay(node) {
    const o = document.getElementById('overlay');
    o.innerHTML = '';
    o.appendChild(node);
    o.hidden = false;
  },

  closeFlow() {
    const o = document.getElementById('overlay');
    o.hidden = true;
    o.innerHTML = '';
    this.flow = null;
  },

  // Шаг 1: карточки игроков на площадке + карточка соперника
  showPlayers() {
    const f = this.flow;
    const res = I18N.t(f.made ? 'logMade' : 'logMiss');
    const box = mk('div', 'flow');
    box.appendChild(mk('div', 'flow__title', I18N.t('pickPlayer', { action: f.pts + 'pt ' + res })));

    const cards = mk('div', 'cards');
    Game.onCourt.forEach(id => {
      const p = Team.player(id);
      if (!p) return;
      const c = mk('button', 'card');
      c.appendChild(mk('span', 'card__num', '#' + p.num));
      c.appendChild(mk('span', 'card__name', ((p.first || '') + '\n' + (p.last || '')).trim()));
      c.addEventListener('click', () => this.pickShooter('us', id));
      cards.appendChild(c);
    });
    const opp = mk('button', 'card card--opp');
    opp.appendChild(mk('span', 'card__name', Team.oppDisplay()));
    opp.addEventListener('click', () => this.pickShooter('opp', null));
    cards.appendChild(opp);

    const cancel = mk('button', 'btn flow__cancel', I18N.t('cancel'));
    cancel.addEventListener('click', () => this.closeFlow());
    box.append(cards, cancel);
    this.showOverlay(box);
  },

  pickShooter(team, id) {
    const f = this.flow;
    f.team = team;
    f.playerId = id;
    if (f.pts === 1) this.record(null);     // штрафной: корт не нужен
    else this.showCourt();
  },

  // Шаг 2: корт на весь экран
  showCourt() {
    const f = this.flow;
    const box = mk('div', 'flow flow--court ' + (f.made ? 'flow--hit' : 'flow--miss'));
    const side = mk('div', 'flow__side');
    side.appendChild(mk('div', 'flow__title', I18N.t('pickSpot')));
    const skip = mk('button', 'btn', I18N.t('skipSpot'));
    skip.addEventListener('click', () => this.record(null));
    const cancel = mk('button', 'btn', I18N.t('cancel'));
    cancel.addEventListener('click', () => this.closeFlow());
    side.append(skip, cancel);

    const courtBox = mk('div', 'court-box');
    box.append(side, courtBox);
    this.showOverlay(box);
    Court.mount(courtBox, (p) => {
      if (f.done) return;
      f.done = true;
      Court.showDot(p);
      setTimeout(() => this.record(p), 150);
    });
  },

  // ---------- Статистика и карта бросков ----------
  openStats() {
    this.flow = { stats: true };
    const box = mk('div', 'flow flow--stats');
    const head = mk('div', 'stats__head');
    head.appendChild(mk('div', 'flow__title', I18N.t('statsTitle')));
    const bMap = mk('button', 'btn btn--auto', I18N.t('mapTitle'));
    bMap.addEventListener('click', () => this.openMap({ team: 'us' }));
    const close = Icon.btn('btn btn--fixed', 'close');
    close.addEventListener('click', () => this.closeFlow());
    head.append(bMap, close);
    // название колонки заголовка идёт первым
    box.append(head, mk('p', 'hint', I18N.t('statsHint')),
      Stats.buildTable(id => this.openMap({ team: 'us', playerId: id })));
    this.showOverlay(box);
  },

  openMap(scope) {
    this.mapState = { scope: scope, filter: 0 };   // filter: 0 = все, 2, 3
    this.renderMap();
  },

  renderMap() {
    const m = this.mapState;
    const sc = m.scope;
    const isOpp = sc.team === 'opp';
    const isPlayer = !isOpp && sc.playerId != null;

    let label;
    if (isOpp) label = Team.oppDisplay();
    else if (isPlayer) {
      const p = Team.player(sc.playerId);
      label = p ? '#' + p.num + ' ' + Team.shortName(p) : '?';
    } else label = Team.ourName();

    const side = mk('div', 'flow__side');
    side.appendChild(mk('div', 'map__label' + (isOpp ? ' map__label--opp' : ''), label));

    const modes = mk('div', 'btn-row');
    const bTeam = mk('button', 'btn btn--sm' + (!isOpp && !isPlayer ? ' btn--active' : ''), I18N.t('mapTeam'));
    bTeam.addEventListener('click', () => { m.scope = { team: 'us' }; this.renderMap(); });
    const bOpp = mk('button', 'btn btn--sm' + (isOpp ? ' btn--active' : ''), I18N.t('mapOpp'));
    bOpp.addEventListener('click', () => { m.scope = { team: 'opp' }; this.renderMap(); });
    modes.append(bTeam, bOpp);

    const filters = mk('div', 'btn-row');
    [[0, I18N.t('mapAll')], [2, '2pt'], [3, '3pt']].forEach(([f, text]) => {
      const b = mk('button', 'btn btn--sm' + (m.filter === f ? ' btn--active' : ''), text);
      b.addEventListener('click', () => { m.filter = f; this.renderMap(); });
      filters.appendChild(b);
    });

    const all = Stats.shotList(sc);
    const list = m.filter ? all.filter(e => e.pts === m.filter) : all;
    const sum = Stats.shotSummary(list);
    const parts = [];
    [2, 3].forEach(k => {
      if (m.filter && m.filter !== k) return;
      parts.push(I18N.t('mapSummary', { k: k, m: sum[k].m, a: sum[k].a }));
    });

    const back = mk('button', 'btn btn--sm', I18N.t('back'));
    back.addEventListener('click', () => this.openStats());

    side.append(modes, filters, mk('div', 'map__summary', parts.join('  ·  ')), back);

    const box = mk('div', 'flow flow--court flow--map');
    const courtBox = mk('div', 'court-box');
    box.append(side, courtBox);
    this.showOverlay(box);
    Court.mount(courtBox, null);
    Court.showShots(list);
  },

  // ---------- Простые действия и замена ----------
  actLabel(key) {
    return I18N.t(key).replace('\n', ' ');
  },

  playerCard(p, extra) {
    const c = mk('button', 'card' + (extra || ''));
    c.appendChild(mk('span', 'card__num', '#' + p.num));
    c.appendChild(mk('span', 'card__name', ((p.first || '') + '\n' + (p.last || '')).trim()));
    return c;
  },

  // Действие -> карточка игрока (и соперника, если opp) -> запись
  startAction(a) {
    this.flow = { action: a };
    const box = mk('div', 'flow');
    box.appendChild(mk('div', 'flow__title', I18N.t('pickPlayer', { action: this.actLabel(a.key) })));
    const cards = mk('div', 'cards');
    Game.onCourt.forEach(id => {
      const p = Team.player(id);
      if (!p) return;
      const c = this.playerCard(p);
      c.addEventListener('click', () => this.recordAction(a, 'us', id));
      cards.appendChild(c);
    });
    if (a.opp) {
      const opp = mk('button', 'card card--opp');
      const nm = Team.oppDisplay();
      opp.appendChild(mk('span', 'card__name', a.type === 'pass' ? this.actLabel('actAst') + '\n' + nm : nm));   // у соперника «пас» это сразу ассист
      opp.addEventListener('click', () => this.recordAction(a, 'opp', null));
      cards.appendChild(opp);
    }
    const cancel = mk('button', 'btn flow__cancel', I18N.t('cancel'));
    cancel.addEventListener('click', () => this.closeFlow());
    box.append(cards, cancel);
    this.showOverlay(box);
  },

  recordAction(a, team, id) {
    if (a.type === 'pass' && team === 'opp') {       // ассист соперника: сразу в журнал, без связи с броском
      Game.addEvent('assist', { team: 'opp', playerId: null });
      this.closeFlow();
      return;
    }
    if (a.type === 'pass') {                         // пас: ассист или потенциальный ассист решает бросок
      Game.pass(id);
      this.closeFlow();
      return;
    }
    const data = { team: team, playerId: id };
    if (a.kind) data.kind = a.kind;
    Game.addEvent(a.type, data);
    this.closeFlow();
  },

  // Замена: слева площадка, справа скамейка, «Готово» закрывает
  openSub() {
    this.subOut = null;
    this.flow = { sub: true };
    this.renderSub();
  },

  renderSub() {
    const box = mk('div', 'flow flow--sub');

    const colCourt = mk('div', 'flow__col');
    colCourt.appendChild(mk('div', 'flow__title', I18N.t('subOut')));
    const cardsCourt = mk('div', 'cards');
    Game.onCourt.forEach(id => {
      const p = Team.player(id);
      if (!p) return;
      const c = this.playerCard(p, ' card--small' + (id === this.subOut ? ' card--selected' : ''));
      c.addEventListener('click', () => {
        this.subOut = (this.subOut === id) ? null : id;
        this.renderSub();
      });
      cardsCourt.appendChild(c);
    });
    colCourt.appendChild(cardsCourt);

    const colBench = mk('div', 'flow__col');
    colBench.appendChild(mk('div', 'flow__title', I18N.t('subIn')));
    const cardsBench = mk('div', 'cards');
    Team.sorted().filter(p => Game.roster.includes(p.id) && !Game.onCourt.includes(p.id)).forEach(p => {
      const c = this.playerCard(p, ' card--small');
      c.addEventListener('click', () => {
        if (this.subOut === null) return;
        Game.substitute(this.subOut, p.id);
        this.subOut = null;
        this.renderSub();
      });
      cardsBench.appendChild(c);
    });
    colBench.appendChild(cardsBench);

    const colDone = mk('div', 'flow__col flow__col--narrow');
    const done = mk('button', 'btn', I18N.t('done'));
    done.addEventListener('click', () => this.closeFlow());
    colDone.appendChild(done);

    box.append(colCourt, colBench, colDone);
    this.showOverlay(box);
  },

  // Записать бросок в журнал
  record(p) {
    const f = this.flow;
    if (!f) return;
    Game.addEvent('shot', {
      clockMs: f.clockMs,
      team: f.team,
      playerId: f.playerId,
      pts: f.pts,
      made: f.made,
      x: p ? Math.round(p.x * 10000) / 10000 : null,
      y: p ? Math.round(p.y * 10000) / 10000 : null
    });
    this.closeFlow();
  }
};
