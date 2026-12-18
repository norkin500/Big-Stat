/* =====================================================
   ЖУРНАЛ МАТЧА (полный экран) и ИЗМЕНЕНИЕ СОБЫТИЯ.
   Журнал: список событий, фильтр по периоду. Тап по событию
   открывает экран «Изменить статистику» с двумя барабанами:
   слева кто (соперник или игрок), справа что (действие).
   «Сохранить» сразу записывает в матч, счёт и статистика
   пересчитаются сами из журнала. Замены не меняются.
   ===================================================== */

const Journal = {
  rec: null,        // копия матча
  filter: 0,        // 0 = все периоды, иначе номер периода
  top: 0,           // прокрутка списка (чтобы вернуться на то же место)
  edit: null,       // изменяемое событие: { id, team, playerId, act, start }

  // Действия правого барабана
  ACTIONS: [
    { type: 'shot', pts: 1, made: true },
    { type: 'shot', pts: 1, made: false },
    { type: 'shot', pts: 2, made: true },
    { type: 'shot', pts: 2, made: false },
    { type: 'shot', pts: 3, made: true },
    { type: 'shot', pts: 3, made: false },
    { type: 'rebound', kind: 'off', key: 'actOreb' },
    { type: 'rebound', kind: 'def', key: 'actDreb' },
    { type: 'turnover', key: 'actTo' },
    { type: 'steal', key: 'actStl', usOnly: true },
    { type: 'assist', key: 'actAst', usOnly: true },
    { type: 'potential', key: 'actPotential', usOnly: true },    
    { type: 'block', key: 'actBlk', usOnly: true },
    { type: 'foul', key: 'actFoul' }
  ],

  // Начать работу с матчем (вызывается из сводки)
  begin(rec) {
    this.rec = JSON.parse(JSON.stringify(rec));
    this.filter = 0;
    this.top = 0;
    this.edit = null;
  },

  // Игроки заявки по номеру
  players() {
    const r = this.rec;
    const ids = (r.roster && r.roster.length) ? r.roster : r.snapshot.players.map(p => p.id);
    return r.snapshot.players.filter(p => ids.includes(p.id)).sort((a, b) => {
      const x = parseInt(a.num, 10), y = parseInt(b.num, 10);
      if (isNaN(x) || isNaN(y)) return String(a.num).localeCompare(String(b.num));
      return x - y;
    });
  },

  pname(id) {
    const p = this.rec.snapshot.players.find(x => x.id === id);
    return p ? '#' + p.num + ' ' + Team.shortName(p) : '?';
  },

  who(e) { return e.team === 'us' ? this.pname(e.playerId) : Home.oppOf(this.rec); },

  actLabel(key) { return I18N.t(key).replace('\n', ' '); },

  actionLabel(a) {
    if (a.type === 'shot') return a.pts + 'pt ' + I18N.t(a.made ? 'logMade' : 'logMiss');
    return this.actLabel(a.key);
  },

  actionIndex(e) {
    return this.ACTIONS.findIndex(a => a.type === e.type &&
      (e.type !== 'shot' || (a.pts === e.pts && a.made === !!e.made)) &&
      (e.type !== 'rebound' || a.kind === e.kind));
  },

  // Название события в списке (null для замены)
  title(e) {
    const i = this.actionIndex(e);
    return i >= 0 ? this.actionLabel(this.ACTIONS[i]) : null;
  },

  // Счёт после каждого забитого: { id: 'us-opp' }
  scores() {
    const out = {};
    let us = 0, opp = 0;
    this.rec.events.forEach(e => {
      if (e.type === 'shot' && e.made) {
        if (e.team === 'us') us += e.pts; else opp += e.pts;
        out[e.id] = us + '-' + opp;
      }
    });
    return out;
  },

  // После правки броска: связанный ассист или потенциальный ассист подстраивается
  // (попал: ассист, мимо: потенциальный ассист) или удаляется, если связь больше невозможна
  relink(shot) {
    const ok = shot.type === 'shot' && shot.team === 'us' && (shot.pts === 2 || shot.pts === 3) && shot.playerId != null;
    this.rec.events = this.rec.events.filter(x => {
      if (x.shotId !== shot.id) return true;
      if (!ok || x.playerId === shot.playerId) return false;
      x.type = shot.made ? 'assist' : 'potential';
      return true;
    });
  },

  // Записать журнал в матч на телефоне
  persist() {
    const stored = Games.get(this.rec.id);
    if (!stored) return;
    stored.events = JSON.parse(JSON.stringify(this.rec.events));
    Games.put(stored);
  },

  // ---------- Список событий ----------
  build() {
    if (!this.rec) { Home.view = 'games'; return Home.buildGames(); }
    const w = mk('div', 'menu');
    w.appendChild(Home.head(I18N.t('journal'), () => Home.show('match', Home.id, Home.gid), null));

    const filters = mk('div', 'btn-row jr-filters');
    const periods = Matchup.periodList(this.rec);
    [[0, I18N.t('mapAll')]].concat(periods.map(p => [p, Matchup.periodLabel(p)])).forEach(([f, text]) => {
      const b = mk('button', 'btn btn--sm' + (this.filter === f ? ' btn--active' : ''), text);
      b.addEventListener('click', () => { this.filter = f; this.top = 0; Home.render(); });
      filters.appendChild(b);
    });

    const list = mk('div', 'jr-list');
    list.append(mk('p', 'hint', I18N.t('jrHint')), filters);
    const scores = this.scores();
    const shown = this.rec.events.filter(e => !this.filter || e.period === this.filter).slice().reverse();
    if (!shown.length) list.appendChild(mk('p', 'hint', I18N.t('jrEmpty')));
    shown.forEach(e => list.appendChild(this.item(e, scores)));
    list.addEventListener('scroll', () => { if (list.isConnected) this.top = list.scrollTop; });
    w.appendChild(list);
    requestAnimationFrame(() => { list.scrollTop = this.top; });
    return w;
  },

  item(e, scores) {
    const box = mk('div', 'jr-item');
    const time = Matchup.periodLabel(e.period) + ' ' + Game.formatClock(e.clockMs);

    if (e.type === 'sub') {
      const row = mk('div', 'jr-row jr-row--static');
      const main = mk('div', 'jr-main');
      const swap = mk('div');
      swap.append(Icon.text('arrow-down', this.pname(e.outId)), Icon.text('arrow-up', this.pname(e.inId)));
      main.append(mk('div', 'jr-head', I18N.t('logSub')), swap);
      row.append(mk('span', 'jr-time', time), main);
      box.appendChild(row);
      return box;
    }

    const title = this.title(e);
    if (!title) return box;
    const row = mk('button', 'jr-row');
    const main = mk('div', 'jr-main');
    const cls = e.type === 'shot' ? (e.made ? ' jr-head--hit' : ' jr-head--miss') : '';
    main.append(mk('div', 'jr-head' + cls, title), mk('div', '', this.who(e)));
    row.append(mk('span', 'jr-time', time), main, mk('span', 'jr-score', scores[e.id] || ''));
    row.addEventListener('click', () => this.startEdit(e));
    box.appendChild(row);
    return box;
  },

  // ---------- Изменить статистику (два барабана) ----------
  startEdit(e) {
    const ed = { id: e.id, team: e.team, playerId: e.playerId, act: this.actionIndex(e) };
    ed.start = this.editKey(ed);
    this.edit = ed;
    Home.show('jredit', Home.id, Home.gid);
  },

  editKey(ed) { return ed.team + '|' + ed.playerId + '|' + ed.act; },

  // У соперника нет перехватов, ассистов и блоков
  valid() {
    const ed = this.edit;
    return !(ed.team === 'opp' && this.ACTIONS[ed.act].usOnly);
  },

  closeEdit(ask) {
    if (ask && this.editKey(this.edit) !== this.edit.start && !confirm(I18N.t('jrLeaveConfirm'))) return;
    this.edit = null;
    Home.show('journal', Home.id, Home.gid);
  },

  saveEdit() {
    const ed = this.edit;
    const e = this.rec.events.find(x => x.id === ed.id);
    if (e && this.valid()) {
      const a = this.ACTIONS[ed.act];
      if (this.editKey(ed) !== ed.start) { delete e.shotId; delete e.by; }   // правка связанного ассиста: связь снимается      
      e.team = ed.team;
      e.playerId = ed.team === 'us' ? ed.playerId : null;
      e.type = a.type;
      if (a.type === 'shot') {
        e.pts = a.pts;
        e.made = a.made;
        if (e.x === undefined) { e.x = null; e.y = null; }   // точки на карте нет
        delete e.kind;
      } else {
        delete e.pts; delete e.made; delete e.x; delete e.y;
        if (a.kind) e.kind = a.kind; else delete e.kind;
      }
      this.relink(e);      
      this.persist();
    }
    this.closeEdit(false);
  },

  deleteEdit() {
    if (!confirm(I18N.t('jrDeleteConfirm'))) return;
    const id = this.edit.id;
    const i = this.rec.events.findIndex(x => x.id === id);
    if (i >= 0) this.rec.events.splice(i, 1);
    this.rec.events = this.rec.events.filter(x => x.shotId !== id);   // ассисты, связанные с удалённым броском
    this.persist();
    this.closeEdit(false);
  },

  buildEdit() {
    const ed = this.edit;
    const e = (ed && this.rec) ? this.rec.events.find(x => x.id === ed.id) : null;
    if (!e) { Home.view = 'journal'; return this.build(); }

    // Игроки слева (плюс игрок события, если его нет в заявке)
    const people = this.players();
    if (e.team === 'us' && e.playerId != null && !people.some(p => p.id === e.playerId)) {
      const p = this.rec.snapshot.players.find(x => x.id === e.playerId);
      if (p) people.push(p);
    }

    const w = mk('div', 'menu');
    const head = mk('div', 'menu__head');
    const close = Icon.btn('btn btn--fixed', 'close');
    close.addEventListener('click', () => this.closeEdit(true));
    const del = Icon.btn('btn btn--fixed', 'trash');
    del.addEventListener('click', () => this.deleteEdit());
    const save = mk('button', 'btn btn--primary', I18N.t('save'));
    save.addEventListener('click', () => this.saveEdit());
    const right = mk('div', 'jr-head-right');
    right.append(del, save);
    head.append(close, mk('div', 'menu__title', I18N.t('jrEditTitle')), right);
    w.appendChild(head);

    const info = mk('div', 'jr-edit-info');
    const note = mk('span', 'jr-edit-note', I18N.t('jrOppNoAction'));
    info.append(mk('span', '', Matchup.periodLabel(e.period) + ' ' + Game.formatClock(e.clockMs)), note);
    w.appendChild(info);

    const sync = () => { const ok = this.valid(); note.hidden = ok; save.disabled = !ok; };
    sync();

    const whoItems = [Home.oppOf(this.rec)].concat(people.map(p => '#' + p.num + ' ' + Team.shortName(p)));
    const whoIndex = ed.team === 'opp' ? 0 : people.findIndex(p => p.id === ed.playerId) + 1;
    const whoWheel = Wheel.create(whoItems, whoIndex, i => {
      if (i === 0) { ed.team = 'opp'; ed.playerId = null; }
      else { ed.team = 'us'; ed.playerId = people[i - 1].id; }
      sync();
    });
    const actWheel = Wheel.create(this.ACTIONS.map(a => this.actionLabel(a)), ed.act, i => {
      ed.act = i;
      sync();
    });

    const wheels = mk('div', 'jr-wheels');
    wheels.append(whoWheel, actWheel);
    w.appendChild(wheels);
    return w;
  }
};
