import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { COMPANIES, initialStocks } from './shared.ts';
import type { Roll, Stock } from './shared.ts';
import { LAST_ROW, NEWS_ROW, NEWS_STOPS, SLUMP_DROP, TOP, TRACK, isSlump, stopOf } from './track.ts';

// Board geometry in world units. Lanes run along z; the top of the track is furthest from the camera.
const LANE = 1;
const SIDE = 1.5;
const ROW = 0.47;
const HEAD = 1.42;
const FOOT = 0.6;
const WIDTH = SIDE * 2 + LANE * COMPANIES.length;
const LENGTH = HEAD + ROW * (LAST_ROW + 1) + FOOT;
const Z0 = -LENGTH / 2;
const SURFACE = 0.32;
const PX = 168;
export const laneX = (i: number) => (i - (COMPANIES.length - 1) / 2) * LANE;
// Beyond 20% the traveller stands on the lane's end sign (the header tile).
const stopZ = (stop: number) => stop > LAST_ROW ? Z0 + (HEAD - .24) - (stop - TOP) * HEAD * 0.55 : Z0 + HEAD + (LAST_ROW - stop + 0.5) * ROW;
const PEG_TOP = 0.37;

// Print the grid as one texture so holes, rules and both price scales share exactly the same stops.
function boardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * PX;
  canvas.height = LENGTH * PX;
  const g = canvas.getContext('2d')!;
  const ink = '#222523';
  const paper = '#f8eed2';
  const height = LENGTH - FOOT;
  g.scale(PX, PX);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  function type(text: string, x: number, y: number, size: number, width: number, colour = ink) {
    g.fillStyle = colour;
    g.font = 'bold ' + size * 100 + 'px Arial, sans-serif';
    g.save();
    g.translate(x, y);
    g.scale(.01, .01);
    g.fillText(text, 0, 1, width * 100);
    g.restore();
  }
  g.fillStyle = '#add193';
  g.fillRect(0, 0, WIDTH, LENGTH);
  g.fillStyle = ink;
  g.fillRect(0, 0, WIDTH, HEAD - .5);
  type('F L U T T E R', WIDTH / 2, (HEAD - .5) / 2, .81, 5.7, paper);
  for (const x of [.85, WIDTH - .85]) {
    type('✦', x, .45, .35, 1, paper);
    for (const y of [.21, .7]) g.fillRect(x - .49, y, .98, .018);
  }
  COMPANIES.forEach((firm, i) => {
    const x = WIDTH / 2 + laneX(i);
    const mark = i === 1 ? paper : ink;
    g.fillStyle = firm.colour;
    g.fillRect(x - .35, HEAD, .7, height - HEAD);
    g.strokeStyle = ink;
    g.lineWidth = .018;
    g.strokeRect(x - .35, HEAD, .7, height - HEAD);
    type(firm.letter, x, HEAD - .24, .39, .6);
    type(firm.letter, x, height + FOOT / 2, .4, .6);
    for (let stop = 0; stop <= LAST_ROW; stop++) {
      const y = stopZ(stop) - Z0;
      if (isSlump(stop)) {
        for (const dx of [-.19, .19]) type('↓', x + dx, y - .019, .47, .23, mark);
      } else if (NEWS_STOPS.includes(stop)) {
        g.strokeStyle = mark;
        g.lineWidth = .069;
        g.beginPath();
        g.arc(x, y, .161, .64, Math.PI * 2 - .64);
        g.stroke();
      }
      g.beginPath();
      g.arc(x, y, .06, 0, Math.PI * 2);
      g.lineWidth = .015;
      g.strokeStyle = '#f9eacfbb';
      g.stroke();
      g.fillStyle = '#14151a';
      g.fill();
    }
  });
  for (let stop = 0; stop <= LAST_ROW; stop++) {
    const y = stopZ(stop) - Z0;
    g.fillStyle = ink;
    g.fillRect(0, y - ROW / 2, WIDTH, [0, 10, 11, NEWS_ROW, NEWS_ROW + 1].includes(stop) ? .036 : .019);
    for (const left of [true, false]) {
      const label = stop === NEWS_ROW ? 'CONTINGENCIES' : stop === 10 ? (left ? 'PAR 100' : '100 PAR') : TRACK[stop].toUpperCase();
      type(label, left ? SIDE / 2 : WIDTH - SIDE / 2, y + .008, label.length > 7 ? .24 : .35, 1.32);
    }
  }
  g.fillRect(0, height, WIDTH, .026);
  g.strokeStyle = ink;
  g.lineWidth = .055;
  g.strokeRect(0, 0, WIDTH, LENGTH);
  // Fine paper tooth and the board's folding seam.
  g.fillStyle = '#31261530';
  g.fillRect(0, LENGTH / 2, WIDTH, .035);
  g.fillStyle = '#fff9e56b';
  g.fillRect(0, LENGTH / 2 + .035, WIDTH, .018);
  const pixels = g.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = Math.random() * 14 - 7;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += grain;
  }
  g.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function faceTexture(draw: (g: CanvasRenderingContext2D) => void, background: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.fillStyle = background;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#00000030';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 122, 122);
  draw(g);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// three.js box faces: +x, -x, +y, -y, +z, -z. Opposite faces of the number die add up to 7.
const FACE_NORMALS = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];
const PIP_FACES = [1, 6, 2, 5, 3, 4];
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/** When each die hits the board during a throw, as a fraction of the throw, so the client can play a clack. */
export const DICE_MS = 2400;
export const DICE_HITS = [0.3, 0.52, 0.68, 0.8];

function makeDice(scene: THREE.Scene) {
  const size = 0.86;
  const geometry = new THREE.BoxGeometry(size, size, size, 2, 2, 2);
  const numberMats = PIP_FACES.map(value => new THREE.MeshStandardMaterial({ roughness: 0.3, map: faceTexture(g => {
    g.fillStyle = '#231d21';
    for (const [x, y] of PIPS[value]) {
      g.beginPath();
      g.arc(64 + x * 32, 64 + y * 32, value === 1 ? 17 : 12, 0, Math.PI * 2);
      g.fill();
    }
  }, '#d93838') }));
  const letterMats = COMPANIES.map(firm => new THREE.MeshStandardMaterial({ roughness: 0.3, map: faceTexture(g => {
    g.fillStyle = '#fff8de';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 86px sans-serif';
    g.fillText(firm.letter, 64, 69);
  }, '#19191e') }));
  const numberDie = new THREE.Mesh(geometry, numberMats);
  const letterDie = new THREE.Mesh(geometry, letterMats);
  for (const die of [numberDie, letterDie]) {
    die.castShadow = true;
    die.visible = false;
    scene.add(die);
  }
  const yaw = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const finalFor = (face: number) => {
    const q = new THREE.Quaternion().setFromUnitVectors(FACE_NORMALS[face], up);
    yaw.setFromAxisAngle(up, (Math.random() - 0.5) * 1.2);
    return yaw.clone().multiply(q);
  };
  type Throw = { mesh: THREE.Mesh; start: THREE.Vector3; bend: THREE.Vector3; end: THREE.Vector3; final: THREE.Quaternion; axis: THREE.Vector3; spin: number; lag: number };
  let throws: Throw[] = [];
  let t0 = 0;
  const HOLD = 6000;
  const temp = new THREE.Quaternion();
  const point = new THREE.Vector3();
  // Height over the throw: a long drop, three shrinking bounces, then a roll along the felt.
  const height = (u: number) => u < DICE_HITS[0] ? 1 - (u / DICE_HITS[0]) ** 2
    : u < DICE_HITS[1] ? 0.3 * (1 - ((u - 0.41) / 0.11) ** 2)
    : u < DICE_HITS[2] ? 0.12 * (1 - ((u - 0.6) / 0.08) ** 2)
    : u < DICE_HITS[3] ? 0.04 * (1 - ((u - 0.74) / 0.06) ** 2) : 0;
  return {
    duration: DICE_MS,
    throw(company: number, die: number, now: number) {
      t0 = now;
      const near = -Z0;
      const side = Math.random() < 0.5 ? -1 : 1;
      throws = [
        { mesh: letterDie, start: new THREE.Vector3(-3.4 * side, 6.5, near + 4), bend: new THREE.Vector3(-2.6 * side, 0, stopZ(9)),
          end: new THREE.Vector3(-0.9 * side, 0, stopZ(4)), final: finalFor(company), axis: new THREE.Vector3(1, 0.4, -0.5).normalize(),
          spin: Math.PI * (9 + Math.random() * 3), lag: 0 },
        { mesh: numberDie, start: new THREE.Vector3(3.2 * side, 7, near + 4.4), bend: new THREE.Vector3(2.2 * side, 0, stopZ(8)),
          end: new THREE.Vector3(0.9 * side, 0, stopZ(3)), final: finalFor(PIP_FACES.indexOf(die)), axis: new THREE.Vector3(0.7, -0.3, 0.7).normalize(),
          spin: Math.PI * (10 + Math.random() * 3), lag: 0.04 },
      ];
      for (const t of throws) { t.mesh.visible = true; t.mesh.scale.setScalar(1); }
    },
    frame(now: number) {
      if (!throws.length) return false;
      const elapsed = now - t0;
      for (const item of throws) {
        const { mesh, start, bend, end, final, axis, spin, lag } = item;
        const t = THREE.MathUtils.clamp((elapsed / DICE_MS - lag) / (1 - lag), 0, 1);
        // Curved path across the board (a quadratic curve through `bend`), easing out as the die slows.
        const s = 1 - (1 - t) ** 2.4;
        point.set(0, 0, 0)
          .addScaledVector(start, (1 - s) ** 2).addScaledVector(bend, 2 * (1 - s) * s).addScaledVector(end, s * s);
        const remaining = Math.max(0, 1 - t / 0.94);
        const angle = remaining ** 1.8;
        mesh.position.set(point.x, SURFACE + size / 2 + height(t) * start.y + 0.3 * Math.min(1, angle * 5), point.z);
        temp.setFromAxisAngle(axis, spin * angle);
        mesh.quaternion.copy(final).multiply(temp);
        if (elapsed > DICE_MS + HOLD) mesh.scale.setScalar(Math.max(0.001, 1 - (elapsed - DICE_MS - HOLD) / 300));
      }
      if (elapsed > DICE_MS + HOLD + 300) {
        for (const { mesh } of throws) mesh.visible = false;
        throws = [];
      }
      return true;
    },
    clear() {
      for (const { mesh } of throws) mesh.visible = false;
      throws = [];
    },
  };
}

type Segment = { from: number; to: number; start: number; dur: number; hop: boolean };
type Peg = { group: THREE.Group; x: number; base: number; segments: Segment[] };

/** `tv` fixes the camera for a screen nobody touches; it eases in towards the rolled company's lane and back. */
export function mountBoard(host: HTMLElement, select: (index: number) => void, fallback: () => void, tv = false) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); fallback(); });
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 200);
  const target = new THREE.Vector3(0, SURFACE, 0.84);
  const tilt = 1.24;
  let distance = 24;
  const place = () => camera.position.set(target.x, target.y + Math.sin(tilt) * distance, target.z + Math.cos(tilt) * distance);
  place();
  camera.lookAt(target);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enableRotate = true;
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.rotateSpeed = 0.7;
  renderer.domElement.style.touchAction = 'none';
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = 1.25;
  controls.minDistance = 8;
  controls.maxDistance = 60;
  controls.enableDamping = true;
  if (tv) controls.enabled = false;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xfff8ef, 0x455257, 1.65));
  const sun = new THREE.DirectionalLight(0xfff5e4, 1.78);
  sun.position.set(-6, 14, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0012;
  scene.add(sun);

  const material = (colour: THREE.ColorRepresentation, roughness = 0.55, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color: colour, roughness, metalness });
  // A single repeating weave keeps the felt tactile even when zoomed in.
  const cloth = document.createElement('canvas');
  cloth.width = cloth.height = 256;
  const fabric = cloth.getContext('2d')!;
  const swatch = fabric.createImageData(256,256);
  let seed = 457;
  for (let i=0; i<256*256; i++) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    const grain = (seed / 4294967296 - 0.5) * 29 + ((i + (i >> 8)) % 4 === 0 ? 6 : 0);
    swatch.data.set([24 + grain,70 + grain,69 + grain,255], i*4);
  }
  fabric.putImageData(swatch,0,0);
  const woven = new THREE.CanvasTexture(cloth);
  woven.colorSpace = THREE.SRGBColorSpace;
  woven.wrapS = woven.wrapT = THREE.RepeatWrapping;
  woven.repeat.set(14,14);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map:woven,roughness:0.98 }));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);
  const wood = material(0x6b3f22, 0.5);
  const body = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 0.5, SURFACE - 0.02, LENGTH + 0.5), wood);
  body.position.y = (SURFACE - 0.02) / 2;
  body.castShadow = body.receiveShadow = true;
  scene.add(body);
  for (const [w, d, x, z] of [[WIDTH + 0.7, 0.3, 0, Z0 - 0.2], [WIDTH + 0.7, 0.3, 0, -Z0 + 0.2],
    [0.3, LENGTH + 0.1, -WIDTH / 2 - 0.2, 0], [0.3, LENGTH + 0.1, WIDTH / 2 + 0.2, 0]]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), material(0x4a2a15, 0.42));
    rail.position.set(x, SURFACE + 0.04, z);
    rail.castShadow = rail.receiveShadow = true;
    scene.add(rail);
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w : 0.052,0.018,d > w ? d : 0.052),material(0xffcf65,0.36,0.28));
    inlay.position.set(x,SURFACE+0.125,z);
    scene.add(inlay);
  }
  const faceMap = boardTexture();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, LENGTH), new THREE.MeshStandardMaterial({ map: faceMap, roughness: 0.7 }));
  face.rotation.x = -Math.PI / 2;
  face.position.y = SURFACE;
  face.receiveShadow = true;
  scene.add(face);

  // Lane highlight
  const glow = new THREE.Mesh(new THREE.BoxGeometry(LANE * 0.98, 0.02, ROW * (LAST_ROW + 1) + HEAD),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }));
  glow.position.set(0, SURFACE + 0.012, Z0 + (ROW * (LAST_ROW + 1) + HEAD) / 2);
  glow.visible = false;
  scene.add(glow);

  // Pegs: a squat disc-topped price peg and a rounded traveller, different shapes so colour is not needed.
  const priceGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.3, 20);
  const priceCap = new THREE.CylinderGeometry(0.2, 0.2, 0.07, 24);
  const priceInset = new THREE.CylinderGeometry(.115, .115, .012, 24);
  const rimInk = material(0x202327);
  const ivory = material(0xfff2ca);
  const travelGeo = new THREE.CylinderGeometry(.19, .19, .29, 32);
  const travelHead = new THREE.SphereGeometry(.19, 32, 16, 0, 2 * Math.PI, 0, Math.PI / 2);
  const pegs: { price: Peg; traveller: Peg }[] = COMPANIES.map((firm, i) => {
    const mat = material(firm.colour, 0.35, 0.05);
    const trim = i === 2 ? rimInk : ivory;
    const price = new THREE.Group();
    const stem = new THREE.Mesh(priceGeo, mat);
    stem.position.y = 0.13;
    const cap = new THREE.Mesh(priceCap, rimInk);
    cap.position.y = 0.33;
    const inset = new THREE.Mesh(priceInset, ivory);
    inset.position.y = .365;
    price.add(stem, cap, inset);
    const traveller = new THREE.Group();
    const barrel = new THREE.Mesh(travelGeo, mat);
    barrel.position.y = .155;
    const head = new THREE.Mesh(travelHead, mat);
    head.position.y = .3;
    head.scale.y = .65;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(.205, .205, .052, 32), trim);
    rim.position.y = .035;
    traveller.add(barrel, head, rim);
    for (const group of [price, traveller]) {
      group.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = true; });
      scene.add(group);
    }
    return {
      price: { group: price, x: laneX(i), base: 10, segments: [] },
      traveller: { group: traveller, x: laneX(i), base: 10, segments: [] },
    };
  });

  // Deal each company's remaining certificates beside the board. The ribbon, letter and number
  // belong to the paper itself so they rotate with the table.
  const paper = material(0xf4ecd6, 0.8);
  const certGeo = new THREE.BoxGeometry(1.65, .035, 2.2);
  const piles = COMPANIES.map((firm, i) => {
    const group = new THREE.Group();
    group.position.set(i < 3 ? -5.9 : 5.9, 0, (i % 3 - 1) * 2.73);
    group.rotation.y = [.1, -.06, .08, -.09, .07, -.12][i];
    scene.add(group);
    const [first, ...rest] = firm.name.toUpperCase().split(' ');
    const map = faceTexture(g => {
      g.textAlign = 'center';
      g.fillStyle = firm.colour;
      g.strokeStyle = '#3d382e';
      g.lineWidth = 1;
      for (const [y, bend] of [[18, -13], [72, 17]]) {
        g.beginPath();
        g.moveTo(0, y);
        g.quadraticCurveTo(64, y + bend, 128, y);
        g.lineTo(128, y + 15);
        g.quadraticCurveTo(64, y + bend + 15, 0, y + 15);
        g.closePath();
        g.fill();
        g.stroke();
      }
      g.fillStyle = firm.ink;
      g.font = 'bold 11px sans-serif';
      g.fillText(first, 64, 23, 110);
      g.fillText(rest.join(' '), 64, 91, 110);
      g.fillStyle = '#292824';
      g.font = 'bold 33px serif';
      g.fillText(firm.letter, 64, 59);
      g.font = 'bold 9px sans-serif';
      g.fillText('CERTIFICATE', 64, 71);
      g.fillText('100 SHARES', 64, 112);
    }, '#fff8e7');
    const front = new THREE.MeshStandardMaterial({ map });
    return { group, front };
  });
  function stackPile(i: number, count: number) {
    const { group, front } = piles[i];
    if (group.children.length === count) return;
    group.clear();
    for (let k = 0; k < count; k++) {
      const card = new THREE.Mesh(certGeo, [paper, paper, front, paper, paper, paper]);
      card.position.set((k % 2) * .035, .02 + k * .04, (k % 3 - 1) * .04);
      card.rotation.y = (k % 3 - 1) * .045;
      card.castShadow = card.receiveShadow = true;
      card.userData.index = i;
      group.add(card);
    }
  }
  let jump: { i: number; start: number } | null = null;

  // The yellow dice cup is hollow, with a rolled lip.
  const cup = new THREE.Mesh(new THREE.LatheGeometry([
    [.01, 0], [.51, 0], [.68, 1.75], [.7, 1.79], [.68, 1.83], [.61, 1.81], [.45, .09], [.01, .09],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 48), material(0xffcf27, .35));
  cup.position.set(-5.82, 0, -5.8);
  cup.castShadow = cup.receiveShadow = true;
  scene.add(cup);

  // The market news deck: a stack of cards; the top one lifts off and flips when someone lands on a C.
  const newsFace = faceTexture(g => {
    g.fillStyle = '#1e4a37';
    g.fillRect(10, 10, 108, 108);
    g.fillStyle = '#f2c230';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 64px Georgia, serif';
    g.fillText('C', 64, 58);
    g.font = '700 15px Georgia, serif';
    g.fillText('MARKET NEWS', 64, 102);
  }, '#f2c230');
  const newsGeo = new THREE.BoxGeometry(1.68, 0.03, 2.25);
  const newsMats = [paper, paper, new THREE.MeshStandardMaterial({ map: newsFace, roughness: 0.6 }), paper, paper, paper];
  const deck = new THREE.Group();
  deck.position.set(5.88, 0, -5.55);
  scene.add(deck);
  for (let k = 0; k < 7; k++) {
    const card = new THREE.Mesh(newsGeo, newsMats);
    card.position.set(k % 2 ? 0.01 : -0.01, 0.02 + k * 0.032, 0);
    card.rotation.y = (k % 3 - 1) * 0.04;
    card.castShadow = true;
    deck.add(card);
  }
  const flyer = new THREE.Mesh(newsGeo, newsMats);
  flyer.visible = false;
  flyer.castShadow = true;
  scene.add(flyer);
  let flip: number | null = null;

  const dice = makeDice(scene);
  let stocks = initialStocks();
  let selected = -1;
  let reduced = false;
  let frame = 0;
  let dirty = true;
  let busyUntil = 0;
  let pending: Stock[] | null = null;
  let focus: { i: number; start: number; end: number } | null = null;
  controls.addEventListener('change', () => { dirty = true; });

  const ease = (t: number) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  function stopAt(peg: Peg, now: number) {
    let current = peg.base;
    let y = 0;
    let spin = 0;
    for (const s of peg.segments) {
      if (now < s.start) break;
      const t = Math.min(1, (now - s.start) / s.dur);
      current = THREE.MathUtils.lerp(s.from, s.to, ease(t));
      const far = Math.abs(s.to - s.from) > 1;
      y = s.hop ? Math.sin(Math.PI * t) * (far ? 1.3 : 0.5) : 0;
      spin = s.hop && s.from === s.to && t < 1 ? t * Math.PI * 2 : 0;
    }
    return { stop: current, y, spin };
  }
  function settled(peg: Peg) {
    return peg.segments.length ? peg.segments[peg.segments.length - 1].to : peg.base;
  }
  function slide(peg: Peg, to: number, start: number, dur = 420) {
    const from = settled(peg);
    if (from === to) return;
    peg.segments.push({ from, to, start, dur: reduced ? 1 : dur, hop: false });
  }
  function hops(peg: Peg, to: number, start: number) {
    let at = start;
    let from = settled(peg);
    const step = reduced ? 1 : 190;
    const dir = Math.sign(to - from);
    while (from !== to) {
      const next = from + dir;
      peg.segments.push({ from, to: next, start: at, dur: step, hop: true });
      from = next;
      at += step;
    }
    return at;
  }
  function apply(next: Stock[], start: number) {
    stocks = next;
    pegs.forEach((peg, i) => {
      slide(peg.price, stopOf(next[i].price), start, 600);
      slide(peg.traveller, next[i].traveller, start, 600);
      stackPile(i, next[i].supply);
    });
    dirty = true;
  }
  function placePeg(peg: Peg, now: number, under?: number) {
    const { stop, y, spin } = stopAt(peg, now);
    peg.group.rotation.y = spin;
    // The traveller sits on top of its price peg when they share a row.
    const lift = under === undefined ? 0 : PEG_TOP * THREE.MathUtils.clamp(1 - Math.abs(stop - under) * 1.6, 0, 1);
    peg.group.position.set(peg.x, SURFACE + Math.max(y, lift), stopZ(stop));
    const last = peg.segments.at(-1);
    if (last && now >= last.start + last.dur) {
      peg.base = last.to;
      peg.segments = [];
      return false;
    }
    return peg.segments.length > 0;
  }

  function draw() {
    frame = requestAnimationFrame(draw);
    if (!host.isConnected || !host.clientWidth) return;
    const now = performance.now();
    let moving = tv ? aim(now) : controls.update();
    for (const peg of pegs) {
      const under = stopAt(peg.price, now).stop;
      moving = placePeg(peg.price, now) || moving;
      moving = placePeg(peg.traveller, now, under) || moving;
    }
    moving = dice.frame(now) || moving;
    if (jump) {
      const t = (now - jump.start) / 700;
      const stack = piles[jump.i].group;
      if (t >= 1) { stack.position.y = 0; jump = null; }
      else if (t >= 0) { stack.position.y = Math.sin(Math.PI * t) * 0.7; }
      moving = true;
    }
    if (flip !== null) {
      const t = (now - flip) / 750;
      if (t >= 1) { flyer.visible = false; flip = null; }
      else if (t >= 0) {
        flyer.visible = true;
        const e = 1 - (1 - t) ** 2;
        flyer.position.set(deck.position.x - e * 2.2, SURFACE + 0.3 + Math.sin(Math.PI * Math.min(1, t * 1.3)) * 2.4 + e * 1.2, deck.position.z + e * 4);
        flyer.rotation.set(-e * Math.PI * 1.35, e * 0.6, e * 0.3);
        flyer.scale.setScalar(1 + e * 1.4);
      }
      moving = true;
    }
    if (pending && now >= busyUntil) {
      const next = pending;
      pending = null;
      apply(next, now);
    }
    glow.visible = selected >= 0;
    if (selected >= 0) glow.position.x = laneX(selected);
    if (!dirty && !moving && !controls.autoRotate) return;
    renderer.render(scene, camera);
    dirty = false;
  }

  /** TV camera: a fixed view that pushes in on the rolled lane while the dice and pegs play out. */
  function aim(now: number) {
    let k = 0;
    if (focus) {
      if (now >= focus.end + 800) focus = null;
      else k = ease(Math.max(0, Math.min(1, (now - focus.start) / 800, (focus.end + 800 - now) / 800)));
    }
    const d = distance * (1 - 0.18 * k);
    const x = target.x + laneX(focus?.i ?? 0) * 0.5 * k;
    camera.position.set(x, target.y + Math.sin(tilt) * d, target.z + Math.cos(tilt) * d);
    camera.lookAt(x, target.y, target.z);
    return focus !== null;
  }

  let top = 0.97;
  let bottom = -0.97;
  let sideInset = 0;
  function fit() {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    camera.aspect = host.clientWidth / host.clientHeight;
    // Centre the board in the usable area even when the controls above and below differ in height.
    const h = host.clientHeight;
    camera.setViewOffset(host.clientWidth, h, 0, (top + bottom) * h / 4, host.clientWidth, h);
    const corners = [-1, 1].flatMap(side => [-1, 1].map(end =>
      new THREE.Vector3(side * (WIDTH / 2 + .38), SURFACE, end * (LENGTH / 2 + .4))));
    const limit = .97 - 2 * sideInset / host.clientWidth;
    let low = 6;
    let high = 90;
    for (let k = 0; k < 24; k++) {
      distance = (low + high) / 2;
      place();
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const fits = corners.every(c => {
        const p = c.clone().project(camera);
        return Math.abs(p.x) <= limit && p.y <= top && p.y >= bottom;
      });
      if (fits) high = distance; else low = distance;
    }
    distance = high;
    place();
    // Use any space left beside the board for the accessories.
    camera.updateMatrixWorld();
    const available = limit / new THREE.Vector3(1, .35, 4).project(camera).x;
    const scale = THREE.MathUtils.clamp((available - 4.98) / 2.02, 0, 1);
    for (const item of [cup, deck, ...piles.map(p => p.group)]) {
      item.visible = scale > .42;
      item.scale.setScalar(scale);
      item.position.x = Math.sign(item.position.x) * (4.95 + .95 * scale);
    }
    controls.target.copy(target);
    controls.minDistance = distance * 0.35;
    controls.maxDistance = distance * 1.5;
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
    if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8) return;
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects([...piles.map(p => p.group).filter(group => group.visible), face], true)[0];
    if (!hit) return;
    const pile = hit.object.userData.index;
    if (typeof pile === 'number') return select(pile);
    const lane = Math.round(hit.point.x / LANE + (COMPANIES.length - 1) / 2);
    if (lane >= 0 && lane < COMPANIES.length && Math.abs(hit.point.x - laneX(lane)) <= LANE / 2) select(lane);
  });
  frame = requestAnimationFrame(draw);
  apply(stocks, 0);

  return {
    /** New confirmed state. Waits for any dice animation to finish first. */
    update(next: Stock[], index: number, lessMotion: boolean) {
      selected = index;
      reduced = lessMotion;
      dirty = true;
      if (performance.now() < busyUntil) { pending = next; return; }
      if (next !== stocks) apply(next, performance.now());
    },
    /** Throw the dice and walk the pegs through a roll. Returns how long it takes in ms. */
    play(roll: Roll, before: Stock[], after: Stock[], lessMotion: boolean) {
      reduced = lessMotion;
      const now = performance.now();
      if (reduced) {
        apply(after, now);
        return { duration: 0, newsAt: 0 };
      }
      dice.clear();
      pegs.forEach((peg, i) => {
        for (const p of [peg.price, peg.traveller]) { p.base = settled(p); p.segments = []; }
        slide(peg.price, stopOf(before[i].price), now, 1);
        slide(peg.traveller, before[i].traveller, now, 1);
      });
      dice.throw(roll.company, roll.die, now);
      let at = now + dice.duration;
      jump = { i: roll.company, start: at - 350 };
      const t = pegs[roll.company].traveller;
      at = hops(t, roll.slump ? roll.to + SLUMP_DROP : roll.landed ?? roll.to, at);
      if (roll.slump) { slide(t, roll.to, at + 150, 650); at += 800; }
      if (roll.landed !== undefined) {
        // Landed on a C: shoot up to the market news row.
        t.segments.push({ from: roll.landed, to: NEWS_ROW, start: at + 200, dur: 650, hop: true });
        at += 900;
      }
      if (roll.to === TOP) {
        // Beyond 20%: a little dance on the company sign before the market closes.
        for (let k = 0; k < 3; k++) t.segments.push({ from: TOP, to: TOP, start: at + 120 + k * 380, dur: 360, hop: true });
        jump = { i: roll.company, start: at + 200 };
        at += 1350;
      }
      let newsAt = 0;
      if (roll.news) {
        flip = at + 250;
        newsAt = at + 900 - now;
        at += 1100;
        for (const move of roll.news.moves) slide(pegs[move.company].traveller, move.to, at, 700);
        for (const price of roll.news.prices ?? []) {
          slide(pegs[price.company].price, price.to, at, 700);
          if (price.carried !== undefined) slide(pegs[price.company].traveller, price.carried, at, 700);
        }
        if (roll.news.moves.length || roll.news.prices?.length) at += 750;
      }
      busyUntil = at + 250;
      if (tv) focus = { i: roll.company, start: now + 600, end: busyUntil };
      pending = after;
      dirty = true;
      return { duration: busyUntil - now, newsAt };
    },
    /** Keep the board clear of the HUD: pixels covered at the top and bottom of the canvas. */
    insets(topPx: number, bottomPx: number, sidePx: number) {
      sideInset = sidePx;
      const h = host.clientHeight || 1;
      top = 0.97 - 2 * topPx / h;
      bottom = -0.97 + 2 * bottomPx / h;
      fit();
    },
    reset() {
      fit();
    },
    destroy() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      // Sold-out piles no longer have a mesh in the scene.
      certGeo.dispose();
      for (const { front } of piles) { front.map?.dispose(); front.dispose(); }
      scene.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        for (const m of Array.isArray(object.material) ? object.material : [object.material]) {
          (m as THREE.MeshStandardMaterial).map?.dispose();
          m.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
