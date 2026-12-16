/* =====================================================
   БАРАБАН (как в iPhone): список с прокруткой и «примагничиванием».
   Выбранная строка стоит по центру. Вид: только в theme.css (wheel-*).
   Использование: Wheel.create(['a', 'b'], 0, i => ...) -> узел для экрана.
   ===================================================== */

const Wheel = {
  create(items, index, onChange) {
    const box = mk('div', 'wheel');
    box.appendChild(mk('div', 'wheel__band'));
    const scroll = mk('div', 'wheel__scroll');
    box.appendChild(scroll);

    const nodes = items.map((text, i) => {
      const n = mk('div', 'wheel__item', text);
      n.addEventListener('click', () => scroll.scrollTo({ top: i * height(), behavior: 'smooth' }));
      scroll.appendChild(n);
      return n;
    });

    const height = () => nodes[0].offsetHeight || 1;
    let current = index;
    let timer = null;

    // Расстояние строки от центра -> атрибут, дальше оформляет CSS
    const paint = () => {
      const pos = scroll.scrollTop / height();
      nodes.forEach((n, i) => { n.dataset.d = Math.min(3, Math.round(Math.abs(i - pos))); });
    };

    // Прокрутка остановилась: какая строка в центре
    const settle = () => {
      const i = Math.max(0, Math.min(items.length - 1, Math.round(scroll.scrollTop / height())));
      if (i !== current) { current = i; onChange(i); }
    };

    scroll.addEventListener('scroll', () => {
      paint();
      clearTimeout(timer);
      timer = setTimeout(settle, 90);
    });

    // Начальная позиция: после вставки на экран
    requestAnimationFrame(() => {
      scroll.scrollTop = index * height();
      paint();
    });
    return box;
  }
};
