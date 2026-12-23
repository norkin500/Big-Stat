/* =====================================================
   КАРТЫ БРОСКОВ НА СТРАНИЦЕ «СВОДКА»: два корта рядом.
   Слева наши (вся команда или один игрок), справа соперник.
   Броски двух команд никогда не смешиваются.
   Фильтр «Все / 2pt / 3pt» общий для обоих кортов.
   Данные из журнала матча (rec.events), живая игра не нужна.
   ===================================================== */

const Shotmap = {
  recId: null,
  filter: 0,          // 0 = все, 2, 3
  playerId: null,     // null = вся команда
  mode: 'dots',       // 'dots' точки | 'zones' зоны
  base: [],           // с чем сравнивать зоны  

  // Броски команды (2pt и 3pt) с учётом фильтра и игрока
  list(rec, team, pid) {
    return rec.events.filter(e => {
      if (e.type !== 'shot' || e.team !== team || e.pts === 1) return false;
      if (team === 'us' && pid != null && e.playerId !== pid) return false;
      if (this.filter && e.pts !== this.filter) return false;
      return true;
    });
  },

  summaryText(list) {
    const sum = Stats.shotSummary(list);
    const parts = [];
    [2, 3].forEach(k => {
      if (this.filter && this.filter !== k) return;
      parts.push(I18N.t('mapSummary', { k: k, m: sum[k].m, a: sum[k].a }));
    });
    return parts.join('  ·  ');
  },

  // Окно выбора: вся команда или игрок
  pickPlayer(rec, onPick) {
    const grid = mk('div', 'metric-list');
    const add = (label, id) => {
      const on = id === this.playerId;
      const b = mk('button', 'btn' + (on ? ' btn--active' : ''), label);
      b.addEventListener('click', () => { this.playerId = id; Modal.close(); onPick(); });
      grid.appendChild(b);
    };
    add(I18N.t('mapTeam'), null);
    Matchup.players(rec).forEach(p => add('#' + p.num + ' ' + Team.shortName(p), p.id));
    Modal.open([mk('div', 'modal__title', I18N.t('smPickPlayer')), grid]);
  },

  // Колонка: подпись, корт, сводка
  column(label, labelCls, list, onLabel) {
    const col = mk('div', 'shotmap__col');
    const head = onLabel ? mk('button', labelCls, label) : mk('div', labelCls, label);
    if (onLabel) head.addEventListener('click', onLabel);
    const box = mk('div', 'court-box');
    col.append(head, box, mk('div', 'map__summary', this.summaryText(list)));
    const court = Court.create(box);
    if (this.mode === 'zones') Zones.draw(court, list, this.base);
    else if (this.mode === 'heat') Zones.heat(court, list);    
    else court.showShots(list, '--shotmap-mark-radius');
    return col;
  },

  build(rec) {
    if (this.recId !== rec.id) { this.recId = rec.id; this.filter = 0; this.playerId = null; }
    const sec = mk('div', 'mt');
    const redo = () => sec.replaceWith(this.build(rec));
    sec.appendChild(mk('div', 'mt__title', I18N.t('mapTitle')));

    const filters = mk('div', 'btn-row shotmap__filters');
    [[0, I18N.t('mapAll')], [2, '2pt'], [3, '3pt']].forEach(([f, text]) => {
      const b = mk('button', 'btn btn--sm' + (this.filter === f ? ' btn--active' : ''), text);
      b.addEventListener('click', () => { this.filter = f; redo(); });
      filters.appendChild(b);
    });
    sec.appendChild(filters);

    const modes = mk('div', 'btn-row shotmap__filters');
    [['dots', 'mapDots'], ['zones', 'mapZones'], ['heat', 'mapHeat']].forEach(([m, key]) => {
      const b = mk('button', 'btn btn--sm' + (this.mode === m ? ' btn--active' : ''), I18N.t(key));
      b.addEventListener('click', () => { this.mode = m; redo(); });
      modes.appendChild(b);
    });
    const bar = mk('div', 'shotmap__bar');
    bar.append(filters, modes);
    sec.appendChild(bar);
    this.base = Zones.baseShots(rec);    

    const p = this.playerId != null ? rec.snapshot.players.find(x => x.id === this.playerId) : null;
    const usLabel = p ? '#' + p.num + ' ' + Team.shortName(p) : Matchup.ourName(rec);
    const cols = mk('div', 'shotmap' + (this.mode === 'zones' ? ' shotmap--zones' : ''));
    cols.append(
      this.column(usLabel, 'map__label map__label--btn', this.list(rec, 'us', this.playerId), () => this.pickPlayer(rec, redo)),
      this.column(Home.oppOf(rec), 'map__label map__label--opp', this.list(rec, 'opp'), null)
    );
    sec.appendChild(cols);
    if (this.mode === 'zones') sec.appendChild(Zones.legend());   
    if (this.mode === 'heat') sec.appendChild(Zones.heatLegend());     
    return sec;
  }
};
