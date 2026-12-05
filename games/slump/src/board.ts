import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { COMPANIES, initialStocks } from './shared.ts';
import type { Stock } from './shared.ts';

const cameraPosition = new THREE.Vector3(9, 14, 18);
const target = new THREE.Vector3(0, 0, 0.1);
const laneX = (index: number) => (index - 2) * 2.12;
const priceZ = (price: number) => 2.17 - (price - 20) / 280 * 4.65;
const momentumZ = (momentum: number) => 2.17 - (momentum + 4) / 8 * 4.65;

function faceTexture(index: number) {
  const company = COMPANIES[index];
  const canvas = document.createElement('canvas');
  canvas.width = 300;
  canvas.height = 1040;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#1a2421';
  g.fillRect(0, 0, 300, 1040);
  g.strokeStyle = company.colour;
  g.lineWidth = 4;
  g.strokeRect(7, 7, 286, 1026);
  g.globalAlpha = 0.17;
  g.fillStyle = company.colour;
  g.fillRect(7, 7, 286, 136);
  g.globalAlpha = 1;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.fillStyle = company.colour;
  g.font = 'bold 49px system-ui';
  g.fillText(company.symbol, 58, 69);
  g.font = 'bold 42px system-ui';
  g.fillText(company.ticker, 182, 55);
  g.font = 'bold 20px system-ui';
  g.fillText(company.name.toUpperCase(), 182, 96);
  const y = (z: number) => (z + 3.45) / 6.9 * canvas.height;
  g.strokeStyle = '#557067';
  g.lineWidth = 3;
  for (const x of [106, 224]) {
    g.beginPath();
    g.moveTo(x, y(-2.48));
    g.lineTo(x, y(2.17));
    g.stroke();
  }
  g.font = '19px monospace';
  g.textAlign = 'right';
  for (let price = 20; price <= 300; price += 10) {
    const p = y(priceZ(price));
    const major = price === 20 || price % 50 === 0;
    g.fillStyle = major ? '#d4e2da' : '#607b70';
    g.fillRect(106 - (major ? 20 : 10), p, major ? 40 : 20, 2);
    if (major) g.fillText(String(price), 81, p);
  }
  for (let momentum = -4; momentum <= 4; momentum++) {
    const p = y(momentumZ(momentum));
    g.fillStyle = momentum > 0 ? '#85dabb' : momentum < 0 ? '#eea2a0' : '#fff0cd';
    g.fillRect(208, p, 32, 2);
    g.fillText(momentum > 0 ? '+' + momentum : String(momentum), 199, p);
  }
  g.textAlign = 'center';
  g.fillStyle = '#d4e2da';
  g.font = 'bold 18px monospace';
  g.fillText('PRICE', 103, 943);
  g.fillText('MOVE', 226, 943);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function mountBoard(host: HTMLElement, select: (index: number) => void, fallback: () => void) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); fallback(); });
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-8, 8, 5, -5, 0.1, 90);
  camera.position.copy(cameraPosition);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enableRotate = false;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minZoom = 0.8;
  controls.maxZoom = 1.6;
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = 1.15;
  controls.update();
  scene.add(new THREE.HemisphereLight(0xfff2d9, 0x80958d, 3.0));
  const key = new THREE.DirectionalLight(0xffe4a5, 2.6);
  key.position.set(-5, 9, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7effce, 1.4);
  rim.position.set(6, 3, -9);
  scene.add(rim);

  function piece(geometry: THREE.BufferGeometry, colour: THREE.ColorRepresentation, x: number, y: number, z: number, metalness = 0) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.43, metalness }));
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  piece(new THREE.BoxGeometry(11.4, 0.29, 7.78), 0x24312b, 0, -0.32, 0.06);
  piece(new THREE.BoxGeometry(11.22, 0.14, 7.58), 0xa98a50, 0, -0.14, 0.06, 0.27);
  piece(new THREE.BoxGeometry(11.16, 0.13, 7.52), 0x2c3831, 0, -0.065, 0.06);
  const screws = new THREE.CylinderGeometry(0.066, 0.066, 0.035, 12);
  for (const x of [-5.46, 5.46]) for (const z of [-3.53, 3.66]) piece(screws, 0xd4ae66, x, 0.02, z, 0.32);
  const surfaces: THREE.Mesh[] = [];
  const highlights: THREE.Mesh[] = [];
  const pegs = COMPANIES.map((company, index) => {
    const x = laneX(index);
    highlights.push(piece(new THREE.BoxGeometry(2.04, 0.055, 7.04), company.colour, x, 0.02, 0));
    const tile = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 6.9), new THREE.MeshBasicMaterial({ map: faceTexture(index) }));
    tile.rotation.x = -Math.PI / 2;
    tile.position.set(x, 0.053, 0);
    tile.userData.index = index;
    surfaces.push(tile);
    scene.add(tile);
    const peg = piece(new THREE.CylinderGeometry(0.135, 0.222, 0.43, 18), company.colour, x - 0.286, 0.29, priceZ(100), 0.2);
    const cap = piece(new THREE.CylinderGeometry(0.119, 0.141, 0.06, 18), 0xf4e8d2, x - 0.286, 0.529, priceZ(100), 0.2);
    const diamond = piece(new THREE.OctahedronGeometry(0.225), company.colour, x + 0.48, 0.24, momentumZ(0), 0.22);
    diamond.scale.y = 1.3;
    return { peg, cap, diamond };
  });

  let stocks = initialStocks();
  let selected = -1;
  let reduced = false;
  let frame = 0;
  let previous = performance.now();
  let dirty = true;
  let animation = true;
  controls.addEventListener('change', () => { dirty = true; });

  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const step = reduced ? 1 : 1 - Math.exp(-Math.min(now - previous, 50) * 0.012);
    previous = now;
    if (!host.isConnected || !host.clientWidth || (!dirty && !animation)) return;
    animation = false;
    pegs.forEach(({ peg, cap, diamond }, index) => {
      const stock = stocks[index];
      const p = priceZ(stock.price);
      const m = momentumZ(stock.momentum);
      peg.position.z = THREE.MathUtils.lerp(peg.position.z, p, step);
      cap.position.z = peg.position.z;
      diamond.position.z = THREE.MathUtils.lerp(diamond.position.z, m, step);
      animation ||= Math.abs(peg.position.z - p) > 0.003 || Math.abs(diamond.position.z - m) > 0.003;
      highlights[index].visible = selected === index;
    });
    renderer.render(scene, camera);
    dirty = false;
  }
  const resize = new ResizeObserver(() => {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    const ratio = host.clientWidth / host.clientHeight;
    const height = Math.max(9.3, 13.5 / ratio);
    camera.left = -height * ratio / 2;
    camera.right = height * ratio / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
    dirty = true;
  });
  resize.observe(host);
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  let down: { x: number; y: number } | undefined;
  renderer.domElement.addEventListener('pointerdown', event => { down = { x: event.clientX, y: event.clientY }; });
  renderer.domElement.addEventListener('pointerup', event => {
    if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 7) return;
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(surfaces)[0];
    if (hit) select(hit.object.userData.index as number);
  });
  frame = requestAnimationFrame(draw);
  return {
    update(next: Stock[], index: number, lessMotion: boolean) {
      stocks = next;
      selected = index;
      reduced = lessMotion;
      dirty = true;
    },
    zoom(step: number) {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom + step, 0.8, 1.6);
      camera.updateProjectionMatrix();
      dirty = true;
    },
    orbit(value: boolean) { controls.enableRotate = value; },
    reset() {
      camera.position.copy(cameraPosition);
      camera.zoom = 1;
      controls.target.copy(target);
      controls.update();
      camera.updateProjectionMatrix();
      dirty = true;
    },
    destroy() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        materials.add(object.material as THREE.Material);
      });
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => {
        if (material instanceof THREE.MeshBasicMaterial) material.map?.dispose();
        material.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
