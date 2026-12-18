/* =====================================================
   РАСШИРЕННАЯ СТАТИСТИКА ИГРОКА (блоки профиля):
   1) «Расширенная статистика»: TS%, eFG%, USG%, AST%, AST/TO,
      TOV%, OREB%, DREB%, TRB% и (если есть потенциальные ассисты)
      процент пасов, ставших ассистом.
   2) «Команда с ним и без него»: разница очков за 100 владений,
      когда игрок на площадке и когда на скамейке.
   Считается по завершённым матчам команды из журнала. Для каждого
   матча события делятся на «пока игрок на площадке» и «пока нет»
   (так же, как MIN и +/- в Stats.computeFrom). Доли (USG%, AST%,
   подборы) считаются от того, что делала команда, пока игрок был
   на площадке. В «без него» входят только матчи, где игрок в заявке.
   Формулы владений и очков на владение берутся из Advanced.
   Вид: плитки (классы tiles и tile), новых стилей нет.
   ===================================================== */

const PlayerAdv = {
  MIN_MS: 20 * 60 * 1000,   // меньше 20 минут на площадке (и на скамейке для on/off): прочерки

  // События матчей игрока, разделённые на «на площадке» / «на скамейке», и минуты
  collect(teamId, pid) {
    const out = { on: [], off: [], onMs: 0, offMs: 0 };
    Games.byTeam(teamId).filter(r => r.status === 'done').forEach(rec => {
      const here = new Set((rec.roster && rec.roster.length) ? rec.roster : rec.snapshot.players.map(p => p.id));
      rec.startLineup.forEach(id => here.add(id));
      rec.events.forEach(e => {
        if (e.type === 'sub') { here.add(e.inId); here.add(e.outId); }
        else if (e.team === 'us' && e.playerId != null) here.add(e.playerId);
      });
      if (!here.has(pid)) return;                         // в матче игрока не было

      const court = new Set(rec.startLineup);
      const end = Game.elapsedMs(rec.period, rec.clockMs);
      let since = court.has(pid) ? 0 : null;
      let ms = 0;
      rec.events.forEach(e => {
        if (e.type === 'sub') {
          const t = Game.elapsedMs(e.period, e.clockMs);
          if (e.outId === pid && since !== null) { ms += Math.max(0, t - since); since = null; }
          court.delete(e.outId);
          court.add(e.inId);
          if (e.inId === pid) since = t;
          return;
        }
        (court.has(pid) ? out.on : out.off).push(e);
      });
      if (since !== null) ms += Math.max(0, end - since);
      out.onMs += ms;
      out.offMs += Math.max(0, end - ms);
    });
    return out;
  },

  // Плитка: значение и подпись (color: цвет значения, необязательно)
  tile(key, text, color) {
    const t = mk('div', 'tile');
    const v = mk('span', 'tile__value', text);
    if (color) v.style.color = color;
    t.append(v, mk('span', 'tile__label', I18N.t(key)));
    return t;
  },

  // Показатели игрока по событиям, пока он на площадке
  metrics(d, pid) {
    const t = Matchup.calc(d.on, 'us');          // команда, пока он на площадке
    const o = Matchup.calc(d.on, 'opp');         // соперник, пока он на площадке
    const p = Matchup.calc(d.on, 'us', pid);     // он сам
    const potential = d.on.filter(e => e.type === 'potential' && e.playerId === pid).length;
    const k = Advanced.POSS_FT;
    const div = (x, y) => (y > 0 ? x / y : null);
    const pFga = p.a2 + p.a3, pFgm = p.m2 + p.m3;
    const used = pFga + k * p.a1 + p.to;                                   // владения, которые он завершил
    const teamUsed = (t.a2 + t.a3) + k * t.a1 + t.to;
    return {
      ts: div(p.pts * 100, 2 * (pFga + k * p.a1)),
      efg: div((pFgm + 0.5 * p.m3) * 100, pFga),
      usg: div(used * 100, teamUsed),
      ast: div(p.ast * 100, (t.m2 + t.m3) - pFgm),
      astTo: div(p.ast, p.to),
      tov: div(p.to * 100, used),
      oreb: div(p.oreb * 100, t.oreb + o.dreb),
      dreb: div(p.dreb * 100, t.dreb + o.oreb),
      trb: div((p.oreb + p.dreb) * 100, t.oreb + t.dreb + o.oreb + o.dreb),
      conv: potential > 0 ? div(p.ast * 100, p.ast + potential) : null
    };
  },

  // Блок «Расширенная статистика» (null: игрок ни разу не выходил на площадку)
  buildAdvanced(teamId, p) {
    const d = this.collect(teamId, p.id);
    if (!d.onMs) return null;
    const enough = d.onMs >= this.MIN_MS;
    const m = this.metrics(d, p.id);
    const f = (v, kind) => (enough ? Advanced.fmt(v, kind, 1) : '-');
    const grid = mk('div', 'tiles tiles--avg');
    [['advTs', m.ts, 'pct'], ['advEfg', m.efg, 'pct'], ['pfUsg', m.usg, 'pct'], ['pfAstPct', m.ast, 'pct'],
     ['advAstTo', m.astTo, 'ratio'], ['pfTovPct', m.tov, 'pct'], ['pfOrebPct', m.oreb, 'pct'],
     ['pfDrebPct', m.dreb, 'pct'], ['pfTrbPct', m.trb, 'pct']].forEach(([key, v, kind]) => {
      grid.appendChild(this.tile(key, f(v, kind)));
    });
    if (m.conv !== null) grid.appendChild(this.tile('pfPassConv', f(m.conv, 'pct')));

    const sec = mk('div', 'mt');
    sec.append(mk('div', 'mt__title', I18N.t('advTitle')), grid);
    if (!enough) sec.appendChild(mk('p', 'hint', I18N.t('pfAdvLow')));
    sec.appendChild(mk('p', 'hint', I18N.t('pfAdvHint')));
    return sec;
  },

  // Разница очков за 100 владений по событиям (null: нет данных)
  net(events) {
    const us = Matchup.calc(events, 'us'), opp = Matchup.calc(events, 'opp');
    const a = Advanced.side(us, opp).ppp, b = Advanced.side(opp, us).ppp;
    return (a === null || b === null) ? null : (a - b) * 100;
  },

  // Блок «Команда с ним и без него» (null: игрока не было ни в одном матче)
  buildOnOff(teamId, p) {
    const d = this.collect(teamId, p.id);
    if (!d.onMs && !d.offMs) return null;
    const enough = d.onMs >= this.MIN_MS && d.offMs >= this.MIN_MS;
    const w = enough ? this.net(d.on) : null;
    const wo = enough ? this.net(d.off) : null;
    const diff = (w === null || wo === null) ? null : w - wo;
    const show = x => {
      if (x === null) return { text: '-', color: '' };
      const pos = x >= 0.05, neg = x <= -0.05;
      return {
        text: (pos ? '+' : '') + Season.loc(x, 1),
        color: pos ? 'var(--color-hit)' : (neg ? 'var(--color-miss)' : '')
      };
    };
    const grid = mk('div', 'tiles tiles--avg');
    [['pfWith', w], ['pfWithout', wo], ['pfDiff', diff]].forEach(([key, x]) => {
      const s = show(x);
      grid.appendChild(this.tile(key, s.text, s.color));
    });
    grid.append(this.tile('pfMinWith', Stats.fmtMin(d.onMs)), this.tile('pfMinWithout', Stats.fmtMin(d.offMs)));

    const sec = mk('div', 'mt');
    sec.append(mk('div', 'mt__title', I18N.t('pfOnOff')), grid);
    if (!enough) sec.appendChild(mk('p', 'hint', I18N.t('pfOnOffLow')));
    sec.appendChild(mk('p', 'hint', I18N.t('pfOnOffSub')));
    return sec;
  }
};
