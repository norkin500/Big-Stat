/* =====================================================
   УМНЫЕ ДЕЙСТВИЯ НА ЭКРАНЕ МАТЧА: меньше нажатий.
   Смотрит только на то, что уже записано, и только в момент
   нажатия. Старые записи не меняются. Не уверен: обычное окно.
   ===================================================== */

const Smart = {
  now() {
    Game.sync();
    return { period: Game.period, clockMs: Math.round(Game.clockMs) };
  },

  // Нажата кнопка броска. true: всё ясно, окно выбора игрока не нужно
  shot(ui) {
    const f = ui.flow, now = this.now(), ev = Game.events;
    const direct = (team, id) => { ui.pickShooter(team, id); return true; };

    if (f.pts === 1) {                                           // штрафные
      let i = ev.length - 1;
      while (i >= 0 && ev[i].type === 'sub') i--;
      const last = ev[i];
      if (!last || last.period !== now.period) return false;
      if (last.type === 'foul') {
        if (last.team === 'us') return direct('opp', null);
        f.usOnly = true;
        return false;
      }
      // следующая попытка: часы не шли, бросает тот же
      if (last.type === 'shot' && last.pts === 1 && last.clockMs === now.clockMs) return direct(last.team, last.playerId);
      return false;
    }

    const pend = Game.pendingPass;                               // пас нашего: бросают партнёры
    if (pend && Game.near(pend, now)) { f.usOnly = true; f.skip = pend.playerId; return false; }

    const last = ev[ev.length - 1];                              // пас соперника уже записан ассистом
    if (f.made && last && last.type === 'assist' && last.team === 'opp' && Game.near(last, now)) {
      const before = ev[ev.length - 2];                          // ассист не от уже записанного броска
      if (!(before && before.type === 'shot' && before.team === 'opp' && before.made && Game.near(before, last))) {
        return direct('opp', null);
      }
    }
    return false;
  },

  // Потеря соперника уже записана вместе с перехватом: второй раз не считаем
  duplicate(a, team) {
    const last = Game.events[Game.events.length - 1];
    return a.type === 'turnover' && team === 'opp' && !!last && !!last.auto && Game.near(last, this.now());
  },

  // После записи действия
  after(ui, a, team) {
    const ev = Game.events, done = ev[ev.length - 1], before = ev[ev.length - 2];
    if (team !== 'us') return;
    if (a.type === 'steal') {                                    // перехват: соперник потерял мяч
      if (before && before.type === 'turnover' && before.team === 'opp' && Game.near(before, done)) return;
      Game.addEvent('turnover', { team: 'opp', playerId: null, auto: true });
    }
    if (a.type === 'block') {                                    // блок без промаха: где бросал соперник
      for (let i = ev.length - 2; i >= 0 && Game.near(ev[i], done); i--) {
        if (ev[i].type === 'shot') { if (ev[i].team === 'opp' && !ev[i].made) return; break; }
      }
      ui.flow = { pts: 2, made: false, team: 'opp', playerId: null, done: false, clockMs: done.clockMs, byPoint: true };
      ui.showCourt();
    }
  },

  // 2 или 3 очка по точке на площадке
  ptsAt(p) {
    const x = p.x * Court.VW - Court.M, y = p.y * Court.VH - Court.M;
    const three = y <= 299 ? (x < 90 || x > 1410) : Math.hypot(x - 750, y - 157.5) > 675;
    return three ? 3 : 2;
  }
};
