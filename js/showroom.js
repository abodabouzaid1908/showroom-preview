import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

/* =========================================================
   Mulliner Auto – stylized 3D showroom
   Units: metres. Storefront glass sits on z = 0, the street is +z,
   the showroom goes back to z = -16. x runs along the facade.
   ========================================================= */

const canvas = document.getElementById("cv");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 200);

/* ---------------- helpers ---------------- */
function canvasTex(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const std = (color, roughness = 0.6, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function add(mesh, x = 0, y = 0, z = 0, parent = scene) {
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function box(w, h, d, mat, x, y, z, parent) {
  const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z, parent);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function rbox(w, h, d, r, mat, x, y, z, parent) {
  const m = add(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat), x, y, z, parent);
  m.castShadow = m.receiveShadow = true;
  return m;
}
// a beam between two points
function beam(a, b, t, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = new THREE.Mesh(new THREE.BoxGeometry(t, len, t), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  m.castShadow = true;
  scene.add(m);
  return m;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------------- palette / materials ---------------- */
const C = {
  wall: 0xf1ece4, beige: 0xe6d9c6, gold: 0xc9a45c, dark: 0x1b1b1f, steel: 0x26262b,
  purple: 0x4a2f5c, signInk: 0x3b3b40
};
const M = {
  wall: std(C.wall, 0.85),
  beige: std(C.beige, 0.8),
  gold: std(C.gold, 0.32, 0.85),
  dark: std(C.dark, 0.55),
  steel: std(C.steel, 0.35, 0.6),
  chrome: std(0xdadde2, 0.12, 1),
  purple: std(C.purple, 0.7),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0xdcecf2, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16,
    envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false
  }),
  frost: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
  lightStrip: new THREE.MeshBasicMaterial({ color: 0xfff6e6 }),
};

/* ---------------- sky ---------------- */
scene.background = canvasTex(16, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, "#26355f");
  gr.addColorStop(0.45, "#7f6c9a");
  gr.addColorStop(0.75, "#f2a274");
  gr.addColorStop(1, "#f8d4ae");
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
scene.fog = new THREE.Fog(0xc99a8c, 35, 110);

/* ---------------- lights ---------------- */
scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x8a6f5c, 0.9));
const sun = new THREE.DirectionalLight(0xffd2a1, 2.4);
sun.position.set(18, 16, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 18, bottom: -18, near: 1, far: 80 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun);

// warm showroom lights
[[-8, -5], [-1, -4], [5, -4], [-6, -12], [1, -11], [7, -11]].forEach(([x, z]) => {
  const l = new THREE.PointLight(0xffe7c7, 15, 16, 1.6);
  l.position.set(x, 3.6, z);
  scene.add(l);
});

/* ---------------- textures ---------------- */
const paverTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = "#8f9196"; g.fillRect(0, 0, w, h);
  const bw = 64, bh = 32;
  for (let y = 0; y < h; y += bh) for (let x = -(y / bh % 2) * bw / 2; x < w; x += bw) {
    const v = 135 + Math.random() * 25 | 0;
    g.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
  }
}, { repeat: [14, 5] });

const floorTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = "#efede9"; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.09; g.strokeStyle = "#8a8a90"; g.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    const x = Math.random() * w, y = Math.random() * h;
    g.moveTo(x, y);
    g.bezierCurveTo(x + Math.random() * 300 - 150, y + Math.random() * 300, x + Math.random() * 400 - 200, y + Math.random() * 400, x + Math.random() * 500 - 250, y + Math.random() * 500);
    g.stroke();
  }
  g.globalAlpha = 0.35; g.strokeStyle = "#c9c6c0"; g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke();
    g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke();
  }
}, { repeat: [6, 4] });

const towerTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = "#1d2433"; g.fillRect(0, 0, w, h);
  const cols = 16, rows = 16;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const lit = Math.random() < 0.22;
    g.fillStyle = lit ? `hsl(${35 + Math.random() * 10},80%,${60 + Math.random() * 15}%)` : `hsl(220,30%,${16 + Math.random() * 10}%)`;
    g.fillRect(c * w / cols + 3, r * h / rows + 3, w / cols - 6, h / rows - 6);
  }
}, { repeat: [5, 3] });

const blobTex = canvasTex(256, 256, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
  gr.addColorStop(0, "rgba(0,0,0,.55)");
  gr.addColorStop(0.6, "rgba(0,0,0,.25)");
  gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, { srgb: false });

/* =========================================================
   WORLD
   ========================================================= */
function buildWorld() {
  // street & sidewalk
  const side = new THREE.Mesh(new THREE.PlaneGeometry(70, 14), std(0xffffff, 0.9, 0, { map: paverTex }));
  side.rotation.x = -Math.PI / 2; side.receiveShadow = true;
  add(side, 0, 0, 7);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(90, 40), std(0x3a3b40, 0.95));
  road.rotation.x = -Math.PI / 2; road.receiveShadow = true;
  add(road, 0, -0.12, 34);
  box(70, 0.18, 0.35, std(0xcfcfd2, 0.8), 0, -0.03, 14.1);
  // yellow parking lines like in front of the real shop
  const yellow = std(0xf2c230, 0.6);
  [-9, -3, 3, 9].forEach(x => {
    const l = box(0.12, 0.01, 8, yellow, x, 0.012, 9);
    l.rotation.y = 0.35;
  });

  // showroom floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xe6e3de, map: floorTex, roughness: 0.14, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  add(floor, 0, 0.02, -8);
  box(24.6, 0.12, 0.5, M.gold, 0, 0.04, 0.2); // threshold

  // walls & ceiling
  box(24, 4.3, 0.3, M.beige, 0, 2.15, -16.15);
  box(0.3, 4.3, 16.4, M.beige, -12.15, 2.15, -8);
  box(0.3, 4.3, 16.4, M.beige, 12.15, 2.15, -8);
  box(24.6, 0.35, 16.6, M.wall, 0, 4.32, -8);
  // dark coffer with linear lights (like the real ceiling)
  box(21, 0.08, 12.5, M.dark, 0, 4.11, -8.5);
  for (let i = 0; i < 9; i++) box(19, 0.03, 0.06, M.lightStrip, 0, 4.06, -3.3 - i * 1.3);
  // spot "cans" along the front
  for (let x = -10; x <= 10; x += 2.5) {
    const can = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 16), M.dark), x, 4.08, -1.2);
    add(new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), M.lightStrip), 0, -0.061, 0, can).rotation.x = Math.PI / 2;
  }

  // back wall: purple feature panel with crest
  const crestTex = canvasTex(1024, 640, (g, w, h) => {
    g.fillStyle = "#4a2f5c"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#d8b56c"; g.lineWidth = 8;
    g.beginPath(); g.arc(w / 2, h * 0.38, 110, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#d8b56c";
    g.font = "800 150px Alexandria, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("M", w / 2, h * 0.39);
    g.direction = "rtl";
    g.font = "700 74px Alexandria, sans-serif";
    g.fillText("موليير أوتو", w / 2, h * 0.75);
  });
  box(6.5, 3.2, 0.12, std(0xffffff, 0.7, 0, { map: crestTex }), -0.5, 2.1, -15.95);

  // columns
  [[-4.6, -7.8], [6.8, -6.4], [2.2, -13]].forEach(([x, z]) => {
    const c = add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 4.2, 32), M.wall), x, 2.1, z);
    c.castShadow = c.receiveShadow = true;
    box(1.05, 0.06, 1.05, M.gold, x, 0.05, z);
  });
  // black diagonal steel beams in the left wing (behind the Ferrari)
  beam([-10.8, 0, -8.8], [-9.0, 4.1, -9.6], 0.22, M.steel);
  beam([-5.6, 0, -9.6], [-7.3, 4.1, -10.2], 0.22, M.steel);

  // ---------- storefront ----------
  const front = new THREE.Group(); scene.add(front);
  const H = 3.9;
  const mullX = [-12, -9, -6, -3, -0.2, 2.4, 5.4, 8.7, 12];
  mullX.forEach(x => box(0.09, H, 0.12, M.gold, x, H / 2, 0, front));
  box(24.2, 0.14, 0.18, M.gold, 0, H, 0, front);
  box(24.2, 0.1, 0.16, M.gold, 0, 0.08, 0, front);
  // a black round pillar standing in front of the glass (seen in the footage)
  const pil = add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, H, 20), M.steel), 3.9, H / 2, 0.45);
  pil.castShadow = true;

  const pane = (x0, x1, z = 0) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    const g = new THREE.Group();
    add(new THREE.Mesh(new THREE.PlaneGeometry(w, H - 0.1), M.glass), 0, H / 2, 0, g);
    add(new THREE.Mesh(new THREE.PlaneGeometry(w, 0.12), M.frost), 0, 1.05, 0.005, g);
    add(new THREE.Mesh(new THREE.PlaneGeometry(w, 0.05), M.frost), 0, 1.25, 0.005, g);
    g.position.set(cx, 0, z);
    front.add(g);
    return g;
  };
  for (let i = 0; i < mullX.length - 1; i++) {
    if (mullX[i] === -0.2) continue; // door opening
    pane(mullX[i] + 0.05, mullX[i + 1] - 0.05);
  }
  // sliding doors
  const doorL = pane(-0.2, 1.1, 0.09);
  const doorR = pane(1.1, 2.4, 0.09);
  [doorL, doorR].forEach((d, k) => {
    const bar = add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 12), M.chrome), k ? -0.5 : 0.5, 1.2, 0.12, d);
    bar.castShadow = true;
    box(1.3, 0.06, 0.06, M.gold, 0, H - 0.1, 0, d);
    box(0.05, H - 0.1, 0.06, M.gold, k ? 0.63 : -0.63, H / 2, 0, d);
  });
  doors.L = doorL; doors.R = doorR;

  // ---------- facade above ----------
  // sign band
  const signTex = canvasTex(4096, 272, (g, w, h) => {
    g.fillStyle = "#f6f4f0"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#3b3b40"; g.textBaseline = "middle";
    // Arabic
    g.direction = "rtl"; g.textAlign = "center";
    g.font = "800 150px Alexandria, sans-serif";
    g.fillText("موليير أوتو", w * 0.64, h * 0.4);
    g.font = "500 46px Alexandria, sans-serif";
    g.fillText("لتجارة السيارات الجديدة والمستعملة", w * 0.64, h * 0.8);
    // Latin
    g.direction = "ltr";
    g.font = "800 112px Alexandria, sans-serif";
    g.fillText("MULLINER AUTO", w * 0.28, h * 0.44);
    g.font = "500 30px Alexandria, sans-serif";
    g.fillText("NEW & PRE-OWNED CAR TRADING", w * 0.28, h * 0.78);
    // crest
    g.strokeStyle = "#c9a45c"; g.lineWidth = 7;
    g.beginPath(); g.arc(w * 0.08, h / 2, 78, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#c9a45c"; g.font = "800 92px Alexandria, sans-serif";
    g.fillText("M", w * 0.08, h / 2 + 4);
    g.fillRect(0, h - 10, w, 10);
  });
  const signMat = std(0xffffff, 0.5, 0, { map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.28 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(24.8, 1.65, 0.6), [M.wall, M.wall, M.wall, M.wall, signMat, M.wall]);
  sign.castShadow = true;
  add(sign, 0, 4.95, 0.25);
  box(25, 0.1, 0.8, M.gold, 0, 4.1, 0.3);
  box(25, 0.12, 0.8, M.dark, 0, 5.8, 0.3);

  // tower above
  const tower = new THREE.Mesh(new THREE.BoxGeometry(27, 16, 12),
    std(0x26314a, 0.25, 0.5, { emissiveMap: towerTex, emissive: 0xffffff, emissiveIntensity: 0.4, map: towerTex }));
  add(tower, 0, 5.85 + 8, -5.5);
  // golden fins on the right corner
  for (let i = 0; i < 4; i++) box(0.12, 5.8, 0.6, M.gold, 12.5 + i * 0.35, 2.9, 0.2 + i * 0.05);
  // side buildings
  box(14, 9, 14, std(0xb9b2a6, 0.9), -20, 4.5, -6);
  box(14, 12, 14, std(0x9fa6ad, 0.8), 20.5, 6, -6);

  // palms & lamps
  const palm = (x, z, s = 1) => {
    const g = new THREE.Group();
    const trunk = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 4.5 * s, 10), std(0x8a6a4a, 0.9)), 0, 2.25 * s, 0, g);
    trunk.castShadow = true;
    const leaf = std(0x3f8f4f, 0.8);
    for (let i = 0; i < 7; i++) {
      const l = add(new THREE.Mesh(new THREE.ConeGeometry(0.28 * s, 2.4 * s, 6), leaf), 0, 4.5 * s, 0, g);
      l.geometry.translate(0, 1.2 * s, 0);
      l.rotation.set(1.15, (i / 7) * Math.PI * 2, 0, "YXZ");
      l.castShadow = true;
    }
    g.position.set(x, 0, z);
    scene.add(g);
  };
  palm(-14.5, 2.5); palm(14.8, 3, 1.1); palm(-17, 9, 0.9); palm(17, 10);
  const lamp = (x, z) => {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 10), M.steel), x, 2.5, z).castShadow = true;
    box(0.9, 0.12, 0.3, M.steel, x - 0.35, 5, z);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.2), M.lightStrip), x - 0.4, 4.93, z);
  };
  [-13.5, 13.5].forEach(x => lamp(x, 13.4));
}

/* =========================================================
   CARS – toy-like, extruded side profiles with rounded bevels
   ========================================================= */
function bodyShape(s) {
  const { L, clear, noseH, hx, belt, tailBelt, tailH, wheelR, fx, rx } = s;
  const archR = wheelR + 0.1;
  const yb = clear + 0.06, h2 = L / 2;
  const sh = new THREE.Shape();
  sh.moveTo(-h2 + 0.2, yb);
  sh.quadraticCurveTo(-h2, yb, -h2, yb + 0.18);
  sh.quadraticCurveTo(-h2 - 0.02, noseH, -h2 + 0.4, noseH);
  sh.quadraticCurveTo(hx - 0.3, belt - 0.02, hx, belt);
  sh.lineTo(h2 - 0.35, tailBelt);
  sh.quadraticCurveTo(h2, tailH, h2, tailH - 0.3);
  sh.lineTo(h2, yb + 0.15);
  sh.quadraticCurveTo(h2, yb, h2 - 0.2, yb);
  // rear arch
  sh.lineTo(rx + archR, yb);
  sh.lineTo(rx + archR, wheelR);
  sh.absarc(rx, wheelR, archR, 0, Math.PI, false);
  sh.lineTo(rx - archR, yb);
  // front arch
  sh.lineTo(fx + archR, yb);
  sh.lineTo(fx + archR, wheelR);
  sh.absarc(fx, wheelR, archR, 0, Math.PI, false);
  sh.lineTo(fx - archR, yb);
  sh.closePath();
  return sh;
}
function cabinShape(s) {
  const { hx, belt, tailBelt, roofH, wsRun, roofEnd, rearEnd } = s;
  const base = Math.min(belt, tailBelt) - 0.06;
  const re = Math.min(rearEnd, s.L / 2 - 0.3);
  const sh = new THREE.Shape();
  sh.moveTo(hx - 0.05, base);
  sh.lineTo(hx + 0.02, belt);
  sh.quadraticCurveTo(hx + wsRun * 0.55, roofH, hx + wsRun, roofH);
  sh.lineTo(roofEnd, roofH);
  sh.quadraticCurveTo(re - 0.25, roofH - 0.02, re, tailBelt);
  sh.lineTo(re, base);
  sh.closePath();
  return sh;
}

// pinch the slab: rounder nose/tail in plan view, tuck the sides in towards the top
function sculpt(geo, s, y0, y1, tuck) {
  const p = geo.attributes.position, h2 = s.L / 2 + 0.1;
  for (let i = 0; i < p.count; i++) {
    const u = Math.min(1, Math.abs(p.getX(i)) / h2);
    const plan = 1 - 0.2 * Math.pow(u, 3);
    const top = 1 - tuck * smooth(y0, y1, p.getY(i));
    p.setZ(i, p.getZ(i) * plan * top);
  }
  p.needsUpdate = true;
}

const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1a222c, roughness: 0.05, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.6 });
const tireMat = std(0x141416, 0.85);
const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 1.6, roughness: 0.2 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff2a2a, emissiveIntensity: 1.4, roughness: 0.3 });
const grilleMat = std(0x111114, 0.5, 0.3);

function wheel(r, w, rimColor, caliper) {
  const g = new THREE.Group();
  const tire = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 32), tireMat), 0, 0, 0, g);
  tire.rotation.x = Math.PI / 2; tire.castShadow = true;
  const rimM = std(rimColor, 0.25, 0.9);
  const rim = add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.66, w + 0.02, 28), rimM), 0, 0, 0, g);
  rim.rotation.x = Math.PI / 2;
  const hub = add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.14, r * 0.14, w + 0.05, 12), std(0x333338, 0.4, 0.8)), 0, 0, 0, g);
  hub.rotation.x = Math.PI / 2;
  // spokes on the outer face
  const spokeM = std(0x3a3d42, 0.35, 0.8);
  for (let i = 0; i < 5; i++) {
    const sp = add(new THREE.Mesh(new THREE.BoxGeometry(r * 1.2, r * 0.13, 0.03), spokeM), 0, 0, w / 2 + 0.012, g);
    sp.rotation.z = (i / 5) * Math.PI;
  }
  if (caliper) {
    const cal = add(new THREE.Mesh(new THREE.BoxGeometry(r * 0.35, r * 0.5, 0.04), std(caliper, 0.4)), r * 0.38, r * 0.15, w / 2 - 0.005, g);
    cal.rotation.z = 0.5;
  }
  return g;
}

function blob(L, W) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.9, W + 0.9),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  m.renderOrder = 1;
  return m;
}

const PROFILES = {
  supercar: { L: 4.6, W: 1.96, clear: 0.12, wheelR: 0.36, fx: -1.38, rx: 1.36, noseH: 0.5, hx: -0.72, belt: 0.78, tailBelt: 0.9, tailH: 0.98, roofH: 1.17, wsRun: 0.9, roofEnd: 0.6, rearEnd: 1.95, cabinW: 1.42 },
  coupe:    { L: 4.5, W: 1.86, clear: 0.13, wheelR: 0.35, fx: -1.25, rx: 1.27, noseH: 0.64, hx: -0.55, belt: 0.88, tailBelt: 0.86, tailH: 0.96, roofH: 1.3, wsRun: 0.72, roofEnd: 0.45, rearEnd: 2.0, cabinW: 1.38 },
  suv:      { L: 4.95, W: 2.02, clear: 0.2, wheelR: 0.42, fx: -1.56, rx: 1.5, noseH: 0.86, hx: -0.6, belt: 1.06, tailBelt: 1.1, tailH: 1.16, roofH: 1.6, wsRun: 0.82, roofEnd: 0.95, rearEnd: 2.1, cabinW: 1.56 },
  gt:       { L: 4.9, W: 1.96, clear: 0.14, wheelR: 0.38, fx: -1.5, rx: 1.45, noseH: 0.64, hx: -0.48, belt: 0.9, tailBelt: 0.92, tailH: 1.0, roofH: 1.36, wsRun: 0.86, roofEnd: 0.8, rearEnd: 2.05, cabinW: 1.46 },
};

function makeCar({ type, color, rim = 0xb8bcc2, caliper = null, metal = 0.25 }) {
  if (type === "gwagon") return makeG({ color, rim });
  const s = PROFILES[type];
  const car = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: metal, clearcoat: 1, clearcoatRoughness: 0.08 });
  const bt = 0.12, bs = 0.08;

  const bGeo = new THREE.ExtrudeGeometry(bodyShape(s), { depth: s.W - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 6, curveSegments: 28 });
  bGeo.translate(0, 0, -(s.W - 2 * bt) / 2);
  sculpt(bGeo, s, s.clear + 0.2, Math.max(s.belt, s.tailBelt) + 0.12, 0.12);
  const body = add(new THREE.Mesh(bGeo, paint), 0, 0, 0, car);
  body.castShadow = true; body.receiveShadow = true;

  const cGeo = new THREE.ExtrudeGeometry(cabinShape(s), { depth: s.cabinW - 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.06, bevelSegments: 5, curveSegments: 20 });
  cGeo.translate(0, 0, -(s.cabinW - 0.2) / 2);
  sculpt(cGeo, s, Math.min(s.belt, s.tailBelt), s.roofH + 0.1, 0.3);
  const cab = add(new THREE.Mesh(cGeo, glassMat), 0, 0, 0, car);
  cab.castShadow = true;
  // body-coloured roof panel
  const roofLen = s.roofEnd - (s.hx + s.wsRun) + 0.3;
  rbox(roofLen - 0.2, 0.06, s.cabinW * 0.66, 0.03, paint, (s.roofEnd + s.hx + s.wsRun) / 2, s.roofH + 0.06, 0, car);

  // wheels
  const ww = 0.3, wz = s.W / 2 - ww / 2 + 0.02;
  [s.fx, s.rx].forEach(x => [1, -1].forEach(side => {
    const w = wheel(s.wheelR, ww, rim, caliper);
    w.position.set(x, s.wheelR, side * wz);
    if (side < 0) w.rotation.y = Math.PI;
    car.add(w);
  }));

  // lights
  const h2 = s.L / 2;
  [1, -1].forEach(side => {
    const hl = rbox(0.14, 0.1, 0.5, 0.04, headMat, -h2 + 0.14, s.noseH - 0.07, side * (s.W / 2 - 0.4), car);
    hl.rotation.y = side * 0.35;
    hl.castShadow = false;
  });
  const tl = rbox(0.06, 0.07, s.W - 0.35, 0.03, tailMat, h2 + 0.05, s.tailH - 0.32, 0, car);
  tl.castShadow = false;
  // lower intake
  rbox(0.1, 0.2, s.W - 0.7, 0.06, grilleMat, -h2 - 0.02, s.clear + 0.3, 0, car).castShadow = false;
  [1, -1].forEach(sd => rbox(0.1, 0.18, 0.32, 0.05, grilleMat, -h2 + 0.02, s.clear + 0.34, sd * (s.W / 2 - 0.3), car).castShadow = false);

  car.add(blob(s.L, s.W));
  car.userData.size = [s.L, s.W];
  return car;
}

function makeG({ color, rim }) {
  const car = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12 });
  const L = 4.8, W = 1.98, clear = 0.26, r = 0.43;
  rbox(L, 1.0, W, 0.14, paint, 0, clear + 0.55, 0, car);
  // greenhouse
  const cab = rbox(L * 0.66, 0.78, W * 0.9, 0.08, glassMat, 0.45, clear + 1.42, 0, car);
  rbox(L * 0.68, 0.09, W * 0.94, 0.04, paint, 0.45, clear + 1.85, 0, car);
  // pillars (body coloured)
  [-1.05, 0.25, 1.95].forEach(x => rbox(0.12, 0.78, W * 0.93, 0.03, paint, x, clear + 1.42, 0, car));
  // flares
  [-1.5, 1.5].forEach(x => [1, -1].forEach(sd => rbox(1.1, 0.16, 0.18, 0.06, paint, x, clear + 0.72, sd * (W / 2 + 0.03), car)));
  // grille + round lights
  rbox(0.08, 0.55, W * 0.62, 0.03, grilleMat, -L / 2 - 0.03, clear + 0.62, 0, car);
  [1, -1].forEach(sd => {
    const hl = add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 24), headMat), -L / 2 - 0.02, clear + 0.68, sd * (W / 2 - 0.25), car);
    hl.rotation.z = Math.PI / 2;
    rbox(0.06, 0.32, 0.1, 0.02, tailMat, L / 2 + 0.02, clear + 0.75, sd * (W / 2 - 0.12), car).castShadow = false;
  });
  // bull bar
  rbox(0.1, 0.1, W * 0.8, 0.04, M.steel, -L / 2 - 0.25, clear + 0.25, 0, car);
  // wheels
  const ww = 0.34, wz = W / 2 - ww / 2 + 0.06;
  [-1.5, 1.5].forEach(x => [1, -1].forEach(sd => {
    const w = wheel(r, ww, rim);
    w.position.set(x, r, sd * wz);
    if (sd < 0) w.rotation.y = Math.PI;
    car.add(w);
  }));
  car.add(blob(L, W));
  car.userData.size = [L, W];
  return car;
}

// point the car's nose (local -x) towards a spot on the floor
function place(car, x, z, lookX, lookZ) {
  car.position.set(x, 0.02, z);
  const dx = lookX - x, dz = lookZ - z;
  // rotating local (-1,0,0) by θ about Y gives (-cosθ, 0, sinθ)
  car.rotation.y = Math.atan2(dz, -dx);
  scene.add(car);
  return car;
}

export const CARS = {
  mclaren: { type: "supercar", color: 0xff6410, caliper: 0x1e6bff, rim: 0x4a4e55 },
  porsche: { type: "coupe", color: 0xc9c3b3, metal: 0.7, rim: 0x8c9096 },
  ferrari: { type: "suv", color: 0xffc914, caliper: 0xffc914, rim: 0x3c3f45 },
  g63:     { type: "gwagon", color: 0xf1eee6, rim: 0x2e3034 },
  aston:   { type: "gt", color: 0x9aa0a6, metal: 0.6, rim: 0x3c3f45 },
  bentley: { type: "gt", color: 0xf4f2ec, metal: 0.1 },
};

const doors = {};

const placed = {};
function buildCars() {
  placed.mclaren = place(makeCar(CARS.mclaren), 5.4, -2.5, -10, -2.1);   // behind the glass, facing left – like the real one
  placed.porsche = place(makeCar(CARS.porsche), 3.8, -7.6, -4, -7);
  placed.ferrari = place(makeCar(CARS.ferrari), -8.1, -5.4, 0, -5.3);    // left wing, 3/4 to the visitor
  placed.g63 = place(makeCar(CARS.g63), -1.4, -11.8, 2.5, -6);
  place(makeCar(CARS.aston), -10.2, -11.6, -5, -8);
  place(makeCar(CARS.bentley), 8.6, -11.4, 2, -9);
}

/* =========================================================
   REAL CAR MODELS (glTF from Sketchfab, optimized with gltf-transform)
   Each one is normalised to: nose towards local -x, wheels on y = 0,
   centred, scaled to the real car length. The toy car stays in place
   until its model has loaded.
   ========================================================= */
const REAL = {
  //        file                      real length  paint material   paint colour  turn to put the nose on -x
  mclaren: { file: "models/mclaren.glb", len: 4.6,  paint: /Paint_Material/i, color: 0xff5a0a, metal: 0.35, rough: 0.18, ry: Math.PI },
  porsche: { file: "models/porsche.glb", len: 4.52, paint: /^SMI_ChangeA_Cabin1$/i, color: 0xe9e0cb, metal: 0.75, rough: 0.25, ry: Math.PI },
  ferrari: { file: "models/ferrari.glb", len: 4.97, paint: /^Color1Mtl$/i,    color: 0xffc400, metal: 0.3,  rough: 0.2,  ry: 0 },
  g63:     { file: "models/g63.glb",     len: 4.87, paint: /^jeep__paint$/i,  color: 0xf2f0ea, metal: 0.15, rough: 0.3,  ry: Math.PI },
};
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const templates = {};

// bounds from the vertices the triangles actually use (some models carry stray unused vertices)
const _v = new THREE.Vector3();
function usedBox(root) {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index;
    const n = idx ? idx.count : pos.count;
    const step = Math.max(1, Math.floor(n / 20000));
    for (let i = 0; i < n; i += step) {
      _v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld);
      box.expandByPoint(_v);
    }
  });
  return box;
}

function normalise(root, cfg) {
  const holder = new THREE.Group();
  holder.add(root);
  root.updateMatrixWorld(true);
  let box = usedBox(root);
  let size = box.getSize(new THREE.Vector3());
  // lay it down if it came in Z-up
  if (size.y > size.x && size.y > size.z) { root.rotation.x = -Math.PI / 2; root.updateMatrixWorld(true); box = usedBox(root); box.getSize(size); }
  // length along x
  if (size.z > size.x) root.rotation.y += Math.PI / 2;
  root.rotation.y += cfg.ry || 0;
  root.updateMatrixWorld(true);
  box = usedBox(root); box.getSize(size);
  const s = cfg.len / Math.max(size.x, size.z);
  root.scale.multiplyScalar(s);
  root.updateMatrixWorld(true);
  box = usedBox(root);
  const c = box.getCenter(new THREE.Vector3());
  root.position.x -= c.x; root.position.z -= c.z; root.position.y -= box.min.y;
  return holder;
}

function dressMaterials(root, cfg) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      if (!m) return;
      if (cfg.paint.test(m.name || "")) {
        m.color.setHex(cfg.color);
        m.metalness = cfg.metal; m.roughness = cfg.rough;
        if ("clearcoat" in m) { m.clearcoat = 1; m.clearcoatRoughness = 0.06; }
        m.envMapIntensity = 1.2;
      }
    });
  });
}

export function loadRealCars(onEach) {
  return Promise.all(Object.entries(REAL).map(([id, cfg]) =>
    loader.loadAsync(cfg.file).then(gltf => {
      dressMaterials(gltf.scene, cfg);
      const model = normalise(gltf.scene, cfg);
      templates[id] = model;
      const slot = placed[id];
      if (slot) {
        const [L, W] = [cfg.len, slot.userData.size ? slot.userData.size[1] : 2];
        slot.clear();
        slot.add(model.clone());
        slot.add(blob(L, W));
      }
      onEach && onEach(id);
    }).catch(err => console.warn("model failed:", id, err))
  ));
}

/* =========================================================
   CAMERA PATH – one point per beat of the walk
   ========================================================= */
const P = [
  [-2.8, 2.7, 20],    // 0 street, whole facade (3/4 so the title has room)
  [4.6, 2.0, 11],     // 1 walking up
  [7.6, 1.55, 4.6],   // 2 McLaren through the glass
  [1.1, 1.65, 3.2],   // 3 in front of the door
  [1.1, 1.62, -1.0],  // 4 through the door
  [-0.3, 1.6, -2.4],  // 5 Porsche
  [-1.6, 1.6, -1.6],  // 6 turning left
  [-2.4, 1.6, -0.6],  // 7 Ferrari
].map(p => new THREE.Vector3(...p));
const T = [
  [5.5, 2.9, 0],
  [4.5, 1.3, -2],
  [6.9, 0.7, -2.5],
  [1.1, 1.5, -5],
  [2.2, 1.0, -7],
  [5.06, 0.6, -6.6],
  [-6.5, 1.0, -6],
  [-6.94, 0.7, -6.78],
].map(p => new THREE.Vector3(...p));
const posCurve = new THREE.CatmullRomCurve3(P, false, "centripetal");
const tgtCurve = new THREE.CatmullRomCurve3(T, false, "centripetal");
const N = P.length - 1;

// scroll progress -> point index (flat = the camera waits there)
const KEYS = [[0, 0], [0.07, 0], [0.28, 2], [0.40, 2], [0.50, 3.25], [0.60, 5], [0.72, 5], [0.86, 7], [1, 7]];
function pathAt(p) {
  for (let k = 1; k < KEYS.length; k++) {
    const [p0, v0] = KEYS[k - 1], [p1, v1] = KEYS[k];
    if (p <= p1) {
      const t = (p - p0) / (p1 - p0 || 1);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      return (v0 + (v1 - v0) * e) / N;
    }
  }
  return 1;
}

/* =========================================================
   RUN
   ========================================================= */
let cur = 0;
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener("pointermove", e => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });

const tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3();
function placeCamera(t) {
  posCurve.getPoint(t, tmpP);
  tgtCurve.getPoint(t, tmpT);
  camera.position.copy(tmpP);
  tmpT.x += mouse.sx * 0.6;
  tmpT.y -= mouse.sy * 0.35;
  camera.lookAt(tmpT);
  const open = smooth(2.25 / N, 3.0 / N, t);
  if (doors.L) { doors.L.position.x = 0.45 - open * 1.25; doors.R.position.x = 1.75 + open * 1.25; }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 66 : 48;
  camera.updateProjectionMatrix();
}

/* =========================================================
   BAKED SHOWROOM (built in Blender from the footage, lighting baked)
   BAKE_* meshes carry their final lighting in an emissive texture,
   NB_* parts get live materials here (glass, doors, tower, road).
   Add ?world=old to the URL to get the hand-coded version back.
   ========================================================= */
function finishShowroom(root) {
  root.traverse(o => {
    if (o.name === "NB_doorL") doors.L = o;
    if (o.name === "NB_doorR") doors.R = o;
    if (!o.isMesh) return;
    const n = o.name;
    if (n.startsWith("BAKE_")) {
      const map = o.material.emissiveMap;
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      o.material = n === "BAKE_floor"
        // lightmapped colour + live reflections of the cars and lights
        ? new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: map, roughness: 0.1, metalness: 0, envMapIntensity: 0.9, toneMapped: false })
        : new THREE.MeshBasicMaterial({ map, toneMapped: false });
      o.receiveShadow = n === "BAKE_floor";
      return;
    }
    if (/glass/i.test(n)) { o.material = M.glass; o.renderOrder = 2; return; }
    if (/handle|frame/i.test(n)) { o.material = M.chrome; return; }
    if (n.startsWith("NB_tower")) {
      o.material = std(0x1c2633, 0.12, 0.85, { emissiveMap: towerTex, emissive: 0xffffff, emissiveIntensity: 0.25, map: towerTex });
      return;
    }
    if (n.startsWith("NB_road")) { o.material = std(0x2a2b30, 0.95); o.receiveShadow = true; return; }
  });
}

function loadShowroom() {
  return loader.loadAsync("models/showroom.glb").then(g => { finishShowroom(g.scene); scene.add(g.scene); });
}

export async function init({ getProgress, onFrame }) {
  try { await Promise.race([document.fonts.load("800 100px Alexandria"), new Promise(r => setTimeout(r, 2500))]); } catch {}
  if (new URLSearchParams(location.search).get("world") === "old") buildWorld();
  else await loadShowroom().catch(err => { console.warn("baked showroom failed, using the coded one", err); buildWorld(); });
  buildCars();
  resize();
  addEventListener("resize", resize);

  const loop = () => {
    const target = pathAt(getProgress());
    cur += (target - cur) * 0.075;
    if (Math.abs(target - cur) < 1e-4) cur = target;
    mouse.sx += (mouse.x - mouse.sx) * 0.05;
    mouse.sy += (mouse.y - mouse.sy) * 0.05;
    placeCamera(cur);
    renderer.render(scene, camera);
    onFrame && onFrame(cur);
    requestAnimationFrame(loop);
  };
  placeCamera(0);
  renderer.render(scene, camera);
  const facadeShot = renderer.domElement.toDataURL("image/jpeg", 0.85);
  requestAnimationFrame(loop);
  return { facadeShot };
}

/* studio renders of each car for the inventory cards */
export function renderThumbs(ids, w = 800, h = 600) {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(w, h, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const pm = new THREE.PMREMGenerator(r);
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x1a1a1d);
  s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  s.environmentIntensity = 0.8;
  s.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-4, 6, 5); s.add(key);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(6, 48), std(0x26262a, 0.4));
  fl.rotation.x = -Math.PI / 2; s.add(fl);
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 50);
  const out = {};
  ids.forEach(id => {
    const car = templates[id] ? templates[id].clone() : makeCar(CARS[id]);
    car.rotation.y = 0.45;
    s.add(car);
    cam.position.set(-4.4, 1.7, 4.9);
    cam.lookAt(0, 0.6, 0);
    r.render(s, cam);
    out[id] = r.domElement.toDataURL("image/jpeg", 0.88);
    s.remove(car);
  });
  r.dispose();
  return out;
}
