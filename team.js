/* =====================================================
   КОМАНДЫ И СОСТАВ: данные, сохранение на телефоне,
   экран «Новая игра» (соперник, пятёрка), окно игрока.
   Здесь же маленькие общие помощники: mk, bindPress, Modal.
   Экраны «Команды» и «Состав» лежат в home.js.
   ===================================================== */

// Быстро создать элемент: mk('div', 'класс', 'текст')
function mk(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}

// Тап и долгое нажатие на одном элементе
function bindPress(el, onTap, onLong) {
  let timer = null;
  let long = false;
  const cancel = () => clearTimeout(timer);
  el.addEventListener('pointerdown', () => {
    long = false;
    timer = setTimeout(() => { long = true; onLong(); }, 500);
  });
  el.addEventListener('pointerup', () => { cancel(); if (!long) onTap(); });
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('pointercancel', cancel);
}

// Всплывающее окно поверх экрана
const Modal = {
  el: null,
  open(children, cls) {
    this.close();
    const wrap = mk('div', 'modal' + (cls ? ' ' + cls : ''));
    const box = mk('div', 'modal__box');
    children.forEach(c => box.appendChild(c));
    wrap.appendChild(box);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) this.close(); });
    document.body.appendChild(wrap);
    this.el = wrap;
  },
  close() {
    if (this.el) { this.el.remove(); this.el = null; }
  }
};

const Team = {
  key: 'bt_teams',
  oldKey: 'bt_team',     // старый формат (одна команда), переносится автоматически
  list: [],              // все команды
  nextTeamId: 1,
  team: null,            // выбранная команда
  oppName: '',           // соперник в новой игре
  venue: 'home',         // 'home' | 'away'
  nextId: 1,             // следующий id игрока

  // Новая пустая команда
  blank(id, name, players, starters) {
    return {
      id: id, name: name, league: '', season: '',
      players: players || [], starters: starters || [], roster: [], opponents: []
    };
  },

  load() {
    try {
      const s = localStorage.getItem(this.key);
      if (s) {
        const d = JSON.parse(s);
        this.list = d.list || [];
        this.nextTeamId = d.nextTeamId || 1;
      } else {
        const o = localStorage.getItem(this.oldKey);
        if (o) {
          const d = JSON.parse(o);
          this.list.push(this.blank(1, (d.ourName || '').trim() || I18N.t('ourTeam'), d.players, d.starters));
          this.nextTeamId = 2;
          this.save();
        }
      }
    } catch (e) {}
    this.list.forEach(t => {
      const ids = t.players.map(p => p.id);
      t.starters = t.starters.filter(id => ids.includes(id));
      t.opponents = t.opponents || [];
      t.roster = (t.roster || []).filter(id => ids.includes(id));
      t.starters = t.starters.filter(id => t.roster.includes(id));
    });
  },

  save() {
    try {
      localStorage.setItem(this.key, JSON.stringify({ list: this.list, nextTeamId: this.nextTeamId }));
    } catch (e) {}
  },

  // Выбрать команду для работы
  use(id) {
    this.team = this.list.find(t => t.id === id) || null;
    this.oppName = '';
    this.venue = 'home';
    this.step = 1;         // 1: соперник, 2: заявка на игру, 3: стартовая пятёрка
    this.matchLeague = League.defaultFor(id);   // лига матча: как в прошлый раз
    this.matchDate = League.today();            // дата матча: сегодня
    const ids = this.team ? this.team.players.map(p => p.id) : [];
    // id игрока не повторяется никогда: учитываем и удалённых игроков из сохранённых матчей
    const old = [];
    Games.list.forEach(r => {
      if (this.team && r.teamId === this.team.id && r.snapshot) r.snapshot.players.forEach(p => old.push(p.id));
    });
    const kept = this.team && this.team.nextPlayerId ? this.team.nextPlayerId - 1 : 0;
    this.nextId = Math.max(0, kept, ...ids, ...old) + 1;
  },

  // Во время матча имена берутся из снимка состава, а не из команды
  pool() { return Game.id !== null ? Game.snapshot.players : (this.team ? this.team.players : []); },
  player(id) { return this.pool().find(p => p.id === id); },
  ourName() {
    const n = Game.id !== null ? Game.snapshot.name : (this.team ? this.team.name : null);
    if (n === null) return '';
    return n.trim() || I18N.t('ourTeam');
  },
  oppDisplay() { return this.oppName.trim() || I18N.t('opponent'); },

  // "Rok Jan" -> "R. Jan"
  shortName(p) {
    const f = (p.first || '').trim();
    const l = (p.last || '').trim();
    if (f && l) return f[0] + '. ' + l;
    return l || f;
  },

  // Игроки по возрастанию номера
  sorted() {
    return this.pool().slice().sort((a, b) => {
      const x = parseInt(a.num, 10), y = parseInt(b.num, 10);
      if (isNaN(x) || isNaN(y)) return String(a.num).localeCompare(String(b.num));
      return x - y;
    });
  },

  // Запомнить соперника (для быстрого выбора в следующий раз)
  rememberOpp() {
    const n = this.oppName.trim();
    if (!n) return;
    const same = this.team.opponents.find(x => x.toLowerCase() === n.toLowerCase());
    if (same) { this.oppName = same; return; }
    this.team.opponents.push(n);
    this.save();
  },

    toggleStarter(id) {
    const s = this.team.starters;
    const i = s.indexOf(id);
    if (i >= 0) s.splice(i, 1);
    else if (s.length < 5) s.push(id);
    this.save();
    this.render();
  },

  // Заявка на игру: добавить / убрать игрока
  toggleRoster(id) {
    const t = this.team;
    const i = t.roster.indexOf(id);
    if (i >= 0) {
      t.roster.splice(i, 1);
      t.starters = t.starters.filter(x => x !== id);
    } else if (t.roster.length < Game.config.rosterMax) {
      t.roster.push(id);
    }
    this.save();
    this.render();
  },

  // Экран «Новая игра»: шаг 1 (заявка, соперник), шаг 2 (пятёрка)
    // Экран «Новая игра» рисует Setup (setup.js): 1 соперник, 2 заявка, 3 пятёрка
  render() { Setup.render(); },

  // Экран «Добавить / изменить игрока» (p = null: новый). back: куда вернуться
  editPlayer(p, back) { Home.startPlayerEdit(p, back); },

  // Из экрана «Новая игра»: запомнить прокрутку, после экрана игрока вернуться сюда
  editFromSetup(p) {
    const c = document.querySelector('#screenSetup .cards');
    this.setupTop = c ? c.scrollTop : 0;
    this.editPlayer(p, () => App.showSetup());
  }
};