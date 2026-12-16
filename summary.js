/* =====================================================
   СВОДКА МАТЧА: плитки с цифрами нашей команды.
   Считается из журнала матча (events), живая игра не нужна.
   Дальше сюда добавятся матчап, четверти и график.
   ===================================================== */

const Summary = {
  // Итоги нашей команды по журналу
  totals(events) {
    const t = { fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, foul: 0, stl: 0, to: 0, blk: 0, ast: 0 };
    events.forEach(e => {
      if (e.team !== 'us') return;
      if (e.type === 'shot') {
        if (e.pts === 1) {
          t.fta++;
          if (e.made) t.ftm++;
        } else {
          t.fga++;
          if (e.made) t.fgm++;
          if (e.pts === 3) { t.tpa++; if (e.made) t.tpm++; }
        }
      }
      else if (e.type === 'rebound') t[e.kind === 'off' ? 'oreb' : 'dreb']++;
      else if (e.type === 'foul') t.foul++;
      else if (e.type === 'steal') t.stl++;
      else if (e.type === 'turnover') t.to++;
      else if (e.type === 'block') t.blk++;
      else if (e.type === 'assist') t.ast++;
    });
    return t;
  },

  // Плитки: броски показывают «попал-всего», тап переключает на проценты
  buildTiles(events) {
    const t = this.totals(events);
    const pct = (m, a) => (a ? Math.round(m / a * 100) + '%' : '-');
    const defs = [
      { key: 'tFg', text: t.fgm + '-' + t.fga, alt: pct(t.fgm, t.fga) },
      { key: 'tTp', text: t.tpm + '-' + t.tpa, alt: pct(t.tpm, t.tpa) },
      { key: 'tFt', text: t.ftm + '-' + t.fta, alt: pct(t.ftm, t.fta) },
      { key: 'tReb', text: t.oreb + t.dreb },
      { key: 'tOreb', text: t.oreb },
      { key: 'tDreb', text: t.dreb },
      { key: 'tFoul', text: t.foul },
      { key: 'tStl', text: t.stl },
      { key: 'tTo', text: t.to },
      { key: 'tBlk', text: t.blk },
      { key: 'tAst', text: t.ast }
    ];
    const grid = mk('div', 'tiles');
    defs.forEach(d => {
      const tile = mk(d.alt ? 'button' : 'div', 'tile' + (d.alt ? ' tile--tap' : ''));
      const val = mk('span', 'tile__value', d.text);
      tile.append(val, mk('span', 'tile__label', I18N.t(d.key)));
      if (d.alt) {
        let alt = false;
        tile.addEventListener('click', () => {
          alt = !alt;
          val.textContent = alt ? d.alt : d.text;
        });
      }
      grid.appendChild(tile);
    });
    return grid;
  }
};
