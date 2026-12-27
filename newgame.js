/* =====================================================
   «НОВАЯ ИГРА», первый шаг: соперник (логотип и название),
   дома или на выезде, соперник из списка, лига, дата.
   Следующие шаги (заявка и пятёрка) рисует setup.js.
   Вид: theme.css (классы ng*).
   ===================================================== */

const NewGame = {
  build(t) {
    const w = mk('div', 'ng');
    const head = mk('div', 'ng__head');
    const back = Icon.btn('btn btn--fixed', 'back');
    back.addEventListener('click', () => Home.show('pick'));
    head.append(back, mk('div', 'ng__title', I18N.t('ngTitle')));

    const body = mk('div', 'ng__body');
    const logo = mk('button', 'ng__logo');
    const name = mk('input', 'ng__name');
    name.value = Team.oppName;
    name.placeholder = I18N.t('oppTeamName');
    const past = mk('div', 'ng__past');

    // Кружок и прошлые встречи: обновляются, пока печатают название
    const paint = () => {
      const pic = Images.oppLogo(Team.oppName, false, Team.oppDisplay());
      logo.replaceChildren(pic);
      if (!pic.classList.contains('img')) logo.appendChild(Icon.span('ng__plus', 'plus'));
      const key = Matchups.keyOf(Team.oppName);
      let win = 0, loss = 0, n = 0;
      Games.list.forEach(r => {
        if (!key || r.teamId !== t.id || r.status !== 'done' || Matchups.keyOf(r.oppName) !== key) return;
        const s = Games.score(r);
        n++;
        if (s.us > s.opp) win++; else if (s.us < s.opp) loss++;
      });
      past.textContent = n ? I18N.t('ngPast', { r: win + '-' + loss }) : '';
    };
    logo.addEventListener('click', () => {
      const key = Images.oppKey(Team.oppName);
      if (key) Images.openLogo(key, Team.oppName.trim()); else name.focus();   // сначала название
    });
    name.addEventListener('input', () => { Team.oppName = name.value; paint(); });
    paint();

    const seg = mk('div', 'ng__seg');
    [['home', 'venueHome'], ['away', 'venueAway']].forEach(([v, key]) => {
      const b = mk('button', 'ng__segbtn' + (Team.venue === v ? ' ng__segbtn--on' : ''), I18N.t(key));
      b.addEventListener('click', () => { Team.venue = v; Team.render(); });
      seg.appendChild(b);
    });

    const group = mk('div', 'ng__group');
    const row = (label, value, onTap) => {
      const r = mk('button', 'ng__row');
      r.append(mk('span', '', label), mk('span', 'ng__value', value), Icon.span('ng__arrow', 'chevron-right'));
      r.addEventListener('click', onTap);
      group.appendChild(r);
    };
    if (t.opponents.length) row(I18N.t('ngFromList'), '', () => this.pickOpp(t));
    row(I18N.t('leagueName'), Team.matchLeague || I18N.t('leagueNone'), () => this.pickLeague(t));

    const drow = mk('label', 'ng__row');
    const date = mk('input', 'ng__date');
    date.type = 'date';
    date.value = Team.matchDate;
    ['input', 'change'].forEach(ev => date.addEventListener(ev, () => { Team.matchDate = date.value; }));
    drow.append(mk('span', '', I18N.t('gameDate')), date);
    group.appendChild(drow);

    const next = mk('button', 'btn btn--primary ng__next', I18N.t('next'));
    next.addEventListener('click', () => { Team.step = 2; Team.render(); });

    body.append(logo, name, past, seg, group);
    w.append(head, body, next);
    return w;
  },

  // Шаги «Заявка» (список) и «Пятёрка» (большие карточки). Кнопка внизу, горизонтально в шапке
  top: 0,              // прокрутка заявки: не прыгает после тапа
  shown: [],           // кто уже стоит в карточках (анимация только новым)

  players(t) {
    const roster = Team.step === 2;
    const w = mk('div', 'ng ng--wide');
    const head = mk('div', 'ng__head');
    const back = Icon.btn('btn btn--fixed', 'back');
    back.addEventListener('click', () => { Team.step--; Team.render(); });
    head.append(back, mk('div', 'ng__title', roster
      ? I18N.t('rosterCount', { n: t.roster.length, max: Game.config.rosterMax })
      : I18N.t('startersTitle') + '  ' + t.starters.length + '/5'));
    const next = mk('button', 'btn btn--primary ng__next', I18N.t(roster ? 'next' : 'startGame'));
    next.disabled = roster ? t.roster.length < 5 : t.starters.length !== 5;
    next.addEventListener('click', () => {
      if (!roster) { App.startGame(); return; }
      t.starters = t.starters.filter(id => t.roster.includes(id));
      this.shown = [];
      Team.step = 3;
      Team.render();
    });
    w.append(head, roster ? this.rosterList(t) : this.lineup(t), next);
    return w;
  },

  avatar(t, p) {
    return Images.apply(mk('span', 'ng__ava', p.num), 'player:' + t.id + ':' + p.id, 'photo');
  },

  surname(p) { return (p.last || '').trim() || (p.first || '').trim(); },

  rosterList(t) {
    const box = mk('div', 'ng__scroll');
    const list = mk('div', 'ng__group ng__roster');
    Team.sorted().forEach(p => {
      const on = t.roster.includes(p.id);
      const r = mk('button', 'ng__row ng__prow');
      r.append(this.avatar(t, p), mk('span', 'ng__pnum', '#' + p.num),
        mk('span', 'ng__pname', ((p.first || '') + ' ' + (p.last || '')).trim()),
        mk('span', 'ng__check' + (on ? ' ng__check--on' : ''), on ? '✓' : ''));
      bindPress(r, () => Team.toggleRoster(p.id), () => Team.editFromSetup(p));
      list.appendChild(r);
    });
    const add = mk('button', 'ng__row');
    add.appendChild(Icon.text('plus', I18N.t('addPlayer')));
    add.addEventListener('click', () => Team.editFromSetup(null));
    list.appendChild(add);
    box.appendChild(list);
    box.addEventListener('scroll', () => { this.top = box.scrollTop; });
    requestAnimationFrame(() => { box.scrollTop = this.top; });
    return box;
  },

  card(t, p) {
    const c = this.face(t, p, this.shown.includes(p.id) ? '' : ' ng__card--in');
    bindPress(c, () => Team.toggleStarter(p.id), () => Team.editFromSetup(p));
    return c;
  },

  // Карточка с фото, номером и фамилией (без действий)
  face(t, p, cls) {
    const c = mk('button', 'ng__card' + cls);
    const logo = Images.url('team:' + t.id);
    if (logo) {
      const m = mk('span', 'ng__mark');
      m.style.backgroundImage = 'url("' + logo + '")';
      c.appendChild(m);
    }
    const key = 'player:' + t.id + ':' + p.id;
    const url = Images.url(key);
    const pic = mk('span', !url ? 'ng__pic ng__pic--none' : (Images.isCutout(key) ? 'ng__pic ng__pic--cut' : 'ng__pic ng__pic--full'));
    if (url) pic.style.backgroundImage = 'url("' + url + '")';
    const text = mk('span', 'ng__ctext');
    text.append(mk('span', 'ng__cnum', p.num), mk('span', 'ng__cname', this.surname(p).toUpperCase()));
    c.append(pic, text);
    return c;
  },

  // ---------- Замены во время игры ----------
  fresh: null,     // кто только что вышел (анимация)

  subs(ui) {
    const t = { id: Game.teamId };
    const all = Team.sorted();
    if (!document.querySelector('.subs')) this.fresh = null;              // окно только что открыли
    const court5 = all.filter(p => Game.onCourt.includes(p.id));          // всегда по номерам
    const face = (p, cls) => {
      const c = this.face(t, p, cls + (p.id === this.fresh ? ' ng__card--in' : ''));
      const fouls = Game.events.filter(e => e.type === 'foul' && e.team === 'us' && e.playerId === p.id).length;
      if (fouls) {
        const dots = mk('span', 'subs__fouls' + (fouls >= 5 ? ' subs__fouls--out' : ''));
        for (let i = 0; i < Math.min(fouls, 5); i++) dots.appendChild(mk('i'));
        c.appendChild(dots);
      }
      return c;
    };

    const box = mk('div', 'flow subs');
    const head = mk('div', 'subs__head');
    const done = mk('button', 'btn ng__next', I18N.t('done'));
    done.addEventListener('click', () => ui.closeFlow());
    head.append(mk('span', 'subs__title', I18N.t('subCourt')), done);

    const court = mk('div', 'subs__row subs__row--court');
    court5.forEach(p => {
      const id = p.id;
      const c = face(p, id === ui.subOut ? ' subs__out' : '');
      c.addEventListener('click', () => { ui.subOut = (ui.subOut === id) ? null : id; this.fresh = null; this.subs(ui); });
      court.appendChild(c);
    });

    const bench = mk('div', 'subs__row subs__row--bench');
    all.filter(p => Game.roster.includes(p.id) && !Game.onCourt.includes(p.id)).forEach(p => {
      const c = face(p, '');
      c.addEventListener('click', () => {
        if (ui.subOut === null) return;
        this.fresh = p.id;
        Game.substitute(ui.subOut, p.id);
        ui.subOut = null;
        this.subs(ui);
      });
      bench.appendChild(c);
    });

    box.append(head, court, mk('div', 'subs__title', I18N.t('subBench')), bench);
    ui.showOverlay(box);
  },

  lineup(t) {
    const box = mk('div', 'ng__lineup');
    const players = Team.sorted().filter(p => t.roster.includes(p.id));
    // Места в карточках: по порядку выбора, убранный игрок оставляет своё место пустым
    if (this.slotsTeam !== t.id) { this.slotsTeam = t.id; this.slots = [null, null, null, null, null]; }
    this.slots = this.slots.map(id => (t.starters.includes(id) ? id : null));
    t.starters.forEach(id => { if (!this.slots.includes(id)) this.slots[this.slots.indexOf(null)] = id; });
    const cards = mk('div', 'ng__five');
    this.slots.forEach(id => {
      const p = players.find(x => x.id === id);
      if (p) { cards.appendChild(this.card(t, p)); return; }
      const e = mk('div', 'ng__card ng__card--empty');
      e.appendChild(Icon.el('plus'));
      cards.appendChild(e);
    });
    this.shown = t.starters.slice();

    const bench = mk('div', 'ng__bench');
    players.forEach(p => {
      const b = mk('button', 'ng__chip' + (t.starters.includes(p.id) ? ' ng__chip--on' : ''));
      b.append(this.avatar(t, p), mk('span', 'ng__chipname', this.surname(p)));
      bindPress(b, () => Team.toggleStarter(p.id), () => Team.editFromSetup(p));
      bench.appendChild(b);
    });
    box.append(cards, bench);
    return box;
  },

  // «Добавить / изменить игрока»: карточка с фото и поля строками. g: поля формы из home.js
  player(g) {
    const body = mk('div', 'ng__body ng__edit ng__playeredit');
    const key = g.p ? 'player:' + Team.team.id + ':' + g.p.id : null;
    const src = g.imgBlob ? g.imgUrl : (!g.imgRemove && key ? Images.url(key) : null);
    const cut = g.imgBlob ? g.imgBlob.type === 'image/png' : !!key && Images.isCutout(key);

    const card = mk('button', 'ng__card ng__pcard');
    const pic = mk('span', !src ? 'ng__pic ng__pic--none' : (cut ? 'ng__pic ng__pic--cut' : 'ng__pic ng__pic--full'));
    if (src) pic.style.backgroundImage = 'url("' + src + '")';
    const num = mk('span', 'ng__cnum');
    const last = mk('span', 'ng__cname');
    const paint = () => { num.textContent = g.num; last.textContent = (g.last || g.first).toUpperCase(); };
    paint();
    const text = mk('span', 'ng__ctext');
    text.append(num, last);
    card.append(pic, text, Icon.span('ng__plus', 'plus'));
    card.addEventListener('click', () => this.photoSheet(g, !!src));

    const group = mk('div', 'ng__group');
    [['playerNumberLabel', 'num', { inputMode: 'numeric', maxLength: 2 }], ['playerFirst', 'first'], ['playerLast', 'last']]
      .forEach(([label, field, extra]) => {
        const row = mk('label', 'ng__row');
        const f = mk('input', 'ng__input');
        f.value = g[field];
        if (extra) Object.assign(f, extra);
        f.addEventListener('input', () => { g[field] = f.value; paint(); });
        row.append(mk('span', '', I18N.t(label)), f);
        group.appendChild(row);
      });
    body.append(card, group);
    return body;
  },

  // Окно выбора фото: галерея, вставить вырезанное, убрать
  photoSheet(g, has, size = 640, title = 'imgPhoto') {
    const set = blob => {
      if (!blob) { alert(I18N.t('imgFail')); return; }
      g.imgBlob = blob;
      g.imgUrl = URL.createObjectURL(blob);
      g.imgRemove = false;
      Modal.close();
      Home.render();
    };
    const list = mk('div', 'metric-list');
    const add = (key, fn) => {
      const b = mk('button', 'btn', I18N.t(key));
      b.addEventListener('click', fn);
      list.appendChild(b);
    };
    add('imgGallery', () => Images.pickFile(size, set));
    add('imgPaste', async () => {
      const blob = await Images.fromClipboard(size);
      if (blob) set(blob); else alert(I18N.t('imgPasteFail'));
    });
    if (has) add('imgRemove', () => { g.imgBlob = null; g.imgUrl = null; g.imgRemove = true; Modal.close(); Home.render(); });
    Modal.open([mk('div', 'modal__title', I18N.t(title)), list], 'modal--sheet');
  },

  // «Добавить / изменить команду»: логотип, название, лига и сезон. g: поля формы из home.js
  team(g) {
    const body = mk('div', 'ng__body ng__edit');
    const key = g.t ? 'team:' + g.t.id : null;
    const src = g.imgBlob ? g.imgUrl : (!g.imgRemove && key ? Images.url(key) : null);
    const logo = mk('button', 'ng__logo');
    const pic = mk('div', 'team-card__logo', src ? '' : (g.name.trim()[0] || '?').toUpperCase());
    if (src) {
      pic.classList.add('img', 'img--logo');
      pic.style.backgroundImage = 'url("' + src + '")';
    }
    logo.append(pic, Icon.span('ng__plus', 'plus'));
    logo.addEventListener('click', () => this.photoSheet(g, !!src, 256, 'imgLogo'));
    const name = mk('input', 'ng__name');
    name.value = g.name;
    name.placeholder = I18N.t('teamName');
    name.addEventListener('input', () => { g.name = name.value; });

    const group = mk('div', 'ng__group');
    [['leagueName', 'league'], ['seasonName', 'season']].forEach(([label, field]) => {
      const row = mk('label', 'ng__row');
      const f = mk('input', 'ng__input');
      f.value = g[field];
      f.addEventListener('input', () => { g[field] = f.value; });
      row.append(mk('span', '', I18N.t(label)), f);
      group.appendChild(row);
    });
    body.append(logo, name, group);
    return body;
  },

  // «Состав»: карточки игроков с фото, по номерам
  roster(teamId, back) {
    const grid = mk('div', 'cards ng__grid');
    Team.sorted().forEach(p => {
      const c = this.face(Team.team, p, '');
      c.addEventListener('click', () => Profile.open(teamId, p.id));
      grid.appendChild(c);
    });
    const add = mk('button', 'ng__card ng__card--empty');
    add.append(Icon.el('plus'), mk('span', '', I18N.t('addPlayer')));
    add.addEventListener('click', () => Team.editPlayer(null, back));
    grid.appendChild(add);
    return grid;
  },

  // Список переходов строками: [[название, действие]]
  menu(items) {
    const group = mk('div', 'ng__group ng__menu');
    items.forEach(([text, fn]) => {
      const b = mk('button', 'ng__row');
      const arrow = Icon.span('ng__arrow', 'chevron-right');
      b.append(mk('span', '', text), arrow);
      b.addEventListener('click', fn);
      group.appendChild(b);
    });
    return group;
  },

  // «Изменить матч»: тот же вид, что у «Новой игры». g: поля формы из home.js
  match(g, teamId) {
    const body = mk('div', 'ng__body ng__edit');
    const logo = mk('button', 'ng__logo');
    const name = mk('input', 'ng__name');
    name.value = g.opp;
    name.placeholder = I18N.t('oppTeamName');
    const paint = () => {
      const pic = Images.oppLogo(g.opp, false, g.opp.trim() || I18N.t('opponent'));
      logo.replaceChildren(pic);
      if (!pic.classList.contains('img')) logo.appendChild(Icon.span('ng__plus', 'plus'));
    };
    logo.addEventListener('click', () => {
      const key = Images.oppKey(g.opp);
      if (key) Images.openLogo(key, g.opp.trim()); else name.focus();
    });
    name.addEventListener('input', () => { g.opp = name.value; paint(); });
    paint();

    const seg = mk('div', 'ng__seg');
    const btns = [['home', 'venueHome'], ['away', 'venueAway']].map(([v, key]) => {
      const b = mk('button', 'ng__segbtn', I18N.t(key));
      b.addEventListener('click', () => { g.venue = v; mark(); });
      seg.appendChild(b);
      return [v, b];
    });
    const mark = () => btns.forEach(([v, b]) => b.classList.toggle('ng__segbtn--on', g.venue === v));
    mark();

    const group = mk('div', 'ng__group');
    const league = mk('button', 'ng__row');
    const value = mk('span', 'ng__value');
    const show = () => { value.textContent = g.league || I18N.t('leagueNone'); };
    show();
    league.append(mk('span', '', I18N.t('leagueName')), value, Icon.span('ng__arrow', 'chevron-right'));
    league.addEventListener('click', () => this.leagueSheet(teamId, g.league, n => { g.league = n; show(); }));

    const drow = mk('label', 'ng__row');
    const date = mk('input', 'ng__date');
    date.type = 'date';
    date.value = g.date;
    ['input', 'change'].forEach(ev => date.addEventListener(ev, () => { g.date = date.value; }));
    drow.append(mk('span', '', I18N.t('gameDate')), date);
    group.append(league, drow);

    body.append(logo, name, seg, group);
    return body;
  },

  // Окно выбора лиги: без лиги, лиги команды или новая (ввод прямо здесь)
  leagueSheet(teamId, current, done) {
    const grid = mk('div', 'metric-list');
    const choose = n => { Modal.close(); done(n); };
    const add = (text, name) => {
      const b = mk('button', 'btn' + (League.key(current) === League.key(name) ? ' btn--active' : ''), text);
      b.addEventListener('click', () => choose(name));
      grid.appendChild(b);
    };
    add(I18N.t('leagueNone'), '');
    League.list(teamId).forEach(l => add(l.name, l.name));
    const f = mk('input', 'field');
    f.placeholder = I18N.t('leagueNew');
    f.addEventListener('change', () => { if (f.value.trim()) choose(f.value.trim()); });
    Modal.open([mk('div', 'modal__title', I18N.t('leagueName')), grid, f]);
  },

  pickOpp(t) {
    const list = mk('div', 'ng__group ng__list');
    t.opponents.forEach(n => {
      const r = mk('button', 'ng__row');
      r.append(Images.oppLogo(n, false), mk('span', 'ng__value ng__value--name', n));
      r.addEventListener('click', () => { Modal.close(); Team.oppName = n; Team.render(); });
      list.appendChild(r);
    });
    Modal.open([mk('div', 'modal__title', I18N.t('ngFromList')), list], 'modal--sheet');
  },

  pickLeague(t) {
    const grid = mk('div', 'metric-list');
    const add = (text, on, fn) => {
      const b = mk('button', 'btn' + (on ? ' btn--active' : ''), text);
      b.addEventListener('click', fn);
      grid.appendChild(b);
    };
    const choose = name => { Modal.close(); Team.matchLeague = name; Team.render(); };
    add(I18N.t('leagueNone'), !Team.matchLeague, () => choose(''));
    League.list(t.id, Setup.extra).forEach(l => add(l.name, League.key(Team.matchLeague) === l.key, () => choose(l.name)));
    add(I18N.t('leagueNew'), false, () => Setup.newLeague());
    Modal.open([mk('div', 'modal__title', I18N.t('leagueName')), grid]);
  }
};
