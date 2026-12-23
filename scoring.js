/* =====================================================
   КАК НАБРАНЫ ОЧКИ («Сводка»): после потерь, второй шанс,
   быстрый отрыв, из краски, со скамейки.
   Всё считается из журнала матча. Виды пересекаются:
   один бросок может попасть в несколько строк.
   ===================================================== */

const Scoring = {
  FAST_MS: 6000,     // быстрый отрыв: до 6 секунд после смены владения

  calc(rec) {
    const zero = () => ({ to: 0, second: 0, fast: 0, paint: 0, bench: 0 });
    const res = { us: zero(), opp: zero() };
    // Состояние владения: to (после потери), second (после подбора в нападении),
    // start (когда получен мяч), fast (фол в быстром отрыве: штрафные тоже считаются)
    const empty = () => ({ to: false, second: false, start: null, fast: false });
    let st = { us: empty(), opp: empty() };
    let period = 0;
    const starters = new Set(rec.startLineup);

    rec.events.forEach(e => {
      if (e.period !== period) { period = e.period; st = { us: empty(), opp: empty() }; }
      const t = Game.elapsedMs(e.period, e.clockMs);
      const me = e.team, other = me === 'us' ? 'opp' : 'us';
      const quick = s => s.start !== null && t - s.start <= this.FAST_MS;
      // Мяч перешёл к команде после потери соперника (перехват и потеря вместе: одна смена)
      const gain = (who, lost) => {
        st[lost] = empty();
        if (!st[who].to) st[who] = { to: true, second: false, start: t, fast: false };
      };

      if (e.type === 'turnover') gain(other, me);
      else if (e.type === 'steal') gain(me, other);
      else if (e.type === 'rebound') {
        st[other] = empty();
        if (e.kind === 'off') { st[me].second = true; st[me].start = null; st[me].fast = false; }
        else st[me] = { to: false, second: false, start: t, fast: false };
      }
      else if (e.type === 'foul') {
        ['us', 'opp'].forEach(k => { if (quick(st[k])) st[k].fast = true; st[k].start = null; });
      }
      else if (e.type === 'shot') {
        st[other] = empty();
        if (!e.made) return;
        const r = res[me], s = st[me];
        if (s.to) r.to += e.pts;
        if (s.second) r.second += e.pts;
        if (e.pts === 1 ? s.fast : quick(s)) r.fast += e.pts;
        if (e.pts === 2 && Zones.zoneOf(e) === 'paint') r.paint += e.pts;
        if (me === 'us' && !starters.has(e.playerId)) r.bench += e.pts;
      }
    });
    return res;
  },

  build(rec) {
    const d = this.calc(rec);
    const sec = mk('div', 'mt');
    const names = mk('div', 'mt__names');
    names.append(mk('span', 'mt__name--us', Matchup.ourName(rec)), mk('span', 'mt__name--opp', Home.oppOf(rec)));
    sec.appendChild(names);

    [['scTo', 'to'], ['scSecond', 'second'], ['scFast', 'fast'], ['scPaint', 'paint'], ['scBench', 'bench']].forEach(([key, k]) => {
      const a = d.us[k], b = k === 'bench' ? null : d.opp[k];     // игроки соперника не записываются
      const row = mk('div', 'mt__row');
      const bar = mk('div', 'mt__bar');
      if (b !== null && a + b > 0) {
        const sa = mk('span', 'mt__seg mt__seg--us'), sb = mk('span', 'mt__seg mt__seg--opp');
        sa.style.flexGrow = a;
        sb.style.flexGrow = b;
        bar.append(sa, sb);
      }
      const line = mk('div', 'mt__line');
      line.append(mk('span', 'mt__val mt__val--us', String(a)), bar,
        mk('span', 'mt__val mt__val--opp', b === null ? '-' : String(b)));
      row.append(mk('div', 'mt__label', I18N.t(key)), line);
      sec.appendChild(row);
    });
    return sec;
  }
};
