/* =====================================================
   ИКОНКИ: единый набор в стиле iOS (контур, линия с закруглениями).
   Рисуются цветом текста кнопки (currentColor). Размер и толщина
   линии: только в theme.css (--icon-size, --icon-stroke).
   Использование:
     Icon.btn('btn btn--fixed', 'back')   кнопка с иконкой
     Icon.span('класс', 'plus')           элемент с иконкой внутри
     Icon.text('globe', 'RU')             иконка + текст в одной строке
     Icon.el('trash')                     просто иконка (svg)
   Новая иконка: добавьте строку в paths (сетка 24 x 24).
   ===================================================== */

const Icon = {
  NS: 'http://www.w3.org/2000/svg',

  paths: {
    'back':          '<path d="M15 5l-7 7 7 7"/>',
    'chevron-right': '<path d="M9 5l7 7-7 7"/>',
    'chevron-down':  '<path d="M5 9l7 7 7-7"/>',
    'close':         '<path d="M6 6l12 12M18 6L6 18"/>',
    'plus':          '<path d="M12 5v14M5 12h14"/>',
    'edit':          '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19z"/><path d="M14 7l3 3"/>',
    'trash':         '<path d="M4 7h16M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3M10 11v6M14 11v6"/>',
    'menu':          '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'undo':          '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
    'globe':         '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    'arrow-down':    '<path d="M12 5v14M6 13l6 6 6-6"/>',
    'arrow-up':      '<path d="M12 19V5M6 11l6-6 6 6"/>',
    'share':         '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 00-1 1v8a1 1 0 001 1h14a1 1 0 001-1v-8a1 1 0 00-1-1h-1"/>',
    'filter':        '<path d="M3 7h18M3 17h18"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
    'settings':      '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"/>'

  },

  el(name, cls) {
    const s = document.createElementNS(this.NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = this.paths[name] || '';
    return s;
  },

  btn(cls, name) {
    const b = document.createElement('button');
    b.className = cls;
    b.dataset.icon = name;
    b.appendChild(this.el(name));
    return b;
  },

  span(cls, name) {
    const n = document.createElement('span');
    n.className = cls;
    n.appendChild(this.el(name));
    return n;
  },

  text(name, str) {
    const n = document.createElement('span');
    n.className = 'icon-text';
    n.appendChild(this.el(name));
    n.appendChild(document.createTextNode(str));
    return n;
  }
};
