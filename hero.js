// 히어로 장면: 어둠 속에 선 아바타와, 그 둘레에 떠 있는 빛 글자 구름.
// 드래그로 돌리고, 가만두면 천천히 돈다. 색은 전부 tokens.css 에서 읽는다(코드에 색 값 없음).
// 움직임 수치(깜빡임 간격, 숨쉬기 진동수, 손 흔들기 예비 동작과 잔진동)는 ClaudeAnimationBase(MIT, John Heibel)의 2D 캐릭터 지침을 3D 에 옮긴 것.
// 글자마다 붙는 빛 무리와 숫자 롤은 lemo-opuscar hologram-hud(MIT)의 두 겹 글로우와 mg-styles-15 22-hud(MIT)의 roll() 발상을 따랐다.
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
  // oklch 같은 최신 색도 캔버스에 한 번 칠해서 rgb 로 바꾼다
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
  const pauseBtn = el.querySelector('[data-stage-toggle]');
  const bubble = el.querySelector('[data-stage-bubble]');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  const TARGET = new THREE.Vector3(0, 1.78, 0);
  const REST = new THREE.Vector3(0.4, 2.15, 10.6);
  camera.position.copy(REST).multiplyScalar(1.28);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(TARGET);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minPolarAngle = Math.PI * 0.36;
  controls.maxPolarAngle = Math.PI * 0.58;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.5;

  // 빛: 부드러운 따뜻한 키, 낮은 하늘빛, 뒤에서 오는 차가운 테두리빛(검은 머리를 남색에서 떼어 낸다)
  scene.add(new THREE.HemisphereLight(tok('--holo-4'), tok('--color-paper'), 0.7));
  const key = new THREE.DirectionalLight(tok('--figure-white'), 1.9);
  key.position.set(3, 6.5, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -3;
  key.shadow.camera.right = key.shadow.camera.top = 3;
  key.shadow.camera.near = 1; key.shadow.camera.far = 20;
  key.shadow.radius = 7; key.shadow.blurSamples = 14;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const rim = new THREE.DirectionalLight(tok('--holo-4'), 1.7);
  rim.position.set(-4.5, 4, -5);
  scene.add(rim);
  const rim2 = new THREE.DirectionalLight(tok('--holo-1'), 0.7);
  rim2.position.set(4, 3, -4);
  scene.add(rim2);

  // 재질: 매트한 인형
  const fabric = (name, rough = 0.85) => new THREE.MeshStandardMaterial({ color: tok(name), roughness: rough, metalness: 0 });
  const navy = fabric('--figure-navy'), navy2 = fabric('--figure-navy-2'), white = fabric('--figure-white', 0.8), shoe = fabric('--figure-navy-2', 0.5);
  const hair = new THREE.MeshPhysicalMaterial({ color: tok('--figure-hair'), roughness: 0.46, metalness: 0, clearcoat: 0.28, clearcoatRoughness: 0.5, side: THREE.DoubleSide });
  const skinPlain = new THREE.MeshStandardMaterial({ color: tok('--figure-skin'), roughness: 0.75, metalness: 0 });
  const skin = new THREE.MeshStandardMaterial({ map: faceTexture(), roughness: 0.72, metalness: 0 });

  const avatar = new THREE.Group();
  scene.add(avatar);
  const body = new THREE.Group();   // 숨쉴 때 바닥을 딛고 납작해졌다 늘어난다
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
  // 목
  const neck = part(new THREE.CylinderGeometry(0.16, 0.17, 0.34, 24), skinPlain);
  neck.position.y = 1.95;
  // 주름치마
  const skirtGeo = new THREE.CylinderGeometry(0.54, 0.80, 0.54, 120, 1, false);
  {
    const pos = skirtGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r = Math.hypot(x, z); if (r < 0.01) continue;
      const t = (0.27 - y) / 0.54;             // 위 0, 아래 1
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
  // 팔: 어깨 피벗
  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.44 * s, 1.70, 0);
    const sleeve = part(new THREE.CapsuleGeometry(0.085, 0.34, 8, 20), navy, pivot);
    sleeve.position.y = -0.24;
    const hand = part(new THREE.SphereGeometry(0.085, 20, 16), skinPlain, pivot);
    hand.position.y = -0.47;
    pivot.rotation.z = 0.16 * s;
    body.add(pivot);
    arms.push(pivot);
  }
  // 머리와 단발
  const head = new THREE.Group();
  const HEAD_Y = 2.52;
  head.position.y = HEAD_Y;
  avatar.add(head);
  part(new THREE.SphereGeometry(0.72, 64, 48), skin, head);
  const lids = [];
  for (const s of [-1, 1]) {
    // 눈꺼풀: 깜빡일 때만 내려오는 살색 판
    const lid = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), skinPlain);
    lid.scale.set(1.15, 0, 1);
    const a = THREE.MathUtils.degToRad(16.5) * s, b = THREE.MathUtils.degToRad(-1.5);
    lid.position.set(Math.sin(a) * Math.cos(b) * 0.728, Math.sin(b) * 0.728 + 0.06, Math.cos(a) * Math.cos(b) * 0.728);
    lid.lookAt(lid.position.clone().multiplyScalar(2));
    head.add(lid); lids.push(lid);
  }
  // A라인 단발: 위는 좁고 턱 언저리가 가장 넓다가 끝이 안으로 말린다
  const outer = [[0, 0.86], [0.28, 0.84], [0.55, 0.70], [0.72, 0.44], [0.80, 0.12], [0.86, -0.25], [0.90, -0.55], [0.88, -0.80], [0.80, -0.98], [0.66, -1.08], [0.56, -1.10]];
  const inner = [[0.54, -1.04], [0.62, -0.96], [0.72, -0.80], [0.76, -0.50], [0.76, -0.20], [0.74, 0.10], [0.70, 0.36], [0.58, 0.58], [0.34, 0.72], [0, 0.76]];
  const gap = AVATAR.hairGap;
  part(new THREE.LatheGeometry(v2([...outer, ...inner]), 96, gap, Math.PI * 2 - gap * 2), hair, head);
  // 일자 앞머리: 같은 단면을 이마 선에서 끊고, 끝단에 잔물결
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

  // 바닥 그림자
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.32 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);

  // ── 빛 글자 구름: 실제로 잰 숫자와 기호가 얼굴 둘레에 떠 있다 ───────────────
  const holo = buildGlyphs();
  scene.add(holo.group);
  const dust = buildDust();
  scene.add(dust.points);

  // ── 상태 ────────────────────────────────────────────────────────────────
  const s = { seen: false, held: reduced.matches, wave: -1, t: 0, dirty: true, blink: AVATAR.blinkEvery * 0.6, blinkK: 0, look: 0, settle: 0 };
  const running = () => s.seen && !s.held;
  const sync = () => {
    controls.autoRotate = running();
    if (pauseBtn) pauseBtn.textContent = s.held ? '움직이기' : '멈추기';
    el.classList.toggle('is-running', running());
    s.dirty = true;
  };
  if (pauseBtn) pauseBtn.addEventListener('click', () => { s.held = !s.held; sync(); });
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
  const waveBtn = el.querySelector('[data-stage-wave]');
  if (waveBtn) waveBtn.addEventListener('click', wave);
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
    if (s.wave >= 0 && s.wave < WAVE_LEN - 0.4) return;   // 흔드는 중이면 다시 시작하지 않는다
    s.wave = 0; s.dirty = true;
    if (bubble) { bubble.hidden = false; clearTimeout(bubble._t); bubble._t = setTimeout(() => { bubble.hidden = true; }, 1700); }
  }
  controls.addEventListener('change', () => { s.dirty = true; });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const phone = w < 640;
    camera.fov = phone ? 34 : 28;
    REST.set(0.4, 2.15, phone ? 8.6 : 10.6);
    if (intro <= 0) { const off = camera.position.clone().sub(controls.target); off.setLength(REST.length()); camera.position.copy(controls.target).add(off); }
    // 넓은 화면: 왼쪽 글 기둥과 오른쪽 숫자 기둥 사이, 가운데보다 조금 오른쪽에 선다
    if (w >= 960) camera.setViewOffset(w, h, -Math.round(w * 0.04), 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    holo.material.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    dust.material.uniforms.uScale.value = holo.material.uniforms.uScale.value;
    holo.material.uniforms.uPixelRatio.value = dust.material.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    s.dirty = true;
  }
  let intro = reduced.matches ? 0 : 1.1;
  new ResizeObserver(resize).observe(el);
  resize();
  if (!intro) { camera.position.copy(REST); holo.material.uniforms.uFade.value = 1; dust.material.uniforms.uFade.value = 1; }

  const REST_ARM = 0.16;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const live = running() || s.wave >= 0 || s.dirty || intro > 0 || s.blinkK > 0 || s.settle > 0;
    if (!live) return;
    if (intro > 0) {
      intro = Math.max(0, intro - dt);
      const k = 1 - intro / 1.1, e = easeOut(k);
      const off = camera.position.clone().sub(controls.target);
      off.setLength(REST.length() * (1.28 - 0.28 * e));
      camera.position.copy(controls.target).add(off);
      holo.material.uniforms.uFade.value = Math.min(1, e * 1.2);
      dust.material.uniforms.uFade.value = Math.min(1, e * 1.2);
    }
    // 눈이 먼저 보고 머리가 따라온다: 카메라 쪽으로 머리를 조금 돌린다
    const az = Math.atan2(camera.position.x, camera.position.z);
    const lookTo = clamp(az, -0.9, 0.9) * 0.45;
    s.look += (lookTo - s.look) * (1 - Math.exp(-5 * dt));
    head.rotation.y = s.look;
    if (running()) {
      s.t += dt;
      // 숨쉬기: 몸은 바닥을 딛고 조금 납작해졌다 늘어나고, 머리는 반 박자 늦게 오르내린다
      const sq = 0.018 * Math.sin(s.t * Math.PI * 2 * AVATAR.breath);
      body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
      head.position.y = HEAD_Y - sq * 1.86 + 0.012 * Math.sin(s.t * Math.PI * 2 * AVATAR.breath - 0.6);
      head.rotation.z = Math.sin(s.t * 0.7) * 0.02;
      head.rotation.x = Math.sin(s.t * 0.9 + 1) * 0.015;
      for (const [i, a] of arms.entries()) a.rotation.z = REST_ARM * (i ? 1 : -1) + Math.sin(s.t * 1.3 + i * Math.PI) * 0.03;
      holo.material.uniforms.uTime.value = s.t;
      dust.material.uniforms.uTime.value = s.t;
      // 깜빡임: 간격마다 한 번, 133ms
      s.blink -= dt;
      if (s.blink <= 0) { s.blink = AVATAR.blinkEvery * (0.7 + Math.random() * 0.6); s.blinkK = 0.133; }
    }
    if (s.blinkK > 0) {
      s.blinkK = Math.max(0, s.blinkK - dt);
      const k = Math.sin((1 - s.blinkK / 0.133) * Math.PI);
      for (const lid of lids) lid.scale.y = k;
    }
    // 글자 구름은 카메라 쪽을 향해 돌아 늘 얼굴 앞에 걸린다
    holo.group.rotation.y = az;
    // 손 흔들기: 예비 동작 0.12초, 들어올리기 0.25초(backOut), 4Hz 로 흔들기, 내리기, 잔진동으로 멈춤
    if (s.wave >= 0) {
      s.wave += dt;
      const w = s.wave;
      let arm, tilt = 0, bob = 0;
      if (w < 0.12) { const k = w / 0.12; arm = REST_ARM + 0.25 * k; body.scale.y = 1 - 0.04 * k; }
      else if (w < 0.37) { const k = backOut((w - 0.12) / 0.25); arm = REST_ARM + 0.25 + (-2.45 - REST_ARM - 0.25) * k; tilt = -0.1 * k; body.scale.y = 1 - 0.04 * (1 - k); }
      else if (w < 1.37) { const k = w - 0.37; arm = -2.45 + Math.sin(k * Math.PI * 2 * 4) * 0.45; tilt = -0.1; bob = 0.02 * Math.abs(Math.sin(k * Math.PI * 4)); }
      else if (w < 1.67) { const k = easeOut((w - 1.37) / 0.3); arm = -2.45 + (REST_ARM + 2.45) * k; tilt = -0.1 * (1 - k); }
      else { arm = REST_ARM + spring(w - 1.67) * 0.3; tilt = 0; }
      arms[1].rotation.z = arm;
      head.rotation.z += tilt;
      avatar.position.y = bob;
      if (w >= WAVE_LEN) { s.wave = -1; arms[1].rotation.z = REST_ARM; avatar.position.y = 0; }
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
    // 앞머리 그늘: 이마 선 아래로 옅게
    {
      const top = eq - py(THREE.MathUtils.radToDeg(Math.asin(AVATAR.bangsLine / 0.72)));
      const g = ctx.createLinearGradient(0, top - 6, 0, top + 30);
      g.addColorStop(0, ink); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.28; ctx.fillStyle = g; ctx.fillRect(cx - px(70), top - 60, px(140), 96); ctx.globalAlpha = 1;
    }
    // 볼
    for (const sgn of [-1, 1]) {
      const g = ctx.createRadialGradient(cx + sgn * px(28), eq + py(11), 2, cx + sgn * px(28), eq + py(11), px(8.5));
      g.addColorStop(0, css('--figure-cheek')); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = AVATAR.cheeks; ctx.fillStyle = g;
      ctx.fillRect(cx + sgn * px(28) - px(10), eq + py(11) - px(10), px(20), px(20));
      ctx.globalAlpha = 1;
    }
    // 코: 아주 옅은 그늘 점
    {
      const g = ctx.createRadialGradient(cx, eq + py(7), 1, cx, eq + py(7), px(2.2));
      g.addColorStop(0, ink); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.14; ctx.fillStyle = g; ctx.fillRect(cx - px(3), eq + py(4), px(6), px(6)); ctx.globalAlpha = 1;
    }
    // 눈: 위가 납작한 타원, 작은 반짝임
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
    // 입
    ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - px(2), eq + py(20)); ctx.lineTo(cx + px(2), eq + py(20)); ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }

  function glyphAtlas() {
    const chars = ['2', '=', '*', '+', 't', '/', '6', '7', '1', '3', '.', ':', '0', '8', '%', 'x'];
    const cell = 96;
    const c = document.createElement('canvas'); c.width = cell * 8; c.height = cell * 2;
    const ctx = c.getContext('2d');
    ctx.fillStyle = css('--figure-white');
    ctx.font = `700 ${cell * 0.5}px ${css('--font-mono')}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const draw = (blur, alpha) => { ctx.shadowColor = css('--figure-white'); ctx.shadowBlur = blur; ctx.globalAlpha = alpha; chars.forEach((ch, i) => ctx.fillText(ch, (i % 8) * cell + cell / 2, Math.floor(i / 8) * cell + cell / 2 + 2)); };
    draw(22, 0.5); draw(9, 0.7); draw(0, 1);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }

  function pointMaterial(atlas, glyph) {
    const colors = ['--holo-1', '--holo-2', '--holo-3', '--holo-4'].map(tok);
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uScale: { value: 400 }, uPixelRatio: { value: 1 }, uFade: { value: 0 }, uFlicker: { value: reduced.matches ? 0 : 1 },
        uAtlas: { value: atlas }, uColors: { value: colors }, uGlyph: { value: glyph ? 1 : 0 },
      },
      vertexShader: `
        attribute float aCell; attribute float aSeed; attribute float aCol; attribute float aSize;
        uniform float uTime, uScale, uPixelRatio, uFlicker; uniform vec3 uColors[4];
        varying float vCell, vAlpha; varying vec3 vColor;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 0.35 + aSeed * 6.2831) * 0.03;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uScale * uPixelRatio / -mv.z;
          float flip = floor(uTime * (1.2 + aSeed * 2.4) * uFlicker + aSeed * 13.0);
          vCell = mod(aCell + flip, 16.0);
          float breathe = 0.5 + 0.5 * sin(uTime * (0.7 + aSeed * 0.9) + aSeed * 6.2831);
          vAlpha = mix(0.3, 1.0, breathe);
          float t = fract(aCol + 0.1 * sin(uTime * 0.25 + aSeed * 3.0)) * 3.0;
          vec3 c = mix(uColors[0], uColors[1], clamp(t, 0.0, 1.0));
          c = mix(c, uColors[2], clamp(t - 1.0, 0.0, 1.0));
          c = mix(c, uColors[3], clamp(t - 2.0, 0.0, 1.0));
          vColor = c;
        }`,
      fragmentShader: `
        uniform sampler2D uAtlas; uniform float uFade, uGlyph;
        varying float vCell, vAlpha; varying vec3 vColor;
        void main() {
          float a;
          if (uGlyph > 0.5) {
            float cx = mod(vCell, 8.0), cy = floor(vCell / 8.0);
            vec2 uv = vec2((cx + gl_PointCoord.x) / 8.0, 1.0 - (cy + gl_PointCoord.y) / 2.0);
            a = texture2D(uAtlas, uv).a;
          } else {
            float d = length(gl_PointCoord - 0.5);
            a = smoothstep(0.5, 0.15, d) * 0.6;
          }
          if (a < 0.03) discard;
          gl_FragColor = vec4(vColor * (uGlyph > 0.5 ? 1.25 : 1.0), a * vAlpha * uFade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }

  function buildGlyphs() {
    const rand = mulberry32(20261203);
    const pos = [], cell = [], seed = [], col = [], size = [];
    const cluster = (cx, cy, cz, rows, cols, dx, dy, slant, fall) => {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const u = (c / (cols - 1)) * 2 - 1, v = (r / (rows - 1)) * 2 - 1;
        const d = Math.hypot(u * fall[0], v * fall[1]);
        if (rand() < d * d) continue;           // 가장자리는 성글게
        const x = cx + (c - (cols - 1) / 2) * dx + (rand() - 0.5) * 0.02;
        const y = cy - (r - (rows - 1) / 2) * dy + c * slant;
        const z = cz + (rand() - 0.5) * 0.25;
        pos.push(x, y, z);
        cell.push(Math.floor(rand() * 16)); seed.push(rand());
        col.push((u + 1) / 2 * 0.7 + rand() * 0.2);
        size.push(0.12 + rand() * 0.05);
      }
    };
    cluster(0.95, 2.72, 0.95, 12, 16, 0.1, 0.105, 0.01, [1.15, 1.2]);
    cluster(-0.9, 0.9, 0.95, 8, 13, 0.1, 0.11, -0.01, [1.05, 1.1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 1));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 1));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    const material = pointMaterial(glyphAtlas(), true);
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    const group = new THREE.Group();
    group.position.copy(TARGET); points.position.copy(TARGET).negate();
    group.add(points);
    return { group, material };
  }

  function buildDust() {
    const rand = mulberry32(7);
    const n = 260, pos = [], cell = [], seed = [], col = [], size = [];
    for (let i = 0; i < n; i++) {
      pos.push((rand() - 0.5) * 7, rand() * 4.2 - 0.2, (rand() - 0.5) * 3.5);
      cell.push(0); seed.push(rand()); col.push(rand()); size.push(0.008 + rand() * 0.012);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 1));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 1));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    const material = pointMaterial(null, false);
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    return { points, material };
  }
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 숫자 롤: 히어로의 잰 값이 오른쪽부터 한 자리씩 자리를 잡는다 (한 번, 움직임 줄이기면 안 함)
function rollFigures() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.hero__stats dt').forEach((dt, i) => {
    const final = dt.textContent;
    const digits = [...final].map((ch, k) => /[0-9]/.test(ch) ? k : -1).filter((k) => k >= 0);
    if (!digits.length) return;
    const start = performance.now() + 250 + (3 + i) * 80;
    const len = 520;
    const tick = (now) => {
      const t = (now - start) / len;
      if (t < 0) { requestAnimationFrame(tick); return; }
      if (t >= 1) { dt.textContent = final; return; }
      const chars = [...final];
      digits.forEach((k, j) => {
        const lockAt = 0.3 + 0.7 * ((digits.length - 1 - j) / Math.max(1, digits.length - 1));
        if (t < lockAt) chars[k] = String(Math.floor(Math.random() * 10));
      });
      dt.textContent = chars.join('');
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

const host = document.querySelector('[data-stage]');
if (host) { boot(host); rollFigures(); }
