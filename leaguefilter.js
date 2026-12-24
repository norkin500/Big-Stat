/* =====================================================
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
    if (this.teamId !== teamId || this.key === null) return null;
    const k = this.key;
    if (!this.options(teamId).some(o => o.key === k)) return null;      // такой лиги у команды уже нет
    return k === this.NONE ? (r => !League.key(r.league)) : (r => League.key(r.league) === k);
  },

  // Название выбранной лиги (null: все)
  name(teamId) {
    if (!this.test(teamId)) return null;
    const o = this.options(teamId).find(x => x.key === this.key);
    return o ? o.name : null;
  },

  set(teamId, key) {
    this.teamId = teamId;
    this.key = key;
    Season.data = null;          // сохранённые расчёты сезона и сочетаний устарели
    Lineups.data = null;
    Home.render();
  },

  // Кнопки лиг (и строка «Матчей: N · рекорд» на экране «Игры»)
  bar(teamId, view) {
    const opts = this.options(teamId);
    const chips = opts.length >= 2;
    if (!chips && view !== 'games') return null;
    const box = mk('div', 'lf');
    if (chips) {
      const sel = this.test(teamId) ? this.key : null;
      const row = mk('div', 'lf__chips');
      const add = (label, key) => {
        const b = mk('button', 'btn btn--sm btn--auto' + (key === sel ? ' btn--active' : ''), label);
        b.addEventListener('click', () => this.set(teamId, key));
        row.appendChild(b);
      };
      add(I18N.t('mapAll'), null);
      opts.forEach(o => add(o.name, o.key));
      box.appendChild(row);
    }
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
