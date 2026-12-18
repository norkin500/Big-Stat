/* =====================================================
   РАСШИРЕННАЯ СТАТИСТИКА КОМАНДЫ: мы и соперник.
   Считается из журнала матча (events). Один матч или сезон
   (несколько матчей): проценты и показатели всегда считаются
   по СУММАМ, а не как среднее процентов по матчам.
   Защита команды это цифры соперника: его очки на владение
   показывают, сколько позволяет наша защита.
   Владения: бросок + 0,44 × штрафные − подборы в нападении + потери.
   Темп: владения на 40 минут игрового времени (среднее двух команд).
   ===================================================== */

const Advanced = {
  POSS_FT: 0.44,   // доля штрафных, которые заканчивают владение
  PACE_MIN: 40,    // темп считается на 40 минут

  // Строки блока. k: поле из side(), kind: как показывать число
  ROWS: [
    { key: 'advPoss',  k: 'poss',  kind: 'poss' },
    { key: 'advPace',  k: 'pace',  kind: 'pace' },
    { key: 'advPpp',   k: 'ppp',   kind: 'ppp' },
    { key: 'advEfg',   k: 'efg',   kind: 'pct' },
    { key: 'advTs',    k: 'ts',    kind: 'pct' },
    { key: 'advTov',   k: 'tov',   kind: 'per100' },
    { key: 'advOreb',  k: 'oreb',  kind: 'pct' },
    { key: 'advDreb',  k: 'dreb',  kind: 'pct' },
    { key: 'advAst',   k: 'ast',   kind: 'pct' },
    { key: 'advAstTo', k: 'astTo', kind: 'ratio' },
    { key: 'advFtr',   k: 'ftr',   kind: 'ratio' },
    { key: 'advTp',    k: 'tp',    kind: 'pct' }
  ],

  // Сколько минут шёл матч: по табло в конце или по последнему событию (что больше)
  minutes(rec) {
    let t = Game.elapsedMs(rec.period || 1, rec.clockMs || 0);
    rec.events.forEach(e => { t = Math.max(t, Game.elapsedMs(e.period, e.clockMs)); });
    return t / 60000;
  },

  // Показатели одной стороны. a: её итоги, b: итоги соперника (Matchup.calc)
  side(a, b) {
    const fga = a.a2 + a.a3, fgm = a.m2 + a.m3;
    const poss = fga + this.POSS_FT * a.a1 - a.oreb + a.to;
    const div = (x, y) => (y > 0 ? x / y : null);
    return {
      poss: poss,
      ppp: div(a.pts, poss),                                        // очки на владение
      efg: div((fgm + 0.5 * a.m3) * 100, fga),                      // точность с поправкой на трёшки
      ts: div(a.pts * 100, 2 * (fga + this.POSS_FT * a.a1)),        // истинная реализация (с штрафными)
      tov: div(a.to * 100, poss),                                   // потери на 100 владений
      oreb: div(a.oreb * 100, a.oreb + b.dreb),                     // доля своих промахов, подобранных в нападении
      dreb: div(a.dreb * 100, a.dreb + b.oreb),                     // доля промахов соперника, подобранных в защите
      ast: div(a.ast * 100, fgm),                                   // какая доля попаданий с передачи
      astTo: div(a.ast, a.to),
      ftr: div(a.a1, fga),                                          // штрафные на бросок с игры
      tp: div(a.a3 * 100, fga)                                      // доля трёшек в бросках
    };
  },

  // Обе стороны по списку матчей
  calc(recs) {
    const events = [].concat(...recs.map(r => r.events));
    const mins = recs.reduce((s, r) => s + this.minutes(r), 0);
    const us = Matchup.calc(events, 'us');
    const opp = Matchup.calc(events, 'opp');
    const A = this.side(us, opp), B = this.side(opp, us);
    A.pace = B.pace = mins > 0 ? (A.poss + B.poss) / 2 * this.PACE_MIN / mins : null;
    return { us: A, opp: B, n: recs.length };
  },

  fmt(v, kind, n) {
    if (v === null || v === undefined || !isFinite(v)) return '-';
    const dec = { poss: n > 1 ? 1 : 0, pace: 1, ppp: 2, pct: 1, per100: 1, ratio: 2 }[kind];
    const x = kind === 'poss' ? v / n : v;                          // владения: в среднем за игру
    return x.toLocaleString(I18N.current, { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (kind === 'pct' ? '%' : '');
  },

  // recs: матчи (записи), oppLabel: подпись соперника (в сезоне «Соперники»)
  build(recs, oppLabel) {
    const d = this.calc(recs);
    const sec = mk('div', 'mt');
    sec.append(mk('div', 'mt__title', I18N.t('advTitle')),
      mk('div', 'mt__sub', (d.n > 1 ? I18N.t('advNote') + '. ' : '') + I18N.t('advSub')));

    const names = mk('div', 'mt__names');
    names.append(mk('span', 'mt__name--us', Matchup.ourName(recs[0])), mk('span', 'mt__name--opp', oppLabel));
    sec.appendChild(names);

    this.ROWS.forEach(r => {
      const a = d.us[r.k], b = d.opp[r.k];
      const row = mk('div', 'mt__row');
      row.appendChild(mk('div', 'mt__label', I18N.t(r.key)));
      const bar = mk('div', 'mt__bar');
      if (a !== null && b !== null && a + b > 0) {
        const sa = mk('span', 'mt__seg mt__seg--us');
        const sb = mk('span', 'mt__seg mt__seg--opp');
        sa.style.flexGrow = a;
        sb.style.flexGrow = b;
        bar.append(sa, sb);
      }
      const line = mk('div', 'mt__line');
      line.append(
        mk('span', 'mt__val mt__val--us', this.fmt(a, r.kind, d.n)),
        bar,
        mk('span', 'mt__val mt__val--opp', this.fmt(b, r.kind, d.n))
      );
      row.appendChild(line);
      sec.appendChild(row);
    });
    return sec;
  }
};
