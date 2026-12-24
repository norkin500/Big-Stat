/* =====================================================
   СТАРТОВОЕ МЕНЮ: главное окно, список команд (карточки),
   состав команды, окно «Новая / изменить команду».
   Данные команд лежат в team.js.
   ===================================================== */

const Home = {
  view: 'home',     // home | teams | pick | roster
  id: null,         // id команды для roster

  show(view, id, gid) {
    if (view === 'roster' && this.view !== 'pedit') this.rosterTop = 0;
    this.view = view;
    this.id = id || null;
    this.gid = gid || null;
    if (view === 'match') {
      const rec = Games.get(this.gid);
      if (rec) Game.load(rec, true);      // просмотр: ничего не записывается
    } else if (Game.viewOnly) {
      Game.closeView();
    }
    App.showScreen('menu');
    this.render();
  },

  render() {
    const box = document.getElementById('screenMenu');
    box.innerHTML = '';
    let n;
    if (this.view === 'teams') n = this.buildTeams(false);
    else if (this.view === 'pick') n = this.buildTeams(true);
    else if (this.view === 'roster') n = this.buildRoster();
    else if (this.view === 'games') n = this.buildGames();
    else if (this.view === 'match') n = this.buildMatch();
    else if (this.view === 'gedit') n = this.buildGameEdit();
    else if (this.view === 'tedit') n = this.buildTeamEdit();
    else if (this.view === 'pedit') n = this.buildPlayerEdit();
    else if (this.view === 'profile') n = Profile.build();    
    else if (this.view === 'season') n = this.buildSeason();
    else if (this.view === 'splayers') n = Season.build();
    else if (this.view === 'lineups') n = Lineups.build();
    else if (this.view === 'lnfilter') n = Lineups.buildFilter();
    else if (this.view === 'mlist') n = Matchups.buildList();
    else if (this.view === 'mdetail') n = Matchups.buildDetail();
    else if (this.view === 'journal') n = Journal.build();
    else if (this.view === 'jredit') n = Journal.buildEdit();
    else if (this.view === 'settings') n = Backup.buildSettings();
    else if (this.view === 'compare') n = Compare.build();    
    else n = this.buildHome();
    box.appendChild(n);
    LeagueFilter.decorate(this.view, n);    
  },

  // Заголовок: назад, название, правая кнопка (или пустое место)
  head(title, onBack, right) {
    const h = mk('div', 'menu__head');
    const back = Icon.btn('btn btn--fixed', 'back');
    back.addEventListener('click', onBack);
    h.append(back, mk('div', 'menu__title', title), right || mk('span', 'menu__spacer'));
    return h;
  },

  // ---------- Главное окно ----------
  buildHome() {
    const w = mk('div', 'menu menu--home');
    const col = mk('div', 'menu__buttons');
    const bNew = mk('button', 'btn btn--big', I18N.t('newGame'));
    bNew.addEventListener('click', () => this.show('pick'));
    const bTeams = mk('button', 'btn btn--big', I18N.t('teams'));
    bTeams.addEventListener('click', () => this.show('teams'));
    const live = Games.lastLive();
    if (live) {
      const label = I18N.t('resumeGame', {
        a: live.snapshot.name.trim() || I18N.t('ourTeam'),
        b: (live.oppName || '').trim() || I18N.t('opponent')
      });
      const bRes = mk('button', 'btn btn--big btn--primary', label);
      bRes.addEventListener('click', () => App.resume(live.id));
      col.appendChild(bRes);
    }
    col.append(bNew, bTeams);
    w.appendChild(col);
    const lang = mk('button', 'btn btn--pill menu__lang');
    lang.appendChild(Icon.text('globe', I18N.current.toUpperCase()));
    lang.addEventListener('click', () => this.pickLang());
    w.appendChild(lang);
    const gear = mk('button', 'btn btn--pill menu__gear');
    gear.appendChild(Icon.el('settings'));
    gear.addEventListener('click', () => this.show('settings'));
    w.appendChild(gear);
    return w;
  },

  // Шторка выбора языка
  pickLang() {
    const list = mk('div', 'lang-list');
    I18N.languages.forEach(code => {
      const b = mk('button', 'btn' + (code === I18N.current ? ' btn--active' : ''), I18N.langNames[code]);
      b.addEventListener('click', () => { Modal.close(); I18N.setLang(code); });
      list.appendChild(b);
    });
    Modal.open([list], 'modal--sheet');
  },

  // ---------- Карточки команд (pick: выбор для новой игры) ----------
  buildTeams(pick) {
    const w = mk('div', 'menu');
    const plus = Icon.btn('btn btn--fixed', 'plus');
    plus.addEventListener('click', () => this.startTeamEdit(null));
    w.appendChild(this.head(I18N.t(pick ? 'pickTeam' : 'teams'), () => this.show('home'), plus));

    const row = mk('div', 'team-row');
    Team.list.forEach(t => row.appendChild(this.teamCard(t, pick)));
    if (!Team.list.length) w.appendChild(mk('p', 'hint', I18N.t('noTeams')));
    else w.appendChild(row);
    return w;
  },

  teamCard(t, pick) {
    const c = mk('div', 'team-card');
    const top = mk('div', 'team-card__top');
    const name = t.name.trim();
    top.appendChild(Images.apply(mk('div', 'team-card__logo', (name[0] || '?').toUpperCase()), 'team:' + t.id, 'logo'));

    const info = mk('div', 'team-card__info');
    info.appendChild(mk('div', 'team-card__name', name));
info.appendChild(mk('div', 'team-card__record', Games.record(t.id, null, true)));
    const sub = [t.league, t.season].filter(Boolean).join(' · ');
    if (sub) info.appendChild(mk('div', 'team-card__sub', sub));
    info.appendChild(mk('div', 'team-card__sub', I18N.t('playersCount', { n: t.players.length })));
    top.appendChild(info);

    if (pick) {
      c.classList.add('team-card--pick');
      c.appendChild(top);
      c.addEventListener('click', () => { Team.use(t.id); App.showSetup(); });
      return c;
    }

    const edit = Icon.btn('btn btn--fixed', 'edit');
    edit.addEventListener('click', () => this.startTeamEdit(t));
    top.appendChild(edit);

    const btns = mk('div', 'btn-row');
    const bRoster = mk('button', 'btn btn--pill', I18N.t('roster'));
    bRoster.addEventListener('click', () => this.show('roster', t.id));
    const bGames = mk('button', 'btn btn--pill', I18N.t('games'));
    bGames.addEventListener('click', () => this.show('games', t.id));
    const bSeason = mk('button', 'btn btn--pill', I18N.t('season'));
    bSeason.addEventListener('click', () => this.show('season', t.id));
    btns.append(bRoster, bGames, bSeason);

    c.append(top, btns);
    return c;
  },

  // ---------- Игры команды ----------
  oppOf(rec) { return (rec.oppName || '').trim() || I18N.t('opponent'); },

  // «@Соперник W 89-70» (@ = на выезде), для незавершённого: «идёт 12-10»
  gameTitle(r) {
    const t = mk('div', 'game-title');
    t.appendChild(mk('span', '', (r.venue === 'away' ? '@' : '') + this.oppOf(r)));
    const s = Games.score(r);
    const txt = s.us + '-' + s.opp;
    if (r.status === 'live') {
      t.appendChild(mk('span', 'game-title__live', I18N.t('live')));
      t.appendChild(mk('span', 'game-title__score--dim', txt));
    } else {
      const k = s.us > s.opp ? 'win' : (s.us < s.opp ? 'loss' : 'dim');
      const letter = k === 'win' ? I18N.t('winShort') + ' ' : (k === 'loss' ? I18N.t('lossShort') + ' ' : '');
      t.appendChild(mk('span', 'game-title__score--' + k, letter + txt));
    }
    return t;
  },

  gameRow(r) {
    const row = mk('button', 'game-row');
    row.appendChild(Images.oppLogo(r.oppName, false, this.oppOf(r)));
    const info = mk('div', 'game-row__info');
    info.append(this.gameTitle(r), mk('div', 'team-card__sub', Games.dateText(r)));
    row.append(info, Icon.span('game-row__arrow', 'chevron-right'));
    row.addEventListener('click', () => this.show('match', this.id, r.id));
    return row;
  },

  buildGames() {
    const t = Team.list.find(x => x.id === this.id);
    if (!t) return this.buildTeams(false);
    const w = mk('div', 'menu');
    w.appendChild(this.head(I18N.t('games'), () => this.show('teams'), null));
    const list = Games.byTeam(t.id);
    if (!list.length) {
      w.appendChild(mk('p', 'hint', I18N.t('noGames')));
      return w;
    }
    const box = mk('div', 'games');
    list.forEach(r => box.appendChild(this.gameRow(r)));
    w.appendChild(box);
    return w;
  },

  // ---------- Сводка матча ----------
  buildMatch() {
    const rec = Games.get(this.gid);
    if (!rec) { this.view = 'games'; return this.buildGames(); }
    const w = mk('div', 'menu');
    const del = Icon.btn('btn btn--fixed', 'trash');
    del.addEventListener('click', () => {
      if (!confirm(I18N.t('deleteGameConfirm'))) return;
      Games.remove(rec.id);
      this.show('games', this.id);
    });
    const editG = Icon.btn('btn btn--fixed', 'edit');
    editG.addEventListener('click', () => this.startGameEdit(rec));
    const shareG = Icon.btn('btn btn--fixed', 'share');
    shareG.addEventListener('click', () => Exporter.open(rec));
    const right = mk('div', 'jr-head-right');
    right.append(shareG, editG, del);
    w.appendChild(this.head(I18N.t('summary'), () => this.show('games', this.id), right));

    const body = mk('div', 'match');
    const top = mk('div', 'team-card__top');
    top.appendChild(Images.oppLogo(rec.oppName, true, this.oppOf(rec)));
    const info = mk('div', 'team-card__info');
    info.appendChild(this.gameTitle(rec));
    const btns = mk('div', 'btn-row');
    if (rec.status === 'live') {
      const go = mk('button', 'btn btn--pill btn--primary', I18N.t('continueGame'));
      go.addEventListener('click', () => App.resume(rec.id));
      btns.appendChild(go);
    }
    const st = mk('button', 'btn btn--pill', I18N.t('gameStats'));
    st.addEventListener('click', () => GameUI.openStats());
    const log = mk('button', 'btn btn--pill', I18N.t('journal'));
    log.addEventListener('click', () => { Journal.begin(rec); this.show('journal', this.id, rec.id); });
    btns.append(st, log);
    const dateLine = [Games.dateText(rec), (rec.league || '').trim()].filter(Boolean).join(' · ');
    info.append(btns, mk('div', 'team-card__sub', dateLine));
    top.appendChild(info);
    body.append(top, mk('p', 'hint', I18N.t('tilesHint')), Summary.buildTiles(rec.events),
    Matchup.buildMatchup(rec), Scoring.build(rec), Advanced.build([rec], this.oppOf(rec)), Matchup.buildBreakdown(rec), Timeline.build(rec),
    Shotmap.build(rec));
    w.appendChild(body);
    return w;
  },

  // ---------- Изменить матч (полный экран) ----------
  geKey(g) { return [g.opp, g.league, g.venue, g.date].join('|'); },

  startGameEdit(rec) {
    const d = new Date(rec.created);
    const pad = n => (n < 10 ? '0' : '') + n;
    const date = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const g = { opp: rec.oppName || '', league: rec.league || '', venue: rec.venue || 'home', date: date, date0: date };
    g.start = this.geKey(g);
    this.ge = g;
    this.show('gedit', this.id, rec.id);
  },

  closeGameEdit(ask) {
    if (ask && this.ge && this.geKey(this.ge) !== this.ge.start && !confirm(I18N.t('jrLeaveConfirm'))) return;
    this.ge = null;
    this.show('match', this.id, this.gid);
  },

  saveGameEdit() {
    const g = this.ge;
    const rec = Games.get(this.gid);
    if (rec && g) {
      rec.oppName = g.opp.trim();
      rec.league = g.league.trim();
      rec.venue = g.venue;
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(g.date);
      if (m && g.date !== g.date0) {
        const d = new Date(rec.created);          // время суток остаётся прежним
        d.setFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        rec.created = d.getTime();
      }
      Games.put(rec);
    }
    this.closeGameEdit(false);
  },

  buildGameEdit() {
    const g = this.ge;
    if (!g || !Games.get(this.gid)) { this.view = 'games'; return this.buildGames(); }

    const w = mk('div', 'menu');
    const head = mk('div', 'menu__head');
    const close = Icon.btn('btn btn--fixed', 'close');
    close.addEventListener('click', () => this.closeGameEdit(true));
    const save = mk('button', 'btn btn--primary', I18N.t('save'));
    save.addEventListener('click', () => this.saveGameEdit());
    head.append(close, mk('div', 'menu__title', I18N.t('geTitle')), save);
    w.appendChild(head);

    const item = (label, input) => {
      const box = mk('div', 'ge-item');
      box.append(mk('div', 'ge-label', label), input);
      return box;
    };
    const text = (key) => {
      const f = mk('input', 'field');
      f.value = g[key];
      f.addEventListener('input', () => { g[key] = f.value; });
      return f;
    };
    const date = mk('input', 'field');
    date.type = 'date';
    date.value = g.date;
    ['input', 'change'].forEach(ev => date.addEventListener(ev, () => { g.date = date.value; }));

    const venue = mk('div', 'ge-venue');
    const btns = [['home', 'venueHome'], ['away', 'venueAway']].map(([v, key]) => {
      const b = mk('button', 'btn btn--sm btn--auto', I18N.t(key));
      b.addEventListener('click', () => { g.venue = v; paint(); });
      venue.appendChild(b);
      return [v, b];
    });
    const paint = () => btns.forEach(([v, b]) => b.classList.toggle('btn--active', g.venue === v));
    paint();

    const left = mk('div', 'ge-col');
    left.append(item(I18N.t('oppTeamName'), text('opp')), item(I18N.t('leagueName'), text('league')));
    const right = mk('div', 'ge-col');
    right.append(item(I18N.t('gameDate'), date), venue);
    const form = mk('div', 'ge-form');
    form.append(left, right);
    w.appendChild(form);
    return w;
  },

  // ---------- Сезон: три карточки-кнопки ----------
  buildSeason() {
    const t = Team.list.find(x => x.id === this.id);
    if (!t) return this.buildTeams(false);
    const w = mk('div', 'menu');
    w.appendChild(this.head(I18N.t('season'), () => this.show('teams'),
      Games.byTeam(t.id).some(r => r.status === 'done') ? TeamPdf.button(t.id) : null));
    const body = mk('div', 'match');
    const top = mk('div', 'team-card__top');
    const name = t.name.trim();
    top.appendChild(Images.apply(mk('div', 'team-card__logo', (name[0] || '?').toUpperCase()), 'team:' + t.id, 'logo'));
    const info = mk('div', 'team-card__info');
    info.appendChild(mk('div', 'team-card__name', name));
    const sub = [t.league, t.season].filter(Boolean).join(' · ');
    if (sub) info.appendChild(mk('div', 'team-card__sub', sub));
    top.appendChild(info);
    const btns = mk('div', 'btn-row');
    [['seasonPlayers', () => Season.open(t.id)], ['seasonLineups', () => Lineups.open(t.id)], ['seasonMatchups', () => Matchups.open(t.id)]].forEach(([key, fn]) => {
      const b = mk('button', 'btn btn--pill', I18N.t(key));
      b.addEventListener('click', fn);
      btns.appendChild(b);
    });
    body.append(top, btns, Season.buildTeamTiles(t.id));
    w.appendChild(body);
    return w;
  },

  // ---------- Состав команды ----------
  buildRoster() {
    Team.use(this.id);
    if (!Team.team) return this.buildTeams(false);
    const w = mk('div', 'menu');
    w.appendChild(this.head(Team.ourName(), () => this.show('teams'), null));
    w.appendChild(mk('p', 'hint', I18N.t('rosterHint')));

    const teamId = this.id;
    const back = () => this.show('roster', teamId);
    const cards = mk('div', 'cards');
    Team.sorted().forEach(p => {
      const c = mk('button', 'card');
      c.appendChild(mk('span', 'card__num', '#' + p.num));
      c.appendChild(mk('span', 'card__name', ((p.first || '') + '\n' + (p.last || '')).trim()));
      const ph = Images.badge('player:' + teamId + ':' + p.id);
      if (ph) c.appendChild(ph);      
      c.addEventListener('click', () => Profile.open(teamId, p.id));
      cards.appendChild(c);
    });
    const add = mk('button', 'card card--add');
    add.appendChild(Icon.span('card__num', 'plus'));
    add.appendChild(mk('span', 'card__name', I18N.t('addPlayer')));
    add.addEventListener('click', () => Team.editPlayer(null, back));
    cards.appendChild(add);
    cards.addEventListener('scroll', () => { if (cards.isConnected) this.rosterTop = cards.scrollTop; });
    w.appendChild(cards);
    requestAnimationFrame(() => { cards.scrollTop = this.rosterTop || 0; });
    return w;
  },

  // ---------- Экран «Новая / изменить команду» (t = null: новая) ----------
  // Общая «строка поля»: подпись над полем
  formItem(label, input) {
    const box = mk('div', 'ge-item');
    box.append(mk('div', 'ge-label', label), input);
    return box;
  },

  formText(obj, key, extra) {
    const f = mk('input', 'field');
    f.value = obj[key];
    if (extra) Object.assign(f, extra);
    f.addEventListener('input', () => { obj[key] = f.value; });
    return f;
  },

  // Шапка формы: ✕, заголовок, (корзина), «Сохранить»
  formHead(title, onClose, onDelete, onSave) {
    const head = mk('div', 'menu__head');
    const close = Icon.btn('btn btn--fixed', 'close');
    close.addEventListener('click', onClose);
    const right = mk('div', 'jr-head-right');
    if (onDelete) {
      const del = Icon.btn('btn btn--fixed', 'trash');
      del.addEventListener('click', onDelete);
      right.appendChild(del);
    }
    const save = mk('button', 'btn btn--primary', I18N.t('save'));
    save.addEventListener('click', onSave);
    right.appendChild(save);
    head.append(close, mk('div', 'menu__title', title), right);
    return head;
  },

  teKey(g) { return [g.name, g.league, g.season].join('|') + (g.imgBlob ? '|img' : '') + (g.imgRemove ? '|rm' : ''); },

  startTeamEdit(t) {
    const g = { t: t, name: t ? t.name : '', league: t ? t.league : '', season: t ? t.season : '', from: this.view };
    g.start = this.teKey(g);
    this.te = g;
    this.show('tedit');
  },

  closeTeamEdit(ask) {
    const g = this.te;
    if (ask && g && this.teKey(g) !== g.start && !confirm(I18N.t('jrLeaveConfirm'))) return;
    this.te = null;
    this.show(g ? g.from : 'teams');
  },

  saveTeamEdit() {
    const g = this.te;
    const n = g.name.trim();
    if (!n) { alert(I18N.t('nameRequired')); return; }
    if (g.t) {
      g.t.name = n;
      g.t.league = g.league.trim();
      g.t.season = g.season.trim();
      Images.commit('team:' + g.t.id, g);
    } else {
      const nt = Team.blank(Team.nextTeamId++, n);
      nt.league = g.league.trim();
      nt.season = g.season.trim();
      Team.list.push(nt);
      Images.commit('team:' + nt.id, g);
    }
    Team.save();
    this.closeTeamEdit(false);
  },

  deleteTeamEdit() {
    const g = this.te;
    if (!confirm(I18N.t('deleteTeamConfirm'))) return;
    Team.list = Team.list.filter(x => x.id !== g.t.id);
    Games.list = Games.list.filter(r => r.teamId !== g.t.id);     // матчи команды удаляются вместе с ней
    Games.persist();
    Images.remove('team:' + g.t.id);
    Images.removePrefix('player:' + g.t.id + ':');
    Team.save();
    this.closeTeamEdit(false);
  },

  buildTeamEdit() {
    const g = this.te;
    if (!g) { this.view = 'teams'; return this.buildTeams(false); }
    const w = mk('div', 'menu');
    w.appendChild(this.formHead(I18N.t(g.t ? 'editTeam' : 'addTeam'),
      () => this.closeTeamEdit(true), g.t ? () => this.deleteTeamEdit() : null, () => this.saveTeamEdit()));
    const left = mk('div', 'ge-col');
    left.appendChild(this.formItem(I18N.t('teamName'), this.formText(g, 'name')));
    left.appendChild(this.formItem(I18N.t('imgLogo'), Images.picker(g, g.t ? 'team:' + g.t.id : null, 'logo', () => this.render())));    
    const right = mk('div', 'ge-col');
    right.append(this.formItem(I18N.t('leagueName'), this.formText(g, 'league')),
      this.formItem(I18N.t('seasonName'), this.formText(g, 'season')));
    const form = mk('div', 'ge-form');
    form.append(left, right);
    w.appendChild(form);
    return w;
  },

  // ---------- Экран «Добавить / изменить игрока» (p = null: новый) ----------
  peKey(g) { return [g.num, g.first, g.last].join('|') + (g.imgBlob ? '|img' : '') + (g.imgRemove ? '|rm' : ''); },

  startPlayerEdit(p, back) {
    const g = { p: p, num: p ? String(p.num) : '', first: p ? (p.first || '') : '', last: p ? (p.last || '') : '', back: back };
    g.start = this.peKey(g);
    this.pe = g;
    this.show('pedit', this.id);
  },

  closePlayerEdit(ask) {
    const g = this.pe;
    if (ask && g && this.peKey(g) !== g.start && !confirm(I18N.t('jrLeaveConfirm'))) return;
    this.pe = null;
    if (g && g.back) g.back(); else this.show('home');
  },

  savePlayerEdit() {
    const g = this.pe;
    const t = Team.team;
    const n = g.num.trim();
    if (!n) { alert(I18N.t('numberRequired')); return; }
    if (g.p) {
      g.p.num = n;
      g.p.first = g.first.trim();
      g.p.last = g.last.trim();
      Images.commit('player:' + t.id + ':' + g.p.id, g);
    } else {
      const np = { id: Team.nextId++, num: n, first: g.first.trim(), last: g.last.trim() };
      t.players.push(np);
      t.nextPlayerId = Team.nextId;      // id больше не выдаётся повторно
      Images.commit('player:' + t.id + ':' + np.id, g);
    }
    Team.save();
    this.closePlayerEdit(false);
  },

  deletePlayerEdit() {
    const g = this.pe;
    const t = Team.team;
    if (!confirm(I18N.t('deletePlayerConfirm'))) return;
    t.players = t.players.filter(x => x.id !== g.p.id);
    t.starters = t.starters.filter(id => id !== g.p.id);
    t.roster = t.roster.filter(id => id !== g.p.id);
    Images.remove('player:' + t.id + ':' + g.p.id);    
    Team.save();
    this.closePlayerEdit(false);
  },

  buildPlayerEdit() {
    const g = this.pe;
    if (!g || !Team.team) { this.view = 'home'; return this.buildHome(); }
    const w = mk('div', 'menu');
    w.appendChild(this.formHead(I18N.t(g.p ? 'editPlayer' : 'addPlayer'),
      () => this.closePlayerEdit(true), g.p ? () => this.deletePlayerEdit() : null, () => this.savePlayerEdit()));
    const num = this.formItem(I18N.t('playerNumberLabel'), this.formText(g, 'num', { inputMode: 'numeric', maxLength: 2 }));
    num.classList.add('ge-item--num');
    const form = mk('div', 'ge-form ge-form--row');
    form.append(num,
      this.formItem(I18N.t('playerFirst'), this.formText(g, 'first')),
      this.formItem(I18N.t('playerLast'), this.formText(g, 'last')));
    const photo = this.formItem(I18N.t('imgPhoto'), Images.picker(g, g.p ? 'player:' + Team.team.id + ':' + g.p.id : null, 'photo', () => this.render()));
    photo.classList.add('ge-item--wide');
    form.appendChild(photo);      
    w.appendChild(form);
    return w;
  }
};