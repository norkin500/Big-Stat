/* =====================================================
   ЗАПУСК ПРИЛОЖЕНИЯ: язык, переключение экранов.
   Экраны: menu (home.js), setup (team.js), game (gameui.js).
   ===================================================== */

const App = {
  screen: 'menu',

  async init() {
    I18N.init();
    if (!await Store.load()) { alert(I18N.t('storeOpenFail')); return; }
    Team.load();
    Games.load();
    this.syncThemeColor();
    GameUI.build();
    Game.init();

    const redraw = () => {
      if (GameUI.isActive()) GameUI.render();
      else if (this.screen === 'setup') Team.render();
      else Home.render();
    };
    document.addEventListener('langchange', redraw);
    document.addEventListener('imgchange', redraw);
    Images.load().then(() => document.dispatchEvent(new Event('imgchange')));

    this.showHome();
  },

  // Цвет полосы Safari берём из theme.css (--color-bg)
  syncThemeColor() {
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim();
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && bg) meta.setAttribute('content', bg);
  },

  // ---------- Экраны ----------
  showScreen(name) {
    this.screen = name;
    document.getElementById('screenMenu').classList.toggle('screen--active', name === 'menu');
    document.getElementById('screenSetup').classList.toggle('screen--active', name === 'setup');
    document.getElementById('screenGame').classList.toggle('screen--active', name === 'game');
    document.body.classList.toggle('is-game', name === 'game');
  },

  showHome() {
    Home.show('home');
  },

  // Экран «Новая игра»: команда уже выбрана (Team.use)
  showSetup() {
    this.showScreen('setup');
    Team.render();
  },

  startGame() {
    Team.rememberOpp();
    const t = Team.team;
    Game.reset();
    Game.id = Games.newId();
    Game.status = 'live';
    Game.teamId = t.id;
    Game.created = League.createdFrom(Team.matchDate);
    Game.snapshot = {
      name: t.name,
      players: t.players.map(p => ({ id: p.id, num: p.num, first: p.first, last: p.last }))
    };
    Game.onCourt = t.starters.slice();
    Game.startLineup = Game.onCourt.slice();
    Game.roster = t.roster.slice();
    Game.venue = Team.venue;
    Game.league = (Team.matchLeague || '').trim();
    Game.save();
    this.showScreen('game');
    GameUI.render();
  },

  // Продолжить сохранённый матч
  resume(id) {
    const rec = Games.get(id);
    if (!rec) return;
    Game.load(rec);
    this.showScreen('game');
    GameUI.render();
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());