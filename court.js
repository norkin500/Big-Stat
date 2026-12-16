/* =====================================================
   КОРТ (половина площадки FIBA), размеры как в программе на Mac.
   Единицы: сантиметры. Площадка 1500 x 1400, вокруг неё поле 80
   (слева, справа, сверху; снизу поля нет: там центральная линия).
   Координаты тапа: доли ВСЕЙ картинки (0..1), как в Mac-программе:
   (0,0) левый верхний угол, (1,1) правый нижний.
   Цвета и толщина линий: только в theme.css (классы court-*).
   ===================================================== */

const Court = {
  W: 1500,            // ширина площадки
  H: 1400,            // длина половины
  M: 80,              // поле вокруг линий
  VW: 1660,           // ширина картинки = W + 2*M
  VH: 1480,           // высота картинки = H + M
  SVG_NS: 'http://www.w3.org/2000/svg',

  svg: null,
  dotLayer: null,

  mount(container, onTap) {
    const cx = 750;      // центр по ширине
    const by = 157.5;    // кольцо от лицевой линии

    container.innerHTML = `
      <svg class="court-svg"
           viewBox="${-this.M} ${-this.M} ${this.VW} ${this.VH}"
           xmlns="${this.SVG_NS}">

        <path class="court-line" d="M0 ${this.H} V0 H${this.W} V${this.H} Z"/>

        <!-- Трёхочковая -->
        <path class="court-line" d="M90 0 V299 A675 675 0 0 0 1410 299 V0"/>

        <!-- Зона -->
        <path class="court-line" d="M505 0 V580 H995 V0"/>

        <!-- Штрафной круг -->
        <path class="court-line" d="M570 580 A180 180 0 0 0 930 580"/>
        <path class="court-line court-line--dashed" d="M570 580 A180 180 0 0 1 930 580"/>

        <!-- Дуга под кольцом -->
        <path class="court-line" d="M625 ${by} A125 125 0 0 0 875 ${by}"/>

        <!-- Щит и кольцо -->
        <path class="court-line" d="M660 120 H840"/>
        <circle class="court-line" cx="${cx}" cy="${by}" r="22.5"/>

        <!-- Чёрточки и широкие отметки у зоны -->
        <path class="court-line" d="M485 175 H505 M485 388 H505 M485 480 H505"/>
        <path class="court-line" d="M1015 175 H995 M1015 388 H995 M1015 480 H995"/>
        <rect class="court-block" x="480" y="260" width="25" height="50"/>
        <rect class="court-block" x="995" y="260" width="25" height="50"/>

        <!-- Центральный круг (верхняя половина) -->
        <path class="court-line" d="M570 ${this.H} A180 180 0 0 1 930 ${this.H}"/>

          <g class="shot-layer"></g>
      </svg>`;

    this.svg = container.querySelector('svg');
    this.dotLayer = container.querySelector('.shot-layer');

    this.svg.addEventListener('pointerdown', (e) => {
      const p = this.toFraction(e.clientX, e.clientY);
      if (p && onTap) onTap(p);
    });
  },

  // Отдельный корт со своими слоями (для двух кортов на одной странице)
  create(container) {
    const c = Object.create(this);
    c.mount(container, null);
    return c;
  },

  // Экран -> доля картинки (0..1)
  toFraction(clientX, clientY) {
    const pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const m = this.svg.getScreenCTM();
    if (!m) return null;
    const local = pt.matrixTransform(m.inverse());
    const fx = (local.x + this.M) / this.VW;
    const fy = (local.y + this.M) / this.VH;
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
    return { x: fx, y: fy };
  },

  // Показать много бросков: попал = кружок, мимо = крестик
  showShots(list, radiusVar) {
    this.dotLayer.innerHTML = '';
    const v = getComputedStyle(document.documentElement).getPropertyValue(radiusVar || '--shot-mark-radius');
    const r = parseFloat(v) || 16;
    list.forEach(e => {
      if (e.x === null || e.x === undefined || e.y === null || e.y === undefined) return;
      const cx = e.x * this.VW - this.M;
      const cy = e.y * this.VH - this.M;
      let n;
      if (e.made) {
        n = document.createElementNS(this.SVG_NS, 'circle');
        n.setAttribute('class', 'shot-made');
        n.setAttribute('r', r);
        n.setAttribute('cx', cx);
        n.setAttribute('cy', cy);
      } else {
        n = document.createElementNS(this.SVG_NS, 'path');
        n.setAttribute('class', 'shot-miss');
        n.setAttribute('d', 'M' + (cx - r) + ' ' + (cy - r) + ' L' + (cx + r) + ' ' + (cy + r) +
          ' M' + (cx + r) + ' ' + (cy - r) + ' L' + (cx - r) + ' ' + (cy + r));
      }
      this.dotLayer.appendChild(n);
    });
  },

  // Показать одну точку (для проверки)
  showDot(p) {
    this.dotLayer.innerHTML = '';
    const c = document.createElementNS(this.SVG_NS, 'circle');
    c.setAttribute('class', 'shot-dot');
    const r = getComputedStyle(document.documentElement).getPropertyValue('--shot-dot-radius');
    c.setAttribute('r', parseFloat(r) || 14);
    c.setAttribute('cx', p.x * this.VW - this.M);
    c.setAttribute('cy', p.y * this.VH - this.M);
    this.dotLayer.appendChild(c);
  }
};
