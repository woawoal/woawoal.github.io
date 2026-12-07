// 히어로 장면: 흰 바탕 위에 선 아바타. 드래그로 돌리고, 가만두면 천천히 돈다. 누르면 손을 흔든다.
// 색은 전부 tokens.css 에서 읽는다(코드에 색 값 없음). 5판(12-07)에서 어둠 판의 빛 글자 구름과 먼지는 뺐다.
// 움직임 수치(깜빡임 간격, 숨쉬기 진동수, 손 흔들기 예비 동작과 잔진동)는 ClaudeAnimationBase(MIT, John Heibel)의 2D 캐릭터 지침을 3D 에 옮긴 것.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ── 아바타 생김새 (여기만 손본다) ─────────────────────────────────────────
const AVATAR = {
  hairGap: 0.82,      // 얼굴이 보이는 앞쪽 열림, 라디안(절반). 클수록 옆머리가 뒤로 물러난다
  bangsLine: 0.14,    // 일자 앞머리가 끝나는 높이(머리 중심 기준). 눈 위에서 끝나야 한다
  bangsWave: 0.022,   // 앞머리 끝단의 잔물결 높이
  eyeTilt: 0.05,      // 눈꺼풀 기울기, 무표정의 핵심
  cheeks: 0.55,       // 볼 분홍 세기 0~1
  pleats: 18,         // 치마 주름 수
  blinkEvery: 3.7,    // 눈 깜빡임 간격(초), 닫힌 시간 133ms
  breath: 0.35,       // 숨쉬기 진동수(Hz)
};

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
function toColor(value) {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000'; ctx.fillStyle = value; ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear();
}
const tok = (name) => toColor(css(name));
const v2 = (pts) => pts.map(([r, y]) => new THREE.Vector2(r, y));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const backOut = (x, s = 1.9) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
const spring = (dt) => Math.exp(-6 * dt) * Math.sin(18 * dt);

function boot(el) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = el.querySelector('canvas');
  const bubble = el.querySelector('[data-stage-bubble]');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  const TARGET = new THREE.Vector3(0, 1.62, 0);
  const REST = new THREE.Vector3(0.4, 2.0, 10.2);
  camera.position.copy(REST).multiplyScalar(1.22);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(TARGET);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minPolarAngle = Math.PI * 0.38;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.45;

  // 빛: 흰 방. 위는 따뜻한 흰빛, 바닥 반사는 연분홍, 뒤에서 오는 옅은 푸른 테두리빛이 검은 머리를 흰 바탕에서 떼어 낸다
  scene.add(new THREE.HemisphereLight(tok('--light-key'), tok('--light-ground'), 0.9));
  const key = new THREE.DirectionalLight(tok('--light-key'), 1.7);
  key.position.set(3, 6.5, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -3;
  key.shadow.camera.right = key.shadow.camera.top = 3;
  key.shadow.camera.near = 1; key.shadow.camera.far = 20;
  key.shadow.radius = 7; key.shadow.blurSamples = 14;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(tok('--light-fill'), 0.8);
  fill.position.set(-4, 3, 4);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(tok('--light-rim'), 1.4);
  rim.position.set(-3.5, 4, -5);
  scene.add(rim);

  // 재질: 매트한 인형
  const fabric = (name, rough = 0.85) => new THREE.MeshStandardMaterial({ color: tok(name), roughness: rough, metalness: 0 });
  const navy = fabric('--figure-navy'), navy2 = fabric('--figure-navy-2'), white = fabric('--figure-white', 0.8), shoe = fabric('--figure-navy-2', 0.5);
  const hair = new THREE.MeshPhysicalMaterial({ color: tok('--figure-hair'), roughness: 0.46, metalness: 0, clearcoat: 0.28, clearcoatRoughness: 0.5, side: THREE.DoubleSide });
  const skinPlain = new THREE.MeshStandardMaterial({ color: tok('--figure-skin'), roughness: 0.75, metalness: 0 });
  const skin = new THREE.MeshStandardMaterial({ map: faceTexture(), roughness: 0.72, metalness: 0 });

  const avatar = new THREE.Group();
  scene.add(avatar);
  const body = new THREE.Group();
  avatar.add(body);
  const part = (geo, mat, parent = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };

  // 몸통: 어깨가 좁고 밑단이 조금 넓은 가디건
  part(new THREE.LatheGeometry(v2([[0, 1.86], [0.20, 1.85], [0.36, 1.78], [0.45, 1.64], [0.50, 1.42], [0.52, 1.22], [0.53, 1.04], [0, 1.04]]), 72), navy);
  // 셔츠: 목 둘레의 흰 깃과 앞으로 접힌 깃 두 장, 단추 셋
  const ring = part(new THREE.TorusGeometry(0.21, 0.045, 12, 48), white);
  ring.rotation.x = Math.PI / 2; ring.position.y = 1.84;
  for (const s of [-1, 1]) {
    const flap = part(new THREE.SphereGeometry(0.11, 20, 14), white);
    flap.scale.set(1.1, 0.42, 0.55);
    flap.position.set(0.13 * s, 1.77, 0.33);
    flap.rotation.z = -0.5 * s; flap.rotation.x = 0.35;
  }
  for (const [y, r] of [[1.60, 0.46], [1.45, 0.50], [1.30, 0.515]]) {
    const b = part(new THREE.SphereGeometry(0.026, 12, 10), white);
    b.position.set(0, y, r + 0.004);
  }
  const neck = part(new THREE.CylinderGeometry(0.16, 0.17, 0.34, 24), skinPlain);
  neck.position.y = 1.95;
  // 주름치마
  const skirtGeo = new THREE.CylinderGeometry(0.54, 0.80, 0.54, 120, 1, false);
  {
    const pos = skirtGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r = Math.hypot(x, z); if (r < 0.01) continue;
      const t = (0.27 - y) / 0.54;
      const a = Math.atan2(z, x);
      const k = 1 + (0.01 + 0.05 * t) * Math.cos(a * AVATAR.pleats);
      pos.setXYZ(i, x * k, y, z * k);
    }
    skirtGeo.computeVertexNormals();
  }
  const skirt = part(skirtGeo, navy2);
  skirt.position.y = 0.81;
  // 다리(흰 타이츠)와 운동화
  for (const s of [-1, 1]) {
    const leg = part(new THREE.CylinderGeometry(0.115, 0.125, 0.7, 24), white);
    leg.position.set(0.17 * s, 0.37, 0);
    const sh = part(new THREE.CapsuleGeometry(0.125, 0.17, 8, 20), shoe);
    sh.rotation.x = Math.PI / 2; sh.scale.set(1, 0.7, 1);
    sh.position.set(0.17 * s, 0.09, 0.05);
    const sole = part(new THREE.BoxGeometry(0.26, 0.045, 0.43), white);
    sole.position.set(0.17 * s, 0.022, 0.05);
  }
  // 팔: 어깨 피벗 + 팔꿈치 피벗. 손 흔들 땐 팔을 앞으로 내고 아래팔만 든다(단발이 어깨를 덮어 옆으로 들면 머리카락에 가린다)
  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.44 * s, 1.70, 0);
    const upper = part(new THREE.CapsuleGeometry(0.085, 0.17, 8, 20), navy, pivot);
    upper.position.y = -0.13;
    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    pivot.add(elbow);
    const fore = part(new THREE.CapsuleGeometry(0.08, 0.17, 8, 20), navy, elbow);
    fore.position.y = -0.13;
    const cuff = part(new THREE.CylinderGeometry(0.092, 0.092, 0.06, 20), white, elbow);
    cuff.position.y = -0.19;
    const hand = part(new THREE.SphereGeometry(0.085, 20, 16), skinPlain, elbow);
    hand.position.y = -0.27;
    pivot.rotation.z = 0.16 * s;
    body.add(pivot);
    arms.push({ pivot, elbow });
  }
  // 머리와 단발
  const head = new THREE.Group();
  const HEAD_Y = 2.52;
  head.position.y = HEAD_Y;
  avatar.add(head);
  part(new THREE.SphereGeometry(0.72, 64, 48), skin, head);
  const lids = [];
  for (const s of [-1, 1]) {
    const lid = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), skinPlain);
    lid.scale.set(1.15, 0, 1);
    const a = THREE.MathUtils.degToRad(16.5) * s, b = THREE.MathUtils.degToRad(-1.5);
    lid.position.set(Math.sin(a) * Math.cos(b) * 0.728, Math.sin(b) * 0.728 + 0.06, Math.cos(a) * Math.cos(b) * 0.728);
    lid.lookAt(lid.position.clone().multiplyScalar(2));
    head.add(lid); lids.push(lid);
  }
  const outer = [[0, 0.86], [0.28, 0.84], [0.55, 0.70], [0.72, 0.44], [0.80, 0.12], [0.86, -0.25], [0.90, -0.55], [0.88, -0.80], [0.80, -0.98], [0.66, -1.08], [0.56, -1.10]];
  const inner = [[0.54, -1.04], [0.62, -0.96], [0.72, -0.80], [0.76, -0.50], [0.76, -0.20], [0.74, 0.10], [0.70, 0.36], [0.58, 0.58], [0.34, 0.72], [0, 0.76]];
  const gap = AVATAR.hairGap;
  part(new THREE.LatheGeometry(v2([...outer, ...inner]), 96, gap, Math.PI * 2 - gap * 2), hair, head);
  const lineY = AVATAR.bangsLine;
  const cut = (pts, keep) => pts.filter(([, y]) => keep(y));
  const rAt = (pts, y) => { for (let i = 1; i < pts.length; i++) { const [r0, y0] = pts[i - 1], [r1, y1] = pts[i]; if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return pts[pts.length - 1][0]; };
  const bangsPts = [...cut(outer, (y) => y > lineY), [rAt(outer, lineY), lineY], [rAt(inner, lineY), lineY], ...cut(inner, (y) => y > lineY)];
  const bangsGeo = new THREE.LatheGeometry(v2(bangsPts), 48, -gap, gap * 2);
  {
    const pos = bangsGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getY(i) - lineY) > 1e-4) continue;
      const a = Math.atan2(pos.getX(i), pos.getZ(i));
      pos.setY(i, lineY + AVATAR.bangsWave * (Math.cos(a * 9) - 1) * 0.5);
    }
    bangsGeo.computeVertexNormals();
  }
  part(bangsGeo, hair, head);

  // 바닥 그림자: 흰 종이 위의 옅은 그늘
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.14 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);

  // ── 상태 ────────────────────────────────────────────────────────────────
  const s = { seen: false, held: reduced.matches, wave: -1, t: 0, dirty: true, blink: AVATAR.blinkEvery * 0.6, blinkK: 0, look: 0 };
  const running = () => s.seen && !s.held;
  const sync = () => { controls.autoRotate = running(); el.classList.toggle('is-running', running()); s.dirty = true; };
  reduced.addEventListener('change', () => { s.held = reduced.matches; sync(); });
  new IntersectionObserver(([e]) => { s.seen = e.isIntersecting; sync(); }, { threshold: 0.05 }).observe(el);

  let downAt = null;
  canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY, performance.now()]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt) return;
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    if (moved < 6 && performance.now() - downAt[2] < 400) wave();
    downAt = null;
  });
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const off = camera.position.clone().sub(controls.target);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), (e.key === 'ArrowLeft' ? 1 : -1) * 0.18);
      camera.position.copy(controls.target).add(off);
      s.dirty = true;
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wave(); }
  });
  const WAVE_LEN = 1.9;
  function wave() {
    if (s.wave >= 0 && s.wave < WAVE_LEN - 0.4) return;
    s.wave = 0; s.dirty = true;
    if (bubble) { bubble.hidden = false; clearTimeout(bubble._t); bubble._t = setTimeout(() => { bubble.hidden = true; }, 1700); }
  }
  controls.addEventListener('change', () => { s.dirty = true; });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const narrow = w < 520;
    camera.fov = narrow ? 32 : 28;
    REST.set(0.4, 2.0, narrow ? 9.4 : 10.2);
    if (intro <= 0) { const off = camera.position.clone().sub(controls.target); off.setLength(REST.length()); camera.position.copy(controls.target).add(off); }
    camera.updateProjectionMatrix();
    s.dirty = true;
  }
  let intro = reduced.matches ? 0 : 1.1;
  new ResizeObserver(resize).observe(el);
  resize();
  if (!intro) camera.position.copy(REST);

  const REST_ARM = 0.16;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
    const live = running() || s.wave >= 0 || s.dirty || intro > 0 || s.blinkK > 0;
    if (!live) return;
    if (intro > 0) {
      intro = Math.max(0, intro - dt);
      const k = 1 - intro / 1.1, e = easeOut(k);
      const off = camera.position.clone().sub(controls.target);
      off.setLength(REST.length() * (1.22 - 0.22 * e));
      camera.position.copy(controls.target).add(off);
    }
    const az = Math.atan2(camera.position.x, camera.position.z);
    const lookTo = clamp(az, -0.9, 0.9) * 0.45;
    s.look += (lookTo - s.look) * (1 - Math.exp(-5 * dt));
    head.rotation.y = s.look;
    if (running()) {
      s.t += dt;
      const sq = 0.018 * Math.sin(s.t * Math.PI * 2 * AVATAR.breath);
      body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
      head.position.y = HEAD_Y - sq * 1.86 + 0.012 * Math.sin(s.t * Math.PI * 2 * AVATAR.breath - 0.6);
      head.rotation.z = Math.sin(s.t * 0.7) * 0.02;
      head.rotation.x = Math.sin(s.t * 0.9 + 1) * 0.015;
      for (const [i, a] of arms.entries()) a.pivot.rotation.z = REST_ARM * (i ? 1 : -1) + Math.sin(s.t * 1.3 + i * Math.PI) * 0.03;
      s.blink -= dt;
      if (s.blink <= 0) { s.blink = AVATAR.blinkEvery * (0.7 + Math.random() * 0.6); s.blinkK = 0.133; }
    }
    if (s.blinkK > 0) {
      s.blinkK = Math.max(0, s.blinkK - dt);
      const k = Math.sin((1 - s.blinkK / 0.133) * Math.PI);
      for (const lid of lids) lid.scale.y = k;
    }
    if (s.wave >= 0) {
      s.wave += dt;
      const w = s.wave;
      // 손 자세 = 어깨 앞으로(sx) 살짝 바깥(sz) + 팔꿈치 접어 올림(cx) 안쪽으로(cz) → 손이 턱 옆, 앞머리 열림 안에 온다
      const R = arms[1], UP = { sx: -1.9, sz: 0.2, cx: -0.5, cz: -0.3 };
      let sx = 0, sz = REST_ARM, cx = 0, cz = 0, tilt = 0, bob = 0;
      if (w < 0.12) { const k = w / 0.12; sx = -0.15 * k; sz = REST_ARM + 0.16 * k; body.scale.y = 1 - 0.04 * k; }
      else if (w < 0.37) { const k = backOut((w - 0.12) / 0.25); sx = -0.15 + (UP.sx + 0.15) * k; sz = REST_ARM + 0.16 + (UP.sz - REST_ARM - 0.16) * k; cx = UP.cx * k; cz = UP.cz * k; tilt = -0.1 * k; body.scale.y = 1 - 0.04 * (1 - k); }
      else if (w < 1.37) { const k = w - 0.37; sx = UP.sx; sz = UP.sz; cx = UP.cx; cz = UP.cz + Math.sin(k * Math.PI * 2 * 3.5) * 0.28; tilt = -0.1; bob = 0.02 * Math.abs(Math.sin(k * Math.PI * 3.5)); }
      else if (w < 1.67) { const k = 1 - easeOut((w - 1.37) / 0.3); sx = UP.sx * k; sz = REST_ARM + (UP.sz - REST_ARM) * k; cx = UP.cx * k; cz = UP.cz * k; tilt = -0.1 * k; }
      else { sz = REST_ARM + spring(w - 1.67) * 0.3; }
      R.pivot.rotation.set(sx, 0, sz); R.elbow.rotation.set(cx, 0, cz);
      head.rotation.z += tilt;
      avatar.position.y = bob;
      if (w >= WAVE_LEN) { s.wave = -1; R.pivot.rotation.set(0, 0, REST_ARM); R.elbow.rotation.set(0, 0, 0); avatar.position.y = 0; }
    }
    controls.update();
    renderer.render(scene, camera);
    s.dirty = false;
  }
  requestAnimationFrame(frame);
  sync();

  // ── 얼굴: 무표정한 눈, 분홍 볼, 작은 입, 앞머리 그늘을 한 장에 그려 머리 구에 입힌다 ──
  function faceTexture() {
    const W = 1024, H = 512;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = css('--figure-skin'); ctx.fillRect(0, 0, W, H);
    const cx = W * 0.25, eq = H / 2;
    const px = (deg) => deg / 360 * W, py = (deg) => deg / 180 * H;
    const ink = css('--figure-ink');
    {
      const top = eq - py(THREE.MathUtils.radToDeg(Math.asin(AVATAR.bangsLine / 0.72)));
      const g = ctx.createLinearGradient(0, top - 6, 0, top + 30);
      g.addColorStop(0, ink); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.22; ctx.fillStyle = g; ctx.fillRect(cx - px(70), top - 60, px(140), 96); ctx.globalAlpha = 1;
    }
    for (const sgn of [-1, 1]) {
      const g = ctx.createRadialGradient(cx + sgn * px(28), eq + py(11), 2, cx + sgn * px(28), eq + py(11), px(8.5));
      g.addColorStop(0, css('--figure-cheek')); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = AVATAR.cheeks; ctx.fillStyle = g;
      ctx.fillRect(cx + sgn * px(28) - px(10), eq + py(11) - px(10), px(20), px(20));
      ctx.globalAlpha = 1;
    }
    {
      const g = ctx.createRadialGradient(cx, eq + py(7), 1, cx, eq + py(7), px(2.2));
      g.addColorStop(0, ink); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.14; ctx.fillStyle = g; ctx.fillRect(cx - px(3), eq + py(4), px(6), px(6)); ctx.globalAlpha = 1;
    }
    for (const sgn of [-1, 1]) {
      const ex = cx + sgn * px(16.5), ey = eq - py(1.5);
      const w = px(6.4), h = py(8.2);
      ctx.save();
      ctx.translate(ex, ey); ctx.rotate(sgn * AVATAR.eyeTilt);
      ctx.beginPath(); ctx.rect(-w - 4, -h * 0.38, w * 2 + 8, h * 2); ctx.clip();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = css('--figure-white');
      ctx.beginPath(); ctx.ellipse(w * 0.38, -h * 0.05, w * 0.2, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - px(2), eq + py(20)); ctx.lineTo(cx + px(2), eq + py(20)); ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }
}

const host = document.querySelector('[data-stage]');
if (host) boot(host);
