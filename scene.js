// 점 구름 구: [data-sphere] 캔버스마다 하나. 점을 피보나치 나선으로 놓고 잡음으로 울렁이게 한다. 한쪽은 움푹 들어간다.
// 색과 크기는 캔버스의 data 속성에서 읽는다. 움직임 줄임 설정이면 한 장만 그린다.
import * as THREE from 'three';

const NOISE = `
vec3 mod289(vec3 x){return x - floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x - floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}`;

const VERT = `
uniform float uTime; uniform float uPix; uniform float uAmp; uniform float uSize; uniform vec3 uDent; uniform float uNear; uniform float uFar;
attribute float aSeed;
varying float vFade;
${NOISE}
void main() {
  vec3 n = normalize(position);
  float big = snoise(n * 1.6 + vec3(0.0, uTime * 0.10, uTime * 0.04));
  float fine = snoise(n * 5.0 - uTime * 0.06) * 0.3;
  float dent = smoothstep(0.62, 1.0, dot(n, uDent));
  vec3 p = n * (1.0 + uAmp * (big + fine)) * (1.0 - 0.34 * dent);
  vec4 world = modelMatrix * vec4(p, 1.0);
  vec4 mv = viewMatrix * world;
  float front = smoothstep(-1.1, 1.1, world.z);
  vFade = mix(uFar, uNear, front);
  gl_PointSize = uSize * uPix * (0.7 + 0.9 * aSeed) * (3.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
precision mediump float;
uniform vec3 uColor;
varying float vFade;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c);
  if (d > 0.25) discard;
  float a = smoothstep(0.25, 0.14, d);
  gl_FragColor = vec4(uColor, a * vFade);
}`;

function fibonacci(count) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    const j = 0.012;
    pos[i * 3] = Math.cos(th) * r + (Math.random() - 0.5) * j;
    pos[i * 3 + 1] = y + (Math.random() - 0.5) * j;
    pos[i * 3 + 2] = Math.sin(th) * r + (Math.random() - 0.5) * j;
    seed[i] = Math.random();
  }
  return { pos, seed };
}

function boot(canvas) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dark = canvas.dataset.sphere === 'dark';
  const count = Number(canvas.dataset.count || (innerWidth < 700 ? 9000 : 16000));
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' }); }
  catch { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  camera.position.set(0, 0, 3.4);

  const { pos, seed } = fibonacci(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const color = new THREE.Color(canvas.dataset.color || (dark ? '#7cc4e8' : '#0e0f10'));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPix: { value: renderer.getPixelRatio() }, uAmp: { value: Number(canvas.dataset.amp || 0.14) },
      uSize: { value: Number(canvas.dataset.size || (dark ? 2.0 : 2.3)) }, uColor: { value: color },
      uDent: { value: new THREE.Vector3(0.55, 0.45, 0.7).normalize() },
      uNear: { value: dark ? 1.0 : 0.95 }, uFar: { value: dark ? 0.12 : 0.22 },
    },
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false,
    blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.rotation.z = -0.35;
  scene.add(points);

  const target = { x: 0, y: 0 };
  const cur = { x: 0, y: 0 };
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    target.x = ((e.clientX - r.left) / r.width - 0.5) * 0.9;
    target.y = ((e.clientY - r.top) / r.height - 0.5) * 0.6;
  };
  if (!reduced) addEventListener('pointermove', onMove, { passive: true });

  const fit = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    camera.position.z = w >= h ? 3.4 : 3.4 * (h / w) * 0.92;
  };
  fit();
  new ResizeObserver(() => { fit(); if (reduced) draw(0); }).observe(canvas);

  let active = true;
  new IntersectionObserver((es) => { active = es[0].isIntersecting; if (active && !reduced) loop(); }, { rootMargin: '80px' }).observe(canvas);
  let raf = 0;
  const t0 = performance.now();
  const draw = (t) => {
    mat.uniforms.uTime.value = t;
    cur.x += (target.x - cur.x) * 0.05; cur.y += (target.y - cur.y) * 0.05;
    points.rotation.y = t * 0.11 + cur.x;
    points.rotation.x = cur.y * 0.8 + 0.1;
    renderer.render(scene, camera);
  };
  const loop = () => {
    cancelAnimationFrame(raf);
    const step = () => { if (!active || document.hidden) return; draw((performance.now() - t0) / 1000); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && active && !reduced) loop(); });
  if (reduced) draw(1.5); else loop();
}

document.querySelectorAll('canvas[data-sphere]').forEach(boot);
