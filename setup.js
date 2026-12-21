/* =====================================================
   ЭКРАН «НОВАЯ ИГРА» (три шага):
   1) Соперник: название и логотип, дома или в гостях, лига, дата;
   2) Заявка на игру;
   3) Стартовая пятёрка.
   Состояние лежит в Team (team, step, oppName, venue, matchLeague,
   matchDate), сама игра стартует в App.startGame.
   Вид: theme.css (setup*, card*, btn*, field).
   ===================================================== */

const Setup = {
  extra: [],         // лиги, добавленные вручную (пока идёт настройка)
  extraTeam: null,

  render() {
    const box = document.getElementById('screenSetup');
    const t = Team.team;
    if (!t) { Home.show('home'); return; }
    if (this.extraTeam !== t.id) { this.extraTeam = t.id; this.extra = []; }

    const oldCards = box.querySelector('.cards');
    const top = Team.setupTop != null ? Team.setupTop : (oldCards ? oldCards.scrollTop : 0);
    Team.setupTop = null;
    box.innerHTML = '';

    const wrap = mk('div', 'setup');
    wrap.appendChild(this.head(t));
    let cards = null;
    if (Team.step === 1) {
      wrap.appendChild(this.opponentForm(t));
    } else {
      wrap.appendChild(mk('p', 'hint', I18N.t(Team.step === 2 ? 'rosterPickHint' : 'setupHint')));
      cards = this.cards(t);
      wrap.appendChild(cards);
    }
    box.appendChild(wrap);
    if (cards) cards.scrollTop = top;
  },

  // ---------- Шапка ----------
  head(t) {
    const step = Team.step;
    const head = mk('div', 'setup__head');
    const back = Icon.btn('btn btn--fixed', 'back');
    back.addEventListener('click', () => {
      if (step === 1) Home.show('pick');
      else { Team.step = step - 1; Team.render(); }
    });
    head.appendChild(back);

    if (step === 1) {
      const next = mk('button', 'btn btn--primary', I18N.t('next'));
      next.addEventListener('click', () => { Team.step = 2; Team.render(); });
      head.append(mk('div', 'menu__title', I18N.t('oppStepTitle')), next);
    } else if (step === 2) {
      const next = mk('button', 'btn btn--primary', I18N.t('next'));
      next.disabled = t.roster.length < 5;
      next.addEventListener('click', () => {
        t.starters = t.starters.filter(id => t.roster.includes(id));
        Team.step = 3;
        Team.render();
      });
      head.append(mk('div', 'menu__title', I18N.t('rosterCount', { n: t.roster.length, max: Game.config.rosterMax })), next);
    } else {
      const go = mk('button', 'btn btn--primary', I18N.t('startGame'));
      go.disabled = t.starters.length !== 5;
      go.addEventListener('click', () => App.startGame());
      head.append(mk('div', 'menu__title', I18N.t('startersTitle')),
        mk('span', 'setup__count', I18N.t('startersCount', { n: t.starters.length })), go);
    }
    return head;
  },

  // ---------- Шаг 1: соперник, дома/в гостях, лига, дата ----------
  opponentForm(t) {
    const form = mk('div', 'setup__form');

    // Название и логотип соперника
    const row = mk('div', 'setup__opp');
    let logo = Images.oppLogo(Team.oppName, true, Team.oppDisplay());
    const name = mk('input', 'field');
    name.value = Team.oppName;
    name.placeholder = I18N.t('oppTeamName');
    name.addEventListener('input', () => {
      Team.oppName = name.value;
      const next = Images.oppLogo(Team.oppName, true, Team.oppDisplay());
      logo.replaceWith(next);
      logo = next;
    });
    row.append(logo, name);
    form.appendChild(row);

    // Дома / в гостях и соперники из прошлых матчей
    const opts = mk('div', 'setup__opts');
    [['home', 'venueHome'], ['away', 'venueAway']].forEach(([v, key]) => {
      const b = mk('button', 'btn btn--sm btn--auto' + (Team.venue === v ? ' btn--active' : ''), I18N.t(key));
      b.addEventListener('click', () => { Team.venue = v; Team.render(); });
      opts.appendChild(b);
    });
    t.opponents.forEach(n => {
      const b = mk('button', 'btn btn--sm btn--auto', n);
      b.addEventListener('click', () => { Team.oppName = n; Team.render(); });
      opts.appendChild(b);
    });
    form.appendChild(opts);

    // Лига: кнопки; тап по выбранной снимает выбор
    const lrow = mk('div', 'setup__row');
    lrow.appendChild(mk('div', 'setup__label', I18N.t('leagueName')));
    const lopts = mk('div', 'setup__opts');
    League.list(t.id, this.extra).forEach(l => {
      const on = League.key(Team.matchLeague) === l.key;
      const b = mk('button', 'btn btn--sm btn--auto' + (on ? ' btn--active' : ''), l.name);
      b.addEventListener('click', () => { Team.matchLeague = on ? '' : l.name; Team.render(); });
      lopts.appendChild(b);
    });
    const add = mk('button', 'btn btn--sm btn--auto');
    add.appendChild(Icon.text('plus', I18N.t('leagueNew')));
    add.addEventListener('click', () => this.newLeague());
    lopts.appendChild(add);
    lrow.appendChild(lopts);
    form.appendChild(lrow);

    // Дата
    const drow = mk('div', 'setup__row');
    drow.appendChild(mk('div', 'setup__label', I18N.t('gameDate')));
    const date = mk('input', 'field');
    date.type = 'date';
    date.value = Team.matchDate;
    ['input', 'change'].forEach(ev => date.addEventListener(ev, () => { Team.matchDate = date.value; }));
    drow.appendChild(date);
    form.appendChild(drow);
    return form;
  },

  // Окно «Новая лига»
  newLeague() {
    const f = mk('input', 'field');
    f.placeholder = I18N.t('leagueName');
    const ok = mk('button', 'btn btn--primary', I18N.t('save'));
    const done = () => {
      const n = f.value.trim();
      if (!n) return;
      const hit = League.list(Team.team.id, this.extra).find(l => l.key === League.key(n));
      if (!hit) this.extra.push(n);
      Team.matchLeague = hit ? hit.name : n;
      Modal.close();
      Team.render();
    };
    ok.addEventListener('click', done);
    f.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
    Modal.open([mk('div', 'modal__title', I18N.t('leagueNew')), f, ok]);
    setTimeout(() => f.focus(), 50);
  },

  // ---------- Шаги 2 и 3: карточки игроков ----------
  cards(t) {
    const step2 = Team.step === 2;
    const cards = mk('div', 'cards');
    Team.sorted().forEach(p => {
      if (!step2 && !t.roster.includes(p.id)) return;
      const selected = step2 ? t.roster.includes(p.id) : t.starters.includes(p.id);
      const c = mk('button', 'card' + (selected ? ' card--selected' : ''));
      c.appendChild(mk('span', 'card__num', '#' + p.num));
      c.appendChild(mk('span', 'card__name', ((p.first || '') + '\n' + (p.last || '')).trim()));
      const ph = Images.badge('player:' + t.id + ':' + p.id);
      if (ph) c.appendChild(ph);
      bindPress(c,
        () => (step2 ? Team.toggleRoster(p.id) : Team.toggleStarter(p.id)),
        () => Team.editFromSetup(p));
      cards.appendChild(c);
    });
    if (step2) {
      const add = mk('button', 'card card--add');
      add.appendChild(Icon.span('card__num', 'plus'));
      add.appendChild(mk('span', 'card__name', I18N.t('addPlayer')));
      add.addEventListener('click', () => Team.editFromSetup(null));
      cards.appendChild(add);
    }
    return cards;
  }
};
