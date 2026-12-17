/* =====================================================
   ИСТОРИЯ МАТЧ-АПОВ (шаг 7в): карточка на каждого соперника.
   На карточке: буква (место под логотип), название и рекорд
   против него («победы-поражения»). Внутри карточки: шкалы
   матчапа (Matchup.buildMatchup) по всем завершённым матчам
   с этим соперником: среднее за игру.
   Соперников различаем по названию: без учёта регистра и
   пробелов по краям; показывается написание из последнего
   матча. Матчи без названия соперника пропускаются.
   Считается из журналов матчей, живая игра не нужна.
   ===================================================== */

const Matchups = {
  sel: null,         // ключ выбранного соперника

  keyOf(name) { return String(name || '').trim().toLowerCase(); },

  // Соперники команды: [{ key, name, recs (новые сверху), w, l }]
  collect(teamId) {
    const games = Games.byTeam(teamId).filter(r => r.status === 'done');
    const map = {};
    const rows = [];
    games.forEach(r => {
      const k = this.keyOf(r.oppName);
      if (!k) return;
      let row = map[k];
      if (!row) { row = map[k] = { key: k, name: r.oppName.trim(), recs: [], w: 0, l: 0 }; rows.push(row); }
      row.recs.push(r);
      const s = Games.score(r);
      if (s.us > s.opp) row.w++; else if (s.us < s.opp) row.l++;
    });
    return rows;
  },

  open(teamId) {
    this.sel = null;
    Home.show('mlist', teamId);
  },

  // ---------- Список соперников ----------
  buildList() {
    const w = mk('div', 'menu');
    w.appendChild(Home.head(I18N.t('seasonMatchups'), () => Home.show('season', Home.id), null));
    const rows = this.collect(Home.id);
    if (!rows.length) {
      w.appendChild(mk('p', 'hint', I18N.t('seasonEmpty')));
      return w;
    }
    const box = mk('div', 'games');
    rows.forEach(r => {
      const b = mk('button', 'game-row');
      const info = mk('div', 'game-row__info');
      info.append(mk('div', 'game-title', r.name), mk('div', 'team-card__sub', Games.dateText(r.recs[0])));
        b.append(Images.oppLogo(r.name, false), info,
        mk('div', 'team-card__record', r.w + '-' + r.l), Icon.span('game-row__arrow', 'chevron-right'));
      b.addEventListener('click', () => { this.sel = r.key; Home.show('mdetail', Home.id); });
      box.appendChild(b);
    });
    w.appendChild(box);
    return w;
  },

  // ---------- Матчап с одним соперником ----------
  buildDetail() {
    const row = this.collect(Home.id).find(r => r.key === this.sel);
    if (!row) { Home.view = 'mlist'; return this.buildList(); }
    const w = mk('div', 'menu');
    w.appendChild(Home.head(row.name, () => Home.show('mlist', Home.id), null));
    const body = mk('div', 'match');
    const top = mk('div', 'team-card__top');
    const info = mk('div', 'team-card__info');
    info.append(mk('div', 'team-card__name', row.name), mk('div', 'team-card__record', row.w + '-' + row.l));
    top.append(Images.oppLogo(row.name, true), info);
    body.append(top, Matchup.buildMatchup(row.recs[0], row.recs));
    w.appendChild(body);
    return w;
  }
};
