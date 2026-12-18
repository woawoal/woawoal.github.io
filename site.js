// 화면 동작: 나타나기 · 상단 바 숨기기 · 점 길잡이 · 쌓인 카드 · 프로젝트 대화 상자 · 별 바탕 · 떨어지는 칩 · 메일 복사
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 내려오면 나타나기. 관찰이 늦어도 3초 뒤엔 전부 보이게 한다
  const reveals = [...document.querySelectorAll('.reveal')];
  const rio = new IntersectionObserver((es) => { es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } }); }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });
  reveals.forEach((el) => rio.observe(el));
  setTimeout(() => reveals.forEach((el) => el.classList.add('in')), 3000);

  // 상단 바: 내려가면 숨고 올라오면 보인다
  const top = document.querySelector('.top');
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (top) top.classList.toggle('hide', y > lastY && y > 200);
    lastY = y;
  }, { passive: true });

  // 점 길잡이: 보이는 절에 불, 어두운 절 위에선 색을 바꾼다
  const dots = document.querySelector('.dots');
  if (dots) {
    const links = [...dots.querySelectorAll('a')];
    const navLinks = [...document.querySelectorAll('.nav a[data-nav]')];
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
        navLinks.forEach((a) => a.classList.toggle('on', a.dataset.nav === e.target.id));
        dots.classList.toggle('on-dark', e.target.classList.contains('dark'));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach((a) => { const el = document.querySelector(a.getAttribute('href')); if (el) io.observe(el); });
  }

  // 쌓인 카드: 맨 위 카드를 누르면 날아가고 맨 뒤로 간다
  const deck = document.querySelector('[data-deck]');
  if (deck) {
    const order = [...deck.querySelectorAll('.pass')];
    const layout = () => order.forEach((c, i) => { c.style.setProperty('--i', i); c.style.zIndex = order.length - i; c.setAttribute('aria-hidden', i ? 'true' : 'false'); });
    let busy = false;
    const next = () => {
      if (busy) return; busy = true;
      const first = order[0];
      first.classList.add('fly');
      setTimeout(() => { first.classList.remove('fly'); order.push(order.shift()); layout(); busy = false; }, reduced ? 0 : 400);
    };
    layout();
    deck.addEventListener('click', (e) => { if (e.target.closest('.pass')) next(); });
    document.querySelectorAll('[data-deck-next]').forEach((b) => b.addEventListener('click', next));
  }

  // 프로젝트 대화 상자: 카드를 누르면 열리고, 주소의 #p0n 도 받는다
  const cases = [...document.querySelectorAll('dialog.case')];
  const ids = cases.map((d) => d.id);
  const openCase = (id, push) => {
    const d = document.getElementById(id);
    if (!d || d.tagName !== 'DIALOG') return;
    cases.forEach((o) => { if (o.open && o !== d) o.close(); });
    if (!d.open) d.showModal();
    d.querySelector('.case-in').scrollTop = 0;
    if (push) history.replaceState(null, '', '#' + id);
  };
  document.querySelectorAll('[data-case]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openCase(a.dataset.case, true); }));
  cases.forEach((d) => {
    d.querySelector('[data-close]').addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { if (location.hash === '#' + d.id) history.replaceState(null, '', '#work'); });
    d.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
      const i = ids.indexOf(d.id);
      const n = b.dataset.go === 'next' ? (i + 1) % ids.length : (i - 1 + ids.length) % ids.length;
      openCase(ids[n], true);
    }));
  });
  const hash = location.hash.replace('#', '');
  if (/^p0[1-8]$/.test(hash)) setTimeout(() => openCase(hash, false), 50);

  // 별 바탕: 어두운 띠에 점과 가는 선을 한 번 그린다
  const drawStars = (c) => {
    const r = c.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    c.width = Math.max(1, r.width * dpr); c.height = Math.max(1, r.height * dpr);
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, r.width, r.height);
    const n = Math.round(r.width * r.height / 26000);
    const pts = Array.from({ length: n }, () => [Math.random() * r.width, Math.random() * r.height]);
    ctx.strokeStyle = 'rgba(124, 196, 232, 0.28)'; ctx.lineWidth = 1;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1];
      if (dx * dx + dy * dy < 150 * 150 && Math.random() < 0.45) { ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[j][0], pts[j][1]); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(124, 196, 232, 0.85)';
    pts.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); });
  };
  const stars = [...document.querySelectorAll('canvas.stars')];
  stars.forEach(drawStars);
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => stars.forEach(drawStars), 200); });

  // 메일 주소 복사
  document.querySelectorAll('[data-copy]').forEach((btn) => btn.addEventListener('click', async () => {
    const was = btn.textContent;
    try { await navigator.clipboard.writeText(btn.dataset.copy); btn.textContent = '복사했습니다'; }
    catch { btn.textContent = btn.dataset.copy; }
    setTimeout(() => { btn.textContent = was; }, 1800);
  }));

  // 떨어지는 칩: 도구 상자가 화면에 가까워지면 matter.js 를 불러와 떨어뜨린다. 못 불러오면 바닥에 놓인 그대로
  const kit = document.querySelector('[data-kit]');
  if (kit && !reduced) {
    const chips = [...kit.querySelectorAll('.chip')];
    let started = false;
    const load = () => new Promise((ok, no) => {
      if (window.Matter) return ok();
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/matter-js@0.20.0/build/matter.min.js';
      s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
    const start = async () => {
      if (started) return; started = true;
      try { await load(); } catch { return; }
      const M = window.Matter; if (!M) return;
      const { Engine, Bodies, Body, Composite, Mouse, MouseConstraint } = M;
      const sizes = chips.map((el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; });
      const W = kit.clientWidth, H = kit.clientHeight;
      const engine = Engine.create({ gravity: { y: 1.3 } });
      const walls = [
        Bodies.rectangle(W / 2, H + 40, W + 400, 80, { isStatic: true }),
        Bodies.rectangle(-40, H / 2 - 600, 80, H * 4, { isStatic: true }),
        Bodies.rectangle(W + 40, H / 2 - 600, 80, H * 4, { isStatic: true }),
      ];
      const drop = (b, i) => {
        Body.setPosition(b, { x: 90 + Math.random() * Math.max(40, W - 180), y: -80 - i * 60 - Math.random() * 160 });
        Body.setVelocity(b, { x: 0, y: 0 }); Body.setAngularVelocity(b, 0);
        Body.setAngle(b, (Math.random() - 0.5) * 1.4);
      };
      const bodies = chips.map((el, i) => {
        const { w, h } = sizes[i];
        el.style.width = w + 'px';
        const b = Bodies.rectangle(0, 0, w, h, { chamfer: { radius: h / 2 - 1 }, restitution: 0.32, friction: 0.5, frictionAir: 0.015, density: 0.002 });
        drop(b, i);
        return b;
      });
      kit.classList.add('is-live');
      Composite.add(engine.world, [...walls, ...bodies]);
      if (matchMedia('(pointer: fine)').matches) {
        const mouse = Mouse.create(kit);
        mouse.pixelRatio = 1;
        ['mousewheel', 'DOMMouseScroll', 'wheel'].forEach((ev) => kit.removeEventListener(ev, mouse.mousewheel));
        const mc = MouseConstraint.create(engine, { mouse, constraint: { stiffness: 0.15, damping: 0.1, render: { visible: false } } });
        Composite.add(engine.world, mc);
      }
      let last = performance.now(), running = true;
      const sync = () => chips.forEach((el, i) => { const b = bodies[i]; el.style.transform = `translate(${b.position.x - sizes[i].w / 2}px, ${b.position.y - sizes[i].h / 2}px) rotate(${b.angle}rad)`; });
      const step = (now) => {
        if (!running) return;
        Engine.update(engine, 1000 / 60); last = now; sync();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      new IntersectionObserver((es) => { const on = es[0].isIntersecting; if (on && !running) { running = true; last = performance.now(); requestAnimationFrame(step); } if (!on) running = false; }, { rootMargin: '120px' }).observe(kit);
      kit.querySelector('[data-kit-reset]')?.addEventListener('click', () => bodies.forEach(drop));
    };
    new IntersectionObserver((es) => { if (es[0].isIntersecting) start(); }, { rootMargin: '400px' }).observe(kit);
  }
})();

// 영상: 하나를 틀면 나머지는 멈춘다
(() => {
  const vids = [...document.querySelectorAll('.vid video')];
  vids.forEach((v) => v.addEventListener('play', () => vids.forEach((o) => { if (o !== v) o.pause(); })));
})();
