/* =====================================================
   ИГРА: таймер, счёт, фолы, журнал событий, Undo.
   Журнал (Game.events) — главный источник данных:
   счёт и фолы считаются из него. На следующих шагах из него
   же будут считаться статистика игроков, MIN, +/- и экспорт.
   Каждое событие: id, type, period, clockMs (время на табло).
   ===================================================== */

const Game = {
  // Настройки игры (меняются здесь)
  config: {
    periodMs: 10 * 60 * 1000,     // длина периода: 10 минут
    overtimeMs: 5 * 60 * 1000,    // длина овертайма: 5 минут
    regularPeriods: 4,            // основных периодов
    foulLimit: 5,                 // командных фолов до «штрафных»
    rosterMax: 12                 // максимум игроков в заявке на игру                  // командных фолов до «штрафных»
  },

  period: 1,
  clockMs: 0,        // сколько осталось на табло
  running: false,
  lastTick: 0,
  events: [],
  onCourt: [],       // id игроков на площадке (пятёрка)
  startLineup: [],   // стартовая пятёрка (нужна для MIN и +/-)
  roster: [],        // заявка на игру (id игроков)
  venue: 'home',     // 'home' | 'away' (для статистики дома и на выезде)
  league: '',        // лига матча (у каждого матча своя)
  id: null,          // id матча (null: матч не идёт)
  status: 'live',    // 'live' | 'done'
  teamId: null,
  created: 0,
  snapshot: null,    // снимок состава: { name, players: [...] }
  nextId: 1,
  viewOnly: false,   // true: матч открыт для просмотра, ничего не сохраняем
  onChange: null,    // сюда app.js подключает перерисовку
  pendingPass: null, // пас ждёт броска: { playerId, period, clockMs }. В журнал не пишется, пока не связан с броском
  PASS_GAP_MS: 8000, // пас и бросок связываются, если между ними не больше 8 секунд игрового времени  

  init() {
    this.clockMs = this.periodLength(1);
    this.changed();
  },

    changed() {
    if (this.id !== null && !this.viewOnly) this.save();
    if (this.onChange) this.onChange();
  },

  periodLength(p) {
    return p <= this.config.regularPeriods ? this.config.periodMs : this.config.overtimeMs;
  },

  // Пересчитать табло по прошедшему времени
  sync() {
    if (!this.running) return;
    const now = performance.now();
    this.clockMs = Math.max(0, this.clockMs - (now - this.lastTick));
    this.lastTick = now;
    if (this.clockMs === 0) this.running = false;
  },

  // Старт / пауза
  toggle() {
    this.sync();
    if (this.running) {
      this.running = false;
    } else if (this.clockMs > 0) {
      this.running = true;
      this.lastTick = performance.now();
    }
    this.changed();
  },

  // Новый период: табло сбрасывается на полную длину, время стоит
  setPeriod(p) {
    this.running = false;
    this.period = p;
    this.clockMs = this.periodLength(p);
    this.changed();
  },

  // Ручная подгонка времени (только на паузе)
  setClock(ms) {
    this.sync();
    this.clockMs = Math.min(Math.max(ms, 0), this.periodLength(this.period));
    this.changed();
  },

  // Записать событие в журнал с текущим временем табло
    addEvent(type, data) {
    this.sync();
    const e = Object.assign({
      id: this.nextId++,
      type: type,
      period: this.period,
      clockMs: Math.round(this.clockMs)
    }, data || {});
    const pend = this.pendingPass;
    this.pendingPass = null;                         // любое другое событие обрывает ожидание паса
    this.events.push(e);
    if (pend && this.isLinkShot(e) && pend.playerId !== e.playerId && this.near(pend, e)) {
      this.pushLinked(pend.playerId, e, 'shot');
    }
    this.changed();
  },

  // ---------- Пас: ассист и потенциальный ассист ----------
  // Бросок нашей команды на 2 или 3 очка, с которым можно связать пас
  isLinkShot(e) {
    return e.type === 'shot' && e.team === 'us' && (e.pts === 2 || e.pts === 3) && e.playerId != null;
  },

  // Не дальше PASS_GAP_MS по игровому времени, в одном периоде
  near(a, b) {
    return a.period === b.period && Math.abs(a.clockMs - b.clockMs) <= this.PASS_GAP_MS;
  },

  hasLink(shot) { return this.events.some(x => x.shotId === shot.id); },

  // Бросок попал: ассист, мимо: потенциальный ассист. by: что нажато последним ('shot' или 'pass')
  pushLinked(passerId, shot, by) {
    this.events.push({
      id: this.nextId++,
      type: shot.made ? 'assist' : 'potential',
      period: shot.period,
      clockMs: shot.clockMs,
      team: 'us',
      playerId: passerId,
      shotId: shot.id,
      by: by
    });
  },

  // Нажат «пас»: если только что был наш бросок, связываем сразу, иначе ждём бросок
  pass(playerId) {
    this.sync();
    const now = { period: this.period, clockMs: Math.round(this.clockMs) };
    const last = this.events[this.events.length - 1];
    if (last && this.isLinkShot(last) && last.playerId !== playerId && !this.hasLink(last) && this.near(now, last)) {
      this.pendingPass = null;
      this.pushLinked(playerId, last, 'pass');
    } else {
      this.pendingPass = { playerId: playerId, period: now.period, clockMs: now.clockMs };
    }
    this.changed();
  },

  undo() {
    if (this.pendingPass) {                          // сначала отменяется пас, который ждёт броска
      this.pendingPass = null;
      this.changed();
      return;
    }
    if (!this.events.length) return;
    const e = this.events.pop();
    if (e.auto && this.events.length) this.events.pop();   // потеря от перехвата отменяется вместе с ним    
    if (e.type === 'sub') {
      const i = this.onCourt.indexOf(e.inId);
      if (i >= 0) this.onCourt[i] = e.outId;
    }
    // Откат броска, к которому пас был привязан после броска: убирается и бросок, пас снова ждёт
    if (e.shotId !== undefined && e.by === 'shot') {
      const k = this.events.findIndex(x => x.id === e.shotId);
      if (k >= 0) this.events.splice(k, 1);
      this.pendingPass = { playerId: e.playerId, period: e.period, clockMs: e.clockMs };
    }
    this.changed();
  },

   // Счёт считается из журнала
  score() {
    let us = 0, opp = 0;
    this.events.forEach(e => {
      if (e.type === 'shot' && e.made) {
        if (e.team === 'us') us += e.pts; else opp += e.pts;
      }
    });
    return { us: us, opp: opp };
  },

  // Новая игра: всё с нуля
  reset() {
    this.pendingPass = null;
    this.running = false;
    this.viewOnly = false;
    this.period = 1;
    this.clockMs = this.periodLength(1);
    this.events = [];
    this.nextId = 1;
    this.onCourt = [];
    this.startLineup = [];
    this.roster = [];
    this.league = '';
    this.id = null;
    this.snapshot = null;
    this.changed();
  },

  // Командные фолы команды ('us' / 'opp') в текущем периоде
  teamFouls(team) {
    return this.events.filter(e => e.type === 'foul' && e.team === team && e.period === this.period).length;
  },

  // Замена: outId уходит, inId выходит на площадку
  substitute(outId, inId) {
    const i = this.onCourt.indexOf(outId);
    if (i < 0) return;
    this.onCourt[i] = inId;
    this.addEvent('sub', { outId: outId, inId: inId });
  },

  // Записать матч на телефон
  save() {
    if (this.id === null) return;
    Games.put({
      id: this.id, teamId: this.teamId, status: this.status,
      created: this.created, updated: Date.now(),
      oppName: Team.oppName, venue: this.venue, league: this.league, snapshot: this.snapshot,
      roster: this.roster, startLineup: this.startLineup, onCourt: this.onCourt,
      period: this.period, clockMs: Math.round(this.clockMs),
      events: this.events, nextEventId: this.nextId
    });
  },

  // Открыть сохранённый матч (часы на паузе)
  load(rec, viewOnly) {
    const r = JSON.parse(JSON.stringify(rec));
    this.pendingPass = null;
    this.running = false;
    this.viewOnly = !!viewOnly;
    this.id = r.id;
    this.teamId = r.teamId;
    this.status = r.status;
    this.created = r.created;
    this.snapshot = r.snapshot;
    this.venue = r.venue;
    this.league = r.league || '';
    this.roster = r.roster;
    this.startLineup = r.startLineup;
    this.onCourt = r.onCourt;
    this.period = r.period;
    this.clockMs = r.clockMs;
    this.events = r.events;
    this.nextId = r.nextEventId;
    Team.oppName = r.oppName;
    this.changed();
  },

  // Закрыть просмотр матча (ничего не сохраняется)
  closeView() {
    this.reset();
  },

  // Выйти в главное меню, матч остаётся незавершённым
  leave() {
    this.sync();
    this.running = false;
    this.save();
    this.id = null;
    this.snapshot = null;
  },

  // Завершить матч
  finish() {
    this.sync();
    this.running = false;
    this.status = 'done';
    this.save();
    this.id = null;
    this.snapshot = null;
  },

  // Сколько игрового времени прошло от начала игры до момента (период, остаток на табло)
  elapsedMs(period, clockMs) {
    let t = 0;
    for (let p = 1; p < period; p++) t += this.periodLength(p);
    return t + this.periodLength(period) - clockMs;
  },

  // 600000 -> "10:00"
  formatClock(ms) {
    const total = Math.ceil(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  },

  // "9:30" -> миллисекунды; неверный ввод -> null
  parseClock(text) {
    const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text || '');
    if (!m || Number(m[2]) > 59) return null;
    return (Number(m[1]) * 60 + Number(m[2])) * 1000;
  }
};
