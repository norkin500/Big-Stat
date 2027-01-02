/* =====================================================
   ФИЛЬТРЫ МАТЧЕЙ: победы, поражения, дома, выезд, последние 5
   (действуют вместе с лигой) и
   ФИЛЬТР ЛИГ: одна общая настройка на команду.
   Выбранная лига (или «Все») действует на все экраны с матчами
   команды: «Игры», «Сезон», «Статистика игроков», «Рейтинг
   сочетаний», «История матч-апов» и профиль игрока. Матчи
   отбираются в одном месте (Games.byTeam и Games.record), поэтому
   цифры на всех экранах совпадают. Кнопки выбора лиги появляются
   под шапкой этих экранов (Home.render вызывает decorate), и только
   если у команды матчи минимум в двух вариантах (две лиги или лига
   и матчи без лиги).
   Выбор помнится, пока открыто приложение.
   ===================================================== */

const LeagueFilter = {
  NONE: '__none__',      // «Без лиги»
  teamId: null,          // для какой команды сделан выбор
  key: null,             // выбранная лига (null: все)
  match: 'all',          // фильтр матчей
  matchTeam: null,
  MATCH: [['all', 'mapAll'], ['win', 'mfWin'], ['loss', 'mfLoss'], ['home', 'venueHome'], ['away', 'venueAway'], ['last5', 'mfLast']],
  VIEWS: ['games', 'season', 'splayers', 'lineups', 'mlist', 'profile', 'compare'],

  // Варианты выбора: лиги, в которых у команды есть матчи: [{ key, name }]
  options(teamId) {
    const out = [];
    const seen = new Set();
    let none = false;
    Games.list.filter(r => r.teamId === teamId).sort((a, b) => b.created - a.created).forEach(r => {
      const k = League.key(r.league);
      if (!k) { none = true; return; }
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ key: k, name: String(r.league).trim() });
    });
    if (none && out.length) out.push({ key: this.NONE, name: I18N.t('leagueNone') });
    return out;
  },

  // Функция отбора матчей выбранной лиги или null (показываем всё)
  test(teamId) {
    const a = this.leagueTest(teamId), b = this.matchTest(teamId);
    return a && b ? (r => a(r) && b(r)) : (a || b);
  },

  // Отбор по результату и месту. Действует только на экранах статистики
  matchTest(teamId) {
    const m = this.match;
    if (m === 'all' || this.matchTeam !== teamId || !this.VIEWS.concat('mdetail', 'lnfilter').includes(Home.view)) return null;
    if (m === 'last5') {
      const lg = this.leagueTest(teamId);
      const ids = new Set(Games.list.filter(r => r.teamId === teamId && r.status === 'done' && (!lg || lg(r)))
        .sort((a, b) => b.created - a.created).slice(0, 5).map(r => r.id));
      return r => r.status !== 'done' || ids.has(r.id);
    }
    return r => {
      if (r.status !== 'done') return true;                  // незаконченный матч не прячем
      if (m === 'home' || m === 'away') return (r.venue === 'away' ? 'away' : 'home') === m;
      const s = Games.score(r);
      return m === 'win' ? s.us > s.opp : s.us < s.opp;
    };
  },

  leagueTest(teamId) {
    if (this.teamId !== teamId || this.key === null) return null;
    const k = this.key;
    if (!this.options(teamId).some(o => o.key === k)) return null;      // такой лиги у команды уже нет
    return k === this.NONE ? (r => !League.key(r.league)) : (r => League.key(r.league) === k);
  },

  // Подпись выбранного (для отчётов): лига и фильтр матчей, null: всё
  name(teamId) {
    const out = [];
    const o = this.leagueTest(teamId) && this.options(teamId).find(x => x.key === this.key);
    if (o) out.push(o.name);
    if (this.matchTest(teamId)) out.push(this.matchLabel());
    return out.length ? out.join(', ') : null;
  },

  matchLabel() { return I18N.t(this.MATCH.find(x => x[0] === this.match)[1]); },

  refresh() {
    Season.data = null;          // сохранённые расчёты сезона и сочетаний устарели
    Lineups.data = null;
    Home.render();
  },

  // Кнопка фильтра матчей и окно выбора
  matchButton(teamId) {
    const on = this.matchTeam === teamId && this.match !== 'all';
    const b = mk('button', 'btn btn--sm btn--auto lf__match' + (on ? ' btn--active' : ''));
    if (on) b.appendChild(Icon.text('filter', this.matchLabel())); else b.appendChild(Icon.el('filter'));
    b.addEventListener('click', () => {
      const grid = mk('div', 'metric-list');
      this.MATCH.forEach(([k, key]) => {
        const item = mk('button', 'btn' + ((on ? this.match : 'all') === k ? ' btn--active' : ''), I18N.t(key));
        item.addEventListener('click', () => { Modal.close(); this.match = k; this.matchTeam = teamId; this.refresh(); });
        grid.appendChild(item);
      });
      Modal.open([mk('div', 'modal__title', I18N.t('mfTitle')), grid]);
    });
    return b;
  },

  set(teamId, key) {
    this.teamId = teamId;
    this.key = key;
    this.refresh();
  },

  // Кнопки лиг (и строка «Матчей: N · рекорд» на экране «Игры»)
  bar(teamId, view) {
    const opts = this.options(teamId);
    const chips = opts.length >= 2;
    const any = Games.list.some(r => r.teamId === teamId && r.status === 'done');
    if (!chips && !any) return null;
    const box = mk('div', 'lf');
    const top = mk('div', 'lf__top');
    box.appendChild(top);
    if (chips) {
      const sel = this.leagueTest(teamId) ? this.key : null;
      const row = mk('div', 'lf__chips');
      const add = (label, key) => {
        const b = mk('button', 'btn btn--sm btn--auto' + (key === sel ? ' btn--active' : ''), label);
        b.addEventListener('click', () => this.set(teamId, key));
        row.appendChild(b);
      };
      add(I18N.t('mapAll'), null);
      opts.forEach(o => add(o.name, o.key));
      top.appendChild(row);
    }
    if (any) top.appendChild(this.matchButton(teamId));
    if (view === 'games') {
      const done = Games.byTeam(teamId).filter(r => r.status === 'done').length;
      if (!done && !chips) return null;
      box.appendChild(mk('div', 'lf__sub', I18N.t('gamesCount', { n: done }) + '  ·  ' + Games.record(teamId)));
    }
    return box;
  },

  // Вставить кнопки под шапку экрана (вызывается из Home.render)
  decorate(view, node) {
    if (!this.VIEWS.includes(view) || !Home.id) return;
    const bar = this.bar(Home.id, view);
    const head = node.querySelector('.menu__head');
    if (bar && head) head.after(bar);
  }
};
