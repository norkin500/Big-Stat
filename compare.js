/* =====================================================
   СРАВНЕНИЕ ДВУХ ИГРОКОВ одной команды (из профиля).
   Средние за игру, расширенная статистика и две карты бросков.
   Действует выбранный фильтр лиг. Лучшее значение выделено.
   ===================================================== */

Icon.paths.users = '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0"/><path d="M16 4.8a3.5 3.5 0 010 6.4M18 14.2a6.5 6.5 0 013.5 5.8"/>';

const Compare = {
  other: null,      // id второго игрока (первый: Home.gid)
  filter: 0,        // карты: 0 = все, 2, 3
  mode: 'dots',     // 'dots' | 'zones' | 'heat'

  button(teamId, p) {
    const b = Icon.btn('btn btn--fixed', 'users');
    b.addEventListener('click', () => this.pick(teamId, p.id));
    return b;
  },

  // Окно «С кем сравнить»: игроки с матчами
  pick(teamId, pid) {
    const grid = mk('div', 'metric-list');
    Season.collect(teamId).rows.filter(r => r.gp && r.id !== pid).forEach(r => {
      const b = mk('button', 'btn', '#' + r.info.num + ' ' + Team.shortName(r.info));
      b.addEventListener('click', () => { Modal.close(); this.other = r.id; Home.show('compare', teamId, pid); });
      grid.appendChild(b);
    });
    Modal.open([mk('div', 'modal__title', I18N.t('cmpPick')), grid]);
  },

  head(teamId, r) {
    const col = mk('div', 'cmp__player');
    col.append(Images.apply(mk('div', 'team-card__logo', (Team.shortName(r.info)[0] || '?').toUpperCase()), 'player:' + teamId + ':' + r.id, 'photo'),
      mk('div', 'cmp__name', '#' + r.info.num + ' ' + Team.shortName(r.info)));
    return col;
  },

  // Строка: a и b это { v: число для сравнения (null: нет), text }
  row(label, a, b, low) {
    const row = mk('div', 'mt__row');
    const known = a.v !== null && b.v !== null;
    const cls = (x, y) => (!known || x.v === y.v ? '' : ((x.v > y.v) !== !!low ? ' cmp-win' : ' cmp-lose'));
    const bar = mk('div', 'mt__bar');
    if (known && a.v >= 0 && b.v >= 0 && a.v + b.v > 0) {
      const sa = mk('span', 'mt__seg cmp-seg--a'), sb = mk('span', 'mt__seg cmp-seg--b');
      sa.style.flexGrow = a.v;
      sb.style.flexGrow = b.v;
      bar.append(sa, sb);
    }
    const line = mk('div', 'mt__line');
    line.append(mk('span', 'mt__val' + cls(a, b), a.text), bar, mk('span', 'mt__val mt__val--opp cmp-right' + cls(b, a), b.text));
    row.append(mk('div', 'mt__label', label), line);
    return row;
  },

  // Средние за игру
  basic(sec, A, B) {
    const signed = x => (x > 0 ? '+' : '') + Season.loc(x, 1);
    const num = get => r => { const v = get(r) / r.gp; return { v: v, text: Season.loc(v, 1) }; };
    const shot = (m, a) => r => {
      const x = m(r), y = a(r);
      return { v: y ? x / y : null, text: Season.loc(x / r.gp, 1) + '-' + Season.loc(y / r.gp, 1) + ' (' + Stats.fmtPct(x, y) + ')' };
    };
    [['pfGames', r => ({ v: null, text: String(r.gp) })],
     ['pfMinutes', r => ({ v: r.min / r.gp, text: Stats.fmtMin(r.min / r.gp) })],
     ['mPts', num(r => r.pts)],
     ['tFg', shot(r => r.m2 + r.m3, r => r.a2 + r.a3)],
     ['t2p', shot(r => r.m2, r => r.a2)],
     ['tTp', shot(r => r.m3, r => r.a3)],
     ['tFt', shot(r => r.m1, r => r.a1)],
     ['tReb', num(r => r.dreb + r.oreb)],
     ['tAst', num(r => r.ast)],
     ['pfPotential', num(r => r.potential)],
     ['tStl', num(r => r.stl)],
     ['tBlk', num(r => r.blk)],
     ['tTo', num(r => r.to), true],
     ['tFoul', num(r => r.foul), true],
     ['stPm', r => ({ v: r.pm / r.gp, text: signed(r.pm / r.gp) })],
     ['stEff', num(r => Stats.eff(r))]
    ].forEach(([key, get, low]) => sec.appendChild(this.row(I18N.t(key), get(A), get(B), low)));
  },

  advanced(sec, teamId, A, B) {
    const data = [A, B].map(r => {
      const d = PlayerAdv.collect(teamId, r.id);
      const enough = d.onMs >= PlayerAdv.MIN_MS;
      const on = enough && d.offMs >= PlayerAdv.MIN_MS ? PlayerAdv.net(d.on) : null;
      const off = on === null ? null : PlayerAdv.net(d.off);
      return { m: PlayerAdv.metrics(d, r.id), enough: enough, diff: off === null ? null : on - off };
    });
    const val = (d, k, kind) => {
      const v = d.enough ? d.m[k] : null;
      return { v: v, text: v === null ? '-' : Advanced.fmt(v, kind, 1) };
    };
    [['advTs', 'ts', 'pct'], ['advEfg', 'efg', 'pct'], ['pfUsg', 'usg', 'pct'], ['pfAstPct', 'ast', 'pct'],
     ['advAstTo', 'astTo', 'ratio'], ['pfTovPct', 'tov', 'pct', true], ['pfOrebPct', 'oreb', 'pct'],
     ['pfDrebPct', 'dreb', 'pct'], ['pfTrbPct', 'trb', 'pct']
    ].forEach(([key, k, kind, low]) => sec.appendChild(this.row(I18N.t(key), val(data[0], k, kind), val(data[1], k, kind), low)));
    const diff = d => ({ v: d.diff, text: d.diff === null ? '-' : (d.diff > 0 ? '+' : '') + Season.loc(d.diff, 1) });
    sec.appendChild(this.row(I18N.t('pfDiff'), diff(data[0]), diff(data[1])));
  },

  maps(teamId, players) {
    const sec = mk('div', 'mt');
    const redo = () => sec.replaceWith(this.maps(teamId, players));
    sec.appendChild(mk('div', 'mt__title', I18N.t('mapTitle')));
    const group = (items, current, set) => {
      const box = mk('div', 'btn-row shotmap__filters');
      items.forEach(([v, text]) => {
        const b = mk('button', 'btn btn--sm' + (current === v ? ' btn--active' : ''), text);
        b.addEventListener('click', () => { set(v); redo(); });
        box.appendChild(b);
      });
      return box;
    };
    const bar = mk('div', 'shotmap__bar');
    bar.append(group([[0, I18N.t('mapAll')], [2, '2pt'], [3, '3pt']], this.filter, v => { this.filter = v; }),
      group([['dots', I18N.t('mapDots')], ['zones', I18N.t('mapZones')], ['heat', I18N.t('mapHeat')]], this.mode, v => { this.mode = v; }));
    sec.appendChild(bar);

    const cols = mk('div', 'shotmap' + (this.mode === 'zones' ? ' shotmap--zones' : ''));
    const all = Zones.allShots(teamId);
    players.forEach(r => {
      const list = Profile.shots(teamId, r.id).filter(e => !this.filter || e.pts === this.filter);
      const sum = Stats.shotSummary(list);
      const text = [2, 3].filter(k => !this.filter || this.filter === k)
        .map(k => I18N.t('mapSummary', { k: k, m: sum[k].m, a: sum[k].a })).join('  ·  ');
      const col = mk('div', 'shotmap__col');
      const box = mk('div', 'court-box');
      col.append(mk('div', 'map__label', '#' + r.info.num + ' ' + Team.shortName(r.info)), box, mk('div', 'map__summary', text));
      cols.appendChild(col);
      const court = Court.create(box);
      if (this.mode === 'zones') Zones.draw(court, list, all);
      else if (this.mode === 'heat') Zones.heat(court, list);
      else court.showShots(list, '--shotmap-mark-radius');
    });
    sec.appendChild(cols);
    if (this.mode === 'zones') sec.appendChild(Zones.legend());
    if (this.mode === 'heat') sec.appendChild(Zones.heatLegend());
    return sec;
  },

  build() {
    const teamId = Home.id;
    const rows = Season.collect(teamId).rows;
    const A = rows.find(r => r.id === Home.gid), B = rows.find(r => r.id === this.other);
    const back = () => Home.show('profile', teamId, Home.gid);
    const w = mk('div', 'menu');
    w.appendChild(Home.head(I18N.t('cmpTitle'), back, this.button(teamId, { id: Home.gid })));
    const body = mk('div', 'match');
    w.appendChild(body);
    if (!A || !B || !A.gp || !B.gp) {                  // в выбранной лиге у кого-то нет матчей
      body.appendChild(mk('p', 'hint', I18N.t('seasonEmpty')));
      return w;
    }
    const top = mk('div', 'cmp');
    top.append(this.head(teamId, A), this.head(teamId, B));
    const basic = mk('div', 'mt');
    basic.appendChild(mk('div', 'mt__title', I18N.t('seasonAvg')));
    this.basic(basic, A, B);
    const adv = mk('div', 'mt');
    adv.appendChild(mk('div', 'mt__title', I18N.t('advTitle')));
    this.advanced(adv, teamId, A, B);
    body.append(top, basic, adv, this.maps(teamId, [A, B]));
    return w;
  }
};
