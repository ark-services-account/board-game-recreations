import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LOOP, PLAYER_COLOURS, RED_AFTER, SITES, SQUARES, YELLOW_AFTER, money } from './shared.ts';
import type { Activity, PermitFace, SiteState } from './shared.ts';
import { BANK, BOARD, DICE_TRAY, LANDMARKS, PARCELS, PERIMETER, ROAD, TILE, along, lineFrame, sideNormal, squareFrame } from './layout.ts';
import type { Point } from './layout.ts';
import { buildCar, buildDoor, buildLandmark, buildSite, buildTree } from './models.ts';
import type { SiteModel } from './models.ts';
import { SQUARE_COLOURS, SQUARE_ICONS } from './squares.ts';

// Texture pixels per world unit: about 1,500 × 1,350 for the whole board, enough for a phone and kind to its memory.
const PX = 72;
const SURFACE = 0.3;
const W = BOARD.x * 2;
const D = BOARD.z * 2;

function drawIcon(g: CanvasRenderingContext2D, path: string, cx: number, cy: number, size: number, colour: string, angle = 0) {
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  g.translate(-size / 2, -size / 2);
  g.scale(size / 24, size / 24);
  g.fillStyle = colour;
  g.fill(new Path2D(path), 'evenodd');
  g.restore();
}

const X = (x: number) => (x + BOARD.x) * PX;
const Y = (z: number) => (z + BOARD.z) * PX;

function boardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * PX);
  canvas.height = Math.round(D * PX);
  const g = canvas.getContext('2d')!;
  // Grass with soft mottling.
  g.fillStyle = '#86c06a';
  g.fillRect(0, 0, canvas.width, canvas.height);
  for (let k = 0; k < 900; k++) {
    g.fillStyle = k % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(30,80,20,0.06)';
    const r = 10 + (k * 37) % 40;
    g.beginPath();
    g.arc((k * 977) % canvas.width, (k * 613) % canvas.height, r, 0, Math.PI * 2);
    g.fill();
  }
  // Sea along the bottom, with a sandy shore.
  const shore = Y(8.45);
  g.fillStyle = '#f0dca4';
  g.fillRect(0, shore - 26, canvas.width, 40);
  const sea = g.createLinearGradient(0, shore, 0, canvas.height);
  sea.addColorStop(0, '#5cc3d6');
  sea.addColorStop(1, '#2b8fb3');
  g.fillStyle = sea;
  g.fillRect(0, shore, canvas.width, canvas.height - shore);
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 4;
  for (let k = 0; k < 14; k++) {
    g.beginPath();
    const x0 = (k * 173) % canvas.width;
    g.moveTo(x0, shore + 30 + (k % 3) * 22);
    g.quadraticCurveTo(x0 + 30, shore + 20 + (k % 3) * 22, x0 + 60, shore + 30 + (k % 3) * 22);
    g.stroke();
  }
  // Lake inside the loop on the left.
  g.fillStyle = '#4fb4cf';
  g.beginPath();
  g.ellipse(X(-4.75), Y(0.25), 1.05 * PX, 1.9 * PX, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#e8d9a8';
  g.lineWidth = 10;
  g.stroke();
  // Airfield apron and runway by the hangar (outside the bottom-right corner).
  g.fillStyle = '#b9bcb4';
  g.beginPath();
  g.moveTo(X(7.4), Y(5.2));
  g.lineTo(X(10.6), Y(4.4));
  g.lineTo(X(10.6), Y(9.4));
  g.lineTo(X(6.2), Y(9.4));
  g.lineTo(X(6.2), Y(7.0));
  g.closePath();
  g.fill();
  g.fillStyle = '#5d625f';
  g.fillRect(X(9.6), Y(-0.2), 0.8 * PX, 8.5 * PX);
  g.fillStyle = '#ffffff';
  for (let z = 0; z < 8; z += 1.1) g.fillRect(X(9.97), Y(0.1 + z), 0.06 * PX, 0.55 * PX);
  // Town plaza in the middle of the loop.
  g.fillStyle = '#e9ddc2';
  g.beginPath();
  g.roundRect(X(-2.0), Y(-1.6), 4.3 * PX, 6.1 * PX, 30);
  g.fill();
  g.strokeStyle = '#d4c3a0';
  g.lineWidth = 3;
  for (let x = -2; x <= 2.3; x += 0.5) { g.beginPath(); g.moveTo(X(x), Y(-1.6)); g.lineTo(X(x), Y(4.5)); g.stroke(); }
  for (let z = -1.6; z <= 4.5; z += 0.5) { g.beginPath(); g.moveTo(X(-2), Y(z)); g.lineTo(X(2.3), Y(z)); g.stroke(); }
  // The road: a kerb, then asphalt.
  const trace = () => {
    g.beginPath();
    for (let k = 0; k <= 240; k++) {
      const f = along(k / 240 * PERIMETER);
      if (k) g.lineTo(X(f.x), Y(f.z)); else g.moveTo(X(f.x), Y(f.z));
    }
    g.closePath();
  };
  g.lineJoin = 'round';
  trace();
  g.strokeStyle = '#f4eee0';
  g.lineWidth = (ROAD.width + 0.16) * PX;
  g.stroke();
  trace();
  g.strokeStyle = '#4b5257';
  g.lineWidth = ROAD.width * PX;
  g.stroke();
  // Yellow-and-black kerbs where an entrance may not go.
  SITES.forEach(site => {
    for (const square of site.striped) {
      const f = squareFrame(square);
      const n = sideNormal(f, site.side);
      const cx = f.x + n.x * (ROAD.width / 2 + 0.04);
      const cz = f.z + n.z * (ROAD.width / 2 + 0.04);
      g.save();
      g.translate(X(cx), Y(cz));
      g.rotate(Math.atan2(f.tz, f.tx));
      g.fillStyle = '#f2c230';
      g.fillRect(-TILE * PX / 2, -0.09 * PX, TILE * PX, 0.18 * PX);
      g.fillStyle = '#1b1b1b';
      for (let k = -TILE / 2; k < TILE / 2; k += 0.2) {
        g.beginPath();
        g.moveTo(k * PX, -0.09 * PX);
        g.lineTo((k + 0.1) * PX, -0.09 * PX);
        g.lineTo((k + 0.02) * PX, 0.09 * PX);
        g.lineTo((k - 0.08) * PX, 0.09 * PX);
        g.closePath();
        g.fill();
      }
      g.restore();
    }
  });
  // Squares.
  for (let square = 0; square <= LOOP; square++) {
    const f = squareFrame(square);
    const kind = SQUARES[square];
    g.save();
    g.translate(X(f.x), Y(f.z));
    g.rotate(Math.atan2(f.tz, f.tx));
    const w = TILE * PX * 0.9;
    const h = ROAD.width * PX * 0.84;
    g.fillStyle = kind === 'start' ? '#f6efe0' : '#5d656b';
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, 14);
    g.fill();
    if (kind !== 'start') {
      g.fillStyle = SQUARE_COLOURS[kind];
      g.beginPath();
      g.arc(0, 0, h * 0.34, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = '#ffffff';
      g.stroke();
      drawIcon(g, SQUARE_ICONS[kind], 0, 0, h * 0.42, '#ffffff', Math.PI / 2);
      g.fillStyle = '#e9edf0';
      g.font = '700 16px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.save();
      g.rotate(Math.PI / 2);
      g.fillText(String(square), 0, -w * 0.38);
      g.restore();
    } else {
      // Chequered start strip.
      for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
        g.fillStyle = (r + c) % 2 ? '#1b1b1b' : '#ffffff';
        g.fillRect(-w / 2 + 6 + c * 14, -h / 2 + 8 + r * (h - 16) / 4, 14, (h - 16) / 4);
      }
      g.fillStyle = '#1b1b1b';
      g.font = '900 25px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.save();
      g.rotate(Math.PI / 2);
      g.fillText('START', 0, -6);
      g.restore();
    }
    g.restore();
  }
  // Direction arrows between squares.
  for (let square = 0; square <= LOOP; square++) {
    const f = along((square + 1) * TILE);
    if (square === RED_AFTER || square === YELLOW_AFTER) continue;
    g.save();
    g.translate(X(f.x), Y(f.z));
    g.rotate(Math.atan2(f.tz, f.tx));
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath();
    g.moveTo(8, 0);
    g.lineTo(-5, -9);
    g.lineTo(-5, 9);
    g.closePath();
    g.fill();
    g.restore();
  }
  // The red (hangar) and yellow (control tower) lines across the road.
  for (const [after, colour, label] of [[RED_AFTER, '#e23a2e', '+' + money(2000)], [YELLOW_AFTER, '#f5c400', 'ENTRANCES']] as const) {
    const f = lineFrame(after);
    g.save();
    g.translate(X(f.x), Y(f.z));
    g.rotate(Math.atan2(f.tz, f.tx));
    g.fillStyle = colour;
    g.fillRect(-0.09 * PX, -(ROAD.width / 2 + 0.25) * PX, 0.18 * PX, (ROAD.width + 0.5) * PX);
    g.restore();
    const n = sideNormal(f, after === RED_AFTER ? 'out' : 'in');
    g.save();
    g.translate(X(f.x + n.x * (ROAD.width / 2 + 0.55)), Y(f.z + n.z * (ROAD.width / 2 + 0.55)));
    g.fillStyle = colour;
    g.beginPath();
    g.roundRect(-0.62 * PX, -0.2 * PX, 1.24 * PX, 0.4 * PX, 12);
    g.fill();
    g.fillStyle = after === RED_AFTER ? '#ffffff' : '#1b1b1b';
    g.font = '900 17px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 0, 2);
    g.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function canvasTexture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// three.js box faces: +x, −x, +y, −y, +z, −z.
const FACE_NORMALS = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];
const PIP_FACES = [1, 6, 2, 5, 3, 4];
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
const PERMIT_ORDER: PermitFace[] = ['green', 'red', 'green', 'free', 'green', 'double'];
export const DICE_MS = 1700;
export const DICE_HITS = [0.34, 0.58, 0.76];

function dieFace(background: string, draw: (g: CanvasRenderingContext2D) => void) {
  return new THREE.MeshStandardMaterial({ roughness: 0.28, map: canvasTexture(128, 128, g => {
    g.fillStyle = background;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(0,0,0,0.18)';
    g.lineWidth = 6;
    g.strokeRect(3, 3, 122, 122);
    draw(g);
  }) });
}

function pipFaces(background: string, pip: string) {
  return PIP_FACES.map(value => dieFace(background, g => {
    g.fillStyle = pip;
    for (const [x, y] of PIPS[value]) {
      g.beginPath();
      g.arc(64 + x * 31, 64 + y * 31, 12, 0, Math.PI * 2);
      g.fill();
    }
  }));
}

function permitFaces() {
  return PERMIT_ORDER.map(face => dieFace('#fbf8f0', g => {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (face === 'green' || face === 'red') {
      g.fillStyle = face === 'green' ? '#2f9e57' : '#d33a2c';
      g.beginPath();
      g.arc(64, 64, 42, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 12;
      g.lineCap = 'round';
      g.beginPath();
      if (face === 'green') { g.moveTo(44, 66); g.lineTo(58, 80); g.lineTo(86, 50); } else { g.moveTo(48, 48); g.lineTo(80, 80); g.moveTo(80, 48); g.lineTo(48, 80); }
      g.stroke();
    } else if (face === 'free') {
      g.fillStyle = '#e8a917';
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 20 : 46;
        const a = -Math.PI / 2 + k * Math.PI / 5;
        g.lineTo(64 + r * Math.cos(a), 60 + r * Math.sin(a));
      }
      g.closePath();
      g.fill();
      g.fillStyle = '#5a3d00';
      g.font = '900 20px system-ui, sans-serif';
      g.fillText('FREE', 64, 112);
    } else {
      g.fillStyle = '#7c4dd8';
      g.font = '900 64px system-ui, sans-serif';
      g.fillText('×2', 64, 68);
    }
  }));
}

type Throw = { mesh: THREE.Mesh; start: THREE.Vector3; bend: THREE.Vector3; end: THREE.Vector3; final: THREE.Quaternion; axis: THREE.Vector3; spin: number; t0: number };

function makeDice(scene: THREE.Scene) {
  const size = 0.95;
  const geometry = new THREE.BoxGeometry(size, size, size);
  const dice = {
    move: new THREE.Mesh(geometry, pipFaces('#fff8ea', '#1d2b4a')),
    nights: new THREE.Mesh(geometry, pipFaces('#1d2b4a', '#f5c64a')),
    permit: new THREE.Mesh(geometry, permitFaces()),
  };
  for (const die of Object.values(dice)) {
    die.castShadow = true;
    die.visible = false;
    scene.add(die);
  }
  const up = new THREE.Vector3(0, 1, 0);
  const finalFor = (face: number) => new THREE.Quaternion().setFromAxisAngle(up, (Math.random() - 0.5) * 1.4)
    .multiply(new THREE.Quaternion().setFromUnitVectors(FACE_NORMALS[face], up));
  const throws = new Map<THREE.Mesh, Throw & { hideAt: number }>();
  const temp = new THREE.Quaternion();
  const point = new THREE.Vector3();
  const height = (u: number) => u < DICE_HITS[0] ? 1 - (u / DICE_HITS[0]) ** 2
    : u < DICE_HITS[1] ? 0.28 * (1 - ((u - 0.46) / 0.12) ** 2)
    : u < DICE_HITS[2] ? 0.1 * (1 - ((u - 0.67) / 0.09) ** 2) : 0;
  return {
    /** Throw one die to land showing `value` (1–6 for pips, a permit face for the permit die). */
    throw(kind: 'move' | 'nights' | 'permit', value: number | PermitFace, t0: number, from: Point) {
      const mesh = dice[kind];
      const face = kind === 'permit' ? PERMIT_ORDER.indexOf(value as PermitFace) : PIP_FACES.indexOf(value as number);
      const offset = kind === 'move' ? -0.7 : kind === 'nights' ? 0.7 : 0;
      const end = new THREE.Vector3(DICE_TRAY.x + offset, 0, DICE_TRAY.z + (kind === 'permit' ? 0.7 : 0));
      const start = new THREE.Vector3(from.x, 4.5, from.z);
      const bend = start.clone().lerp(end, 0.55);
      throws.set(mesh, { mesh, start, bend, end, final: finalFor(face), t0, hideAt: t0 + DICE_MS + 3200,
        axis: new THREE.Vector3(Math.random() - 0.5, 0.4, Math.random() - 0.5).normalize(), spin: Math.PI * (8 + Math.random() * 3) });
    },
    frame(now: number) {
      let moving = false;
      for (const [mesh, item] of throws) {
        const elapsed = now - item.t0;
        if (elapsed < 0) continue;
        mesh.visible = true;
        const t = Math.min(1, elapsed / DICE_MS);
        const s = 1 - (1 - t) ** 2.2;
        point.set(0, 0, 0).addScaledVector(item.start, (1 - s) ** 2).addScaledVector(item.bend, 2 * (1 - s) * s).addScaledVector(item.end, s * s);
        const remaining = Math.max(0, 1 - t / 0.92) ** 1.8;
        mesh.position.set(point.x, SURFACE + size / 2 + height(t) * item.start.y + 0.25 * Math.min(1, remaining * 5), point.z);
        temp.setFromAxisAngle(item.axis, item.spin * remaining);
        mesh.quaternion.copy(item.final).multiply(temp);
        const fade = (now - item.hideAt) / 300;
        mesh.scale.setScalar(fade > 0 ? Math.max(0.001, 1 - fade) : 1);
        if (fade >= 1) { mesh.visible = false; throws.delete(mesh); }
        moving = true;
      }
      return moving;
    },
    clear() {
      for (const mesh of throws.keys()) mesh.visible = false;
      throws.clear();
    },
  };
}

export type BoardPlayer = { id: string; colour: number; pos: number; out: boolean };
export type BoardView = { sites: SiteState[]; doors: number[]; players: BoardPlayer[] };
export type Pick = { kind: 'site'; site: number } | { kind: 'square'; square: number } | { kind: 'player'; id: string };

type Tween = { start: number; dur: number; step: (t: number) => void; done?: () => void };

export function mountBoard(host: HTMLElement, onPick: (pick: Pick) => void, fallback: () => void, demo = false) {
  // High-DPI screens are sharp enough without antialiasing, and a large canvas is capped at 1.5× to save memory.
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: devicePixelRatio < 1.5, powerPreference: 'high-performance' });
  const ratio = () => Math.min(devicePixelRatio, host.clientWidth * host.clientHeight > 600_000 ? 1.5 : 2);
  renderer.setPixelRatio(ratio());
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  let destroyed = false;
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); if (!destroyed) fallback(); });
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 220);
  const target = new THREE.Vector3(0, 0, 0.3);
  const tilt = 0.86;
  let distance = 30;
  const place = () => camera.position.set(target.x, target.y + Math.sin(tilt) * distance, target.z + Math.cos(tilt) * distance);
  place();
  camera.lookAt(target);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enablePan = !demo;
  controls.screenSpacePanning = false;
  controls.enableZoom = !demo;
  controls.enableRotate = !demo;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.rotateSpeed = 0.6;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = 1.2;
  controls.enableDamping = true;
  renderer.domElement.style.touchAction = demo ? 'pan-y' : 'none';
  if (demo) {
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.55;
  }
  controls.update();

  scene.add(new THREE.HemisphereLight(0xfff6e6, 0x40604a, 1.8));
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.3);
  sun.position.set(-7, 16, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 11, bottom: -11, near: 1, far: 50 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  const material = (colour: THREE.ColorRepresentation, roughness = 0.5, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color: colour, roughness, metalness });
  const table = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), material(0x173a40, 0.95));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);
  const body = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, SURFACE - 0.02, D + 0.4), material(0xf3ead6, 0.6));
  body.position.y = (SURFACE - 0.02) / 2;
  body.castShadow = body.receiveShadow = true;
  scene.add(body);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.75 }));
  face.rotation.x = -Math.PI / 2;
  face.position.y = SURFACE;
  face.receiveShadow = true;
  scene.add(face);

  const onBoard = (object: THREE.Object3D, p: Point, rot = 0) => {
    object.position.set(p.x, SURFACE, p.z);
    object.rotation.y = rot;
    scene.add(object);
    return object;
  };

  // Hotels.
  const models: SiteModel[] = SITES.map((site, index) => {
    const parcel = PARCELS[site.id];
    const model = buildSite(site.id, parcel.w, parcel.d);
    onBoard(model.root, parcel, parcel.rot);
    model.root.traverse(o => { o.userData.site = index; });
    return model;
  });
  for (const kind of ['hangar', 'tower'] as const) onBoard(buildLandmark(kind, LANDMARKS[kind].w, LANDMARKS[kind].d), LANDMARKS[kind], LANDMARKS[kind].rot);

  // Scenery: a forest outside the bottom-left, palms on the shore, a few trees elsewhere.
  const trees: [Point, 'pine' | 'round' | 'palm', number][] = [
    [{ x: -8.6, z: 1.6 }, 'pine', 1.1], [{ x: -9.6, z: 2.8 }, 'pine', 0.9], [{ x: -8.2, z: 3.6 }, 'round', 1], [{ x: -9.5, z: 4.6 }, 'pine', 1.2],
    [{ x: -8.6, z: 5.6 }, 'round', 0.9], [{ x: -9.8, z: 6.6 }, 'pine', 1], [{ x: -7.6, z: 7.1 }, 'pine', 0.8], [{ x: -9.9, z: 0.6 }, 'round', 0.8],
    [{ x: -3.6, z: 8.0 }, 'palm', 1], [{ x: -1.9, z: 8.2 }, 'palm', 0.85], [{ x: 4.4, z: 8.1 }, 'palm', 0.95], [{ x: 5.6, z: 7.7 }, 'palm', 0.8],
    [{ x: 9.9, z: -6.6 }, 'pine', 1], [{ x: 8.4, z: -7.8 }, 'round', 1], [{ x: -6.4, z: -7.9 }, 'round', 0.9], [{ x: -8.6, z: -7.6 }, 'pine', 1.1],
    [{ x: -1.6, z: 0.4 }, 'round', 0.7], [{ x: 1.9, z: -0.8 }, 'round', 0.7], [{ x: -4.2, z: -1.7 }, 'pine', 0.8], [{ x: -4.9, z: 2.1 }, 'pine', 0.7],
  ];
  for (const [p, kind, scale] of trees) onBoard(buildTree(kind, scale), p, p.x * 3.1);

  // The bank: a little kiosk on the plaza, with piles of notes.
  const noteTexture = canvasTexture(128, 64, g => {
    g.fillStyle = '#8fd19e';
    g.fillRect(0, 0, 128, 64);
    g.strokeStyle = '#2e7d4f';
    g.lineWidth = 6;
    g.strokeRect(5, 5, 118, 54);
    g.fillStyle = '#2e7d4f';
    g.font = '900 34px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('£', 64, 34);
  });
  const noteMat = new THREE.MeshStandardMaterial({ map: noteTexture, roughness: 0.7 });
  const edgeMat = material(0x7cc48d, 0.7);
  const noteGeo = new THREE.BoxGeometry(0.46, 0.012, 0.24);
  const noteMats = [edgeMat, edgeMat, noteMat, edgeMat, edgeMat, edgeMat];
  const bank = new THREE.Group();
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.8), material(0xf6f0e3, 0.45));
  kiosk.position.y = 0.35;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.42, 4), material(0x1f9e95, 0.4));
  roof.position.y = 0.91;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, 0.75);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.24, 0.04), new THREE.MeshStandardMaterial({
    map: canvasTexture(256, 64, g => {
      g.fillStyle = '#e8a917';
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = '#1b1b1b';
      g.font = '900 38px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('BANK', 128, 34);
    }), roughness: 0.5 }));
  sign.position.set(0, 0.5, 0.42);
  bank.add(kiosk, roof, sign);
  for (let k = 0; k < 4; k++) {
    const pile = new THREE.Group();
    for (let n = 0; n < 6 + k * 2; n++) {
      const note = new THREE.Mesh(noteGeo, noteMats);
      note.position.set((n % 2) * 0.02, 0.01 + n * 0.014, 0);
      note.rotation.y = (n % 3 - 1) * 0.08;
      note.castShadow = true;
      pile.add(note);
    }
    pile.position.set(-0.75 + k * 0.5, 0, 0.75);
    bank.add(pile);
  }
  bank.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  onBoard(bank, BANK);

  // Owner flags on each parcel (hidden while the bank owns the land), and a price sign while it is for sale.
  const flagMats = PLAYER_COLOURS.map(c => material(c.hex, 0.4));
  const flagGeo = new THREE.BoxGeometry(0.34, 0.22, 0.02);
  const poleGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.8, 8);
  const poleMat = material(0xdddddd, 0.3, 0.4);
  const flags = SITES.map((site, index) => {
    const parcel = PARCELS[site.id];
    const group = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 0.4;
    const flag = new THREE.Mesh(flagGeo, flagMats[0]);
    flag.position.set(0.18, 0.68, 0);
    flag.castShadow = true;
    group.add(pole, flag);
    const sale = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(256, 112, g => {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.roundRect(6, 6, 244, 100, 22);
      g.fill();
      g.strokeStyle = site.colour;
      g.lineWidth = 8;
      g.stroke();
      g.fillStyle = '#22262b';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 26px system-ui, sans-serif';
      g.fillText('FOR SALE', 128, 38);
      g.font = '900 36px system-ui, sans-serif';
      g.fillText(money(site.land), 128, 76);
    }), depthTest: true }));
    sale.scale.set(1.5, 0.66, 1);
    sale.position.y = 0.55;
    const corner = new THREE.Vector3(-parcel.w / 2 + 0.25, 0, -parcel.d / 2 + 0.25).applyAxisAngle(new THREE.Vector3(0, 1, 0), parcel.rot);
    group.position.set(parcel.x + corner.x, SURFACE, parcel.z + corner.z);
    sale.position.set(parcel.x, SURFACE + 0.5, parcel.z);
    group.traverse(o => { o.userData.site = index; });
    sale.userData.site = index;
    scene.add(group, sale);
    return { group, flag, sale };
  });

  // Glowing pads to show where something can go, and a ring round a chosen hotel.
  const padGeo = new THREE.PlaneGeometry(TILE * 0.86, ROAD.width * 0.8);
  const padMat = new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.55, depthWrite: false });
  const pads = Array.from({ length: LOOP + 1 }, (_, square) => {
    const f = squareFrame(square);
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.rotation.set(-Math.PI / 2, 0, f.angle);
    pad.position.set(f.x, SURFACE + 0.012, f.z);
    pad.visible = false;
    pad.userData.square = square;
    scene.add(pad);
    return pad;
  });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.04, 4, 1), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);

  // Cars and entrances.
  const cars = new Map<string, { group: THREE.Group; colour: number; pos: number; out: boolean }>();
  const doorModels = new Map<number, THREE.Group>();
  const dice = makeDice(scene);
  const notes: THREE.Mesh[] = [];
  const tweens: Tween[] = [];
  let view: BoardView = { sites: SITES.map(() => ({ owner: null, built: 0, facility: false, bought: 0 })), doors: Array(LOOP + 1).fill(-1), players: [] };
  let colourOf = (id: string | null) => id ? view.players.find(p => p.id === id)?.colour ?? 0 : 0;
  let reduced = false;
  let dirty = true;
  let busyUntil = 0;
  let pending: BoardView | null = null;
  let frame = 0;
  let lastAmbient = 0;
  controls.addEventListener('change', () => { dirty = true; });

  function carSpot(pos: number, index = 0, total = 1): { p: Point; angle: number } {
    const f = squareFrame(pos);
    if (pos !== 0 || total <= 1) return { p: f, angle: f.angle };
    // Several cars on Start park side by side across the apron.
    const n = sideNormal(f, 'out');
    const offset = (index - (total - 1) / 2) * 0.36;
    return { p: { x: f.x + n.x * offset, z: f.z + n.z * offset }, angle: f.angle };
  }
  function placeCars() {
    const onStart = view.players.filter(p => !p.out && p.pos === 0);
    for (const player of view.players) {
      let car = cars.get(player.id);
      if (!car) {
        const group = buildCar(PLAYER_COLOURS[player.colour].hex);
        group.traverse(o => { o.userData.player = player.id; });
        scene.add(group);
        car = { group, colour: player.colour, pos: -1, out: false };
        cars.set(player.id, car);
      }
      car.group.visible = !player.out;
      const spot = carSpot(player.pos, onStart.indexOf(player), onStart.length);
      car.group.position.set(spot.p.x, SURFACE, spot.p.z);
      car.group.rotation.y = spot.angle;
      car.pos = player.pos;
      car.out = player.out;
    }
    for (const [id, car] of cars) if (!view.players.some(p => p.id === id)) { scene.remove(car.group); cars.delete(id); }
  }
  function doorSpot(square: number, site: number) {
    const f = squareFrame(square);
    const n = sideNormal(f, SITES[site].side);
    return { x: f.x + n.x * (ROAD.width / 2 - 0.2), z: f.z + n.z * (ROAD.width / 2 - 0.2), rot: Math.atan2(n.x, n.z) };
  }
  function placeDoor(square: number, site: number, owner: string | null) {
    let door = doorModels.get(square);
    if (door && door.userData.key !== site + ':' + owner) { scene.remove(door); door = undefined; doorModels.delete(square); }
    if (site < 0) return;
    if (!door) {
      door = buildDoor(PLAYER_COLOURS[colourOf(owner)].hex);
      door.userData.key = site + ':' + owner;
      const spot = doorSpot(square, site);
      // The door's opening (local −z) faces the road; its back is to the hotel.
      door.position.set(spot.x, SURFACE, spot.z);
      door.rotation.y = spot.rot;
      door.traverse(o => { o.userData.square = square; });
      scene.add(door);
      doorModels.set(square, door);
    }
  }
  function placeSite(index: number, state: SiteState) {
    const model = models[index];
    model.stages.forEach((stage, k) => { stage.visible = k < state.built; stage.scale.setScalar(1); stage.position.y = stage.userData.baseY ?? stage.position.y; });
    model.facility.visible = state.facility;
    const flag = flags[index];
    flag.group.visible = Boolean(state.owner);
    flag.sale.visible = !state.owner && !demo;
    if (state.owner) flag.flag.material = flagMats[colourOf(state.owner)];
  }
  function apply(next: BoardView) {
    view = next;
    next.sites.forEach((state, index) => placeSite(index, state));
    for (let square = 0; square <= LOOP; square++) {
      const site = next.doors[square];
      placeDoor(square, site, site >= 0 ? next.sites[site].owner : null);
    }
    placeCars();
    dirty = true;
  }
  models.forEach(model => model.stages.forEach(stage => { stage.userData.baseY = stage.position.y; }));

  // Animation helpers. Everything is scheduled against performance.now().
  const tween = (start: number, dur: number, step: (t: number) => void, done?: () => void) => {
    tweens.push({ start, dur: reduced ? 1 : dur, step, done });
  };
  const ease = (t: number) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  const posOf = (who: string | null, fallbackPoint: Point = BANK): Point => {
    if (!who) return BANK;
    const car = cars.get(who);
    return car && car.group.visible ? { x: car.group.position.x, z: car.group.position.z } : fallbackPoint;
  };
  function flyMoney(start: number, from: Point, to: Point, amount: number) {
    const count = Math.max(1, Math.min(6, Math.ceil(amount / 1000)));
    for (let k = 0; k < count; k++) {
      const note = notes.find(n => !n.visible) ?? (() => {
        const mesh = new THREE.Mesh(noteGeo, noteMats);
        mesh.castShadow = true;
        mesh.scale.setScalar(1.25);
        scene.add(mesh);
        notes.push(mesh);
        return mesh;
      })();
      const spin = (Math.random() - 0.5) * 3;
      tween(start + k * 90, 750, t => {
        note.visible = t < 1;
        const e = ease(t);
        note.position.set(from.x + (to.x - from.x) * e, SURFACE + 0.4 + Math.sin(Math.PI * t) * 1.6, from.z + (to.z - from.z) * e);
        note.rotation.set(Math.sin(t * 6) * 0.4, spin * t, Math.cos(t * 5) * 0.3);
      }, () => { note.visible = false; });
    }
  }
  function popStage(object: THREE.Object3D, start: number) {
    const baseY = object.userData.baseY ?? 0;
    object.visible = false;
    tween(start, 650, t => {
      object.visible = true;
      // Drop in from above, then a little squash as it lands.
      const fall = Math.min(1, t / 0.6);
      const squash = t < 0.6 ? 1 : 1 - Math.sin((t - 0.6) / 0.4 * Math.PI) * 0.12;
      object.scale.set(1, squash, 1);
      object.position.y = baseY + (1 - fall * fall) * 1.6;
    }, () => { object.scale.setScalar(1); object.position.y = baseY; });
  }
  function hopCar(id: string, path: number[], start: number) {
    const car = cars.get(id);
    if (!car) return start;
    let at = start;
    let from = { x: car.group.position.x, z: car.group.position.z, angle: car.group.rotation.y };
    for (const square of path) {
      const f = squareFrame(square);
      const a = { ...from };
      const step = reduced ? 1 : 230;
      tween(at, step, t => {
        const e = ease(t);
        car.group.position.set(a.x + (f.x - a.x) * e, SURFACE + Math.sin(Math.PI * t) * 0.32, a.z + (f.z - a.z) * e);
        let turn = f.angle - a.angle;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        car.group.rotation.y = a.angle + turn * Math.min(1, t * 1.6);
      });
      from = { x: f.x, z: f.z, angle: f.angle };
      at += step;
    }
    car.pos = path.at(-1) ?? car.pos;
    return at;
  }

  function draw() {
    frame = requestAnimationFrame(draw);
    if (!host.isConnected || !host.clientWidth) return;
    const now = performance.now();
    let moving = controls.update() && !demo;
    if (demo && now - lastAmbient < 33) return;
    for (let k = tweens.length - 1; k >= 0; k--) {
      const item = tweens[k];
      if (now < item.start) { moving = true; continue; }
      const t = Math.min(1, (now - item.start) / item.dur);
      item.step(t);
      if (t >= 1) { tweens.splice(k, 1); item.done?.(); }
      moving = true;
    }
    moving = dice.frame(now) || moving;
    if (pending && now >= busyUntil) {
      const next = pending;
      pending = null;
      apply(next);
    }
    if (ring.visible) { ringMat.opacity = 0.55 + Math.sin(now / 220) * 0.35; moving = true; }
    if (padMat.opacity && pads.some(p => p.visible)) { padMat.opacity = 0.4 + Math.sin(now / 260) * 0.2; moving = true; }
    // Windmill sails and neon signs move gently. When nothing else is moving they redraw at about 15 frames a second
    // (30 on the landing page's turning board), which saves phone batteries.
    let ambient = false;
    if (!reduced && now - lastAmbient > (moving ? 0 : demo ? 33 : 66)) {
      lastAmbient = now;
      for (const model of models) model.animate(now);
      ambient = true;
    }
    if (!dirty && !moving && !ambient) return;
    renderer.render(scene, camera);
    dirty = false;
  }

  let top = 0.96;
  let bottom = -0.96;
  let left = -0.97;
  let right = 0.97;
  function fit() {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setPixelRatio(ratio());
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    const corners = [[-BOARD.x, 0.3, -BOARD.z], [BOARD.x, 0.3, -BOARD.z], [-BOARD.x, 0.3, BOARD.z], [BOARD.x, 0.3, BOARD.z]]
      .map(([x, y, z]) => new THREE.Vector3(x, y, z));
    let low = 6;
    let high = 120;
    for (let k = 0; k < 26; k++) {
      distance = (low + high) / 2;
      place();
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const fits = corners.every(c => {
        const p = c.clone().project(camera);
        return p.x >= left && p.x <= right && p.y <= top && p.y >= bottom;
      });
      if (fits) high = distance; else low = distance;
    }
    distance = high * (demo ? 0.92 : 1);
    place();
    controls.target.copy(target);
    controls.minDistance = distance * 0.3;
    controls.maxDistance = distance * 1.6;
    controls.update();
    dirty = true;
  }
  const resize = new ResizeObserver(fit);
  resize.observe(host);

  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  let down: { x: number; y: number } | undefined;
  renderer.domElement.addEventListener('pointerdown', event => { down = { x: event.clientX, y: event.clientY }; });
  renderer.domElement.addEventListener('pointerup', event => {
    if (demo || !down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8) return;
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const visiblePads = pads.filter(p => p.visible);
    const targets: THREE.Object3D[] = [...visiblePads, ...[...cars.values()].map(c => c.group), ...doorModels.values(),
      ...models.map(m => m.root), ...flags.map(f => f.group), ...flags.map(f => f.sale), face];
    const hits = ray.intersectObjects(targets, true).filter(hit => hit.object.visible);
    const hit = hits[0];
    if (!hit) return;
    const data = hit.object.userData;
    if (typeof data.square === 'number') return onPick({ kind: 'square', square: data.square });
    if (typeof data.player === 'string') return onPick({ kind: 'player', id: data.player });
    if (typeof data.site === 'number') return onPick({ kind: 'site', site: data.site });
    // A tap on the road picks the nearest square; a tap on a parcel picks its hotel.
    let best = -1;
    let bestDistance = Infinity;
    for (let square = 0; square <= LOOP; square++) {
      const f = squareFrame(square);
      const d = Math.hypot(f.x - hit.point.x, f.z - hit.point.z);
      if (d < bestDistance) { bestDistance = d; best = square; }
    }
    if (bestDistance < ROAD.width * 0.75) return onPick({ kind: 'square', square: best });
    for (const [index, site] of SITES.entries()) {
      const p = PARCELS[site.id];
      const dx = hit.point.x - p.x;
      const dz = hit.point.z - p.z;
      const c = Math.cos(p.rot);
      const s = Math.sin(p.rot);
      if (Math.abs(dx * c - dz * s) <= p.w / 2 && Math.abs(dx * s + dz * c) <= p.d / 2) return onPick({ kind: 'site', site: index });
    }
  });
  frame = requestAnimationFrame(draw);
  apply(view);

  if (demo) {
    // The landing page shows every hotel finished, owned by all four colours, with entrances and cars.
    const players = PLAYER_COLOURS.map((_, colour) => ({ id: 'demo' + colour, colour, pos: [3, 11, 18, 25][colour], out: false }));
    const sites = SITES.map((site, index) => ({ owner: 'demo' + (index % 4), built: site.stages.length, facility: true, bought: 0 }));
    const doors = Array(LOOP + 1).fill(-1);
    SITES.forEach((site, index) => site.squares.filter(s => !site.striped.includes(s)).slice(0, 2).forEach(s => { if (doors[s] === -1) doors[s] = index; }));
    colourOf = id => Number(String(id).replace('demo', '')) || 0;
    apply({ sites, doors, players });
  }

  return {
    /** New confirmed state. Waits for any animation in progress to finish first. */
    update(next: BoardView, lessMotion: boolean) {
      reduced = lessMotion;
      colourOf = id => id ? next.players.find(p => p.id === id)?.colour ?? 0 : 0;
      if (performance.now() < busyUntil) { pending = next; return; }
      apply(next);
    },
    /**
     * Plays what happened since the last state: dice, cars, money and buildings. Returns how long it takes and when
     * each activity item lands (ms from now), so the page can show its card or banner at the same moment.
     */
    play(items: Activity[], before: BoardView, after: BoardView, lessMotion: boolean) {
      reduced = lessMotion;
      const now = performance.now();
      colourOf = id => id ? after.players.find(p => p.id === id)?.colour ?? before.players.find(p => p.id === id)?.colour ?? 0 : 0;
      tweens.length = 0;
      dice.clear();
      for (const note of notes) note.visible = false;
      apply(before);
      if (reduced) {
        apply(after);
        return { duration: 0, times: items.map(() => 0) };
      }
      let at = now + 50;
      const times: number[] = [];
      for (const item of items) {
        const actor = item.player ?? null;
        switch (item.type) {
          case 'roll': {
            const roll = item.roll!;
            dice.throw('move', roll.die, at, posOf(actor, BANK));
            at += DICE_MS - 200;
            at = hopCar(actor!, roll.path, at) + 150;
            times.push(at - now);
            break;
          }
          case 'income':
            flyMoney(at - 200, BANK, posOf(actor), item.amount ?? 0);
            times.push(at - now);
            at += 500;
            break;
          case 'stay': {
            const stay = item.stay!;
            dice.throw('nights', stay.nights, at, posOf(actor));
            at += DICE_MS;
            flyMoney(at, posOf(actor), posOf(stay.owner), stay.amount);
            times.push(at - now);
            at += 900;
            break;
          }
          case 'buy': {
            flyMoney(at, posOf(actor), item.from ? posOf(item.from) : BANK, item.amount ?? 0);
            const index = item.site!;
            tween(at + 500, 1, () => placeSite(index, { owner: actor, built: 0, facility: false, bought: 0 }));
            times.push(at - now);
            at += 900;
            break;
          }
          case 'permit': {
            const permit = item.permit!;
            dice.throw('permit', permit.face, at, posOf(actor));
            at += DICE_MS;
            times.push(at - now);
            if (permit.cost) flyMoney(at, posOf(actor), BANK, permit.cost);
            const model = models[permit.site];
            const from = before.sites[permit.site].built;
            for (let k = 0; k < permit.built; k++) popStage(model.stages[from + k], at + 300 + k * 450);
            before = { ...before, sites: before.sites.map((s, i) => i === permit.site ? { ...s, built: from + permit.built } : s) };
            at += permit.built ? 500 + permit.built * 450 : 600;
            break;
          }
          case 'build': case 'facility': {
            const index = item.site!;
            const state = before.sites[index];
            const model = models[index];
            const facility = state.built >= SITES[index].stages.length;
            if (item.type === 'facility' && item.amount) flyMoney(at, posOf(actor), BANK, item.amount);
            popStage(facility ? model.facility : model.stages[state.built], at + 250);
            before = { ...before, sites: before.sites.map((s, i) => i === index ? (facility ? { ...s, facility: true } : { ...s, built: s.built + 1 }) : s) };
            times.push(at - now);
            at += 1000;
            break;
          }
          case 'door': {
            const square = item.square!;
            const site = item.site!;
            if (item.amount) flyMoney(at, posOf(actor), BANK, item.amount);
            const placeAt = at + 300;
            tween(placeAt, 1, () => placeDoor(square, site, actor));
            tween(placeAt, 450, t => {
              const door = doorModels.get(square);
              if (door) door.position.y = SURFACE + (1 - t) * 1.2;
            });
            times.push(at - now);
            at += 800;
            break;
          }
          case 'sold': {
            if (item.amount && item.to) flyMoney(at, posOf(item.to), posOf(item.from ?? null), item.amount);
            times.push(at - now);
            at += 900;
            break;
          }
          default:
            times.push(at - now);
        }
      }
      busyUntil = at + 100;
      pending = after;
      dirty = true;
      return { duration: busyUntil - now, times };
    },
    /** Light up squares (for placing an entrance), or none. */
    highlight(squares: number[]) {
      pads.forEach((pad, square) => { pad.visible = squares.includes(square); });
      dirty = true;
    },
    /** Ring a hotel's parcel, or −1 for none. */
    select(site: number) {
      if (site < 0) { ring.visible = false; dirty = true; return; }
      const parcel = PARCELS[SITES[site].id];
      ring.visible = true;
      ring.position.set(parcel.x, SURFACE + 0.03, parcel.z);
      ring.rotation.z = parcel.rot + Math.PI / 4;
      const r = Math.hypot(parcel.w, parcel.d) / 2 / 1.01;
      ring.scale.set(r, r, 1);
      dirty = true;
    },
    /** Where on screen a square, hotel or car is, for pinning a label or card to it. */
    screenOf(pick: Pick) {
      let p: THREE.Vector3;
      if (pick.kind === 'square') { const f = squareFrame(pick.square); p = new THREE.Vector3(f.x, SURFACE, f.z); }
      else if (pick.kind === 'site') { const parcel = PARCELS[SITES[pick.site].id]; p = new THREE.Vector3(parcel.x, SURFACE + 1, parcel.z); }
      else { const car = cars.get(pick.id); p = car ? car.group.position.clone() : new THREE.Vector3(); }
      const v = p.project(camera);
      const bounds = renderer.domElement.getBoundingClientRect();
      return { x: bounds.left + (v.x + 1) / 2 * bounds.width, y: bounds.top + (1 - v.y) / 2 * bounds.height };
    },
    /** Keep the board clear of the HUD: pixels covered on each edge of the canvas. */
    insets(topPx: number, bottomPx: number, leftPx = 0, rightPx = 0) {
      const h = host.clientHeight || 1;
      const w = host.clientWidth || 1;
      top = 0.96 - 2 * topPx / h;
      bottom = -0.96 + 2 * bottomPx / h;
      left = -0.97 + 2 * leftPx / w;
      right = 0.97 - 2 * rightPx / w;
      fit();
    },
    reset() {
      fit();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      scene.traverse(object => {
        if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Sprite)) return;
        object.geometry.dispose();
        for (const m of Array.isArray(object.material) ? object.material : [object.material]) {
          (m as THREE.MeshStandardMaterial).map?.dispose();
          m.dispose();
        }
      });
      renderer.dispose();
      // Hand the GPU memory back now instead of whenever the browser collects the old canvas.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
