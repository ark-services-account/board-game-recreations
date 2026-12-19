import * as THREE from "three";
import { HOTEL_IDS, type HotelId } from "@hotel-tycoon/game-data";
import type { GameState } from "@hotel-tycoon/engine";
import { point } from "./layout";

// Follow B01's actual coloured parcel edges in photo pixels. These paths are
// also the hit areas for undeveloped plots, including the labels and artwork.
const borders: Record<HotelId, [number, number][]> = {
  coral_terraces: [
    [375, 27],
    [591, 27],
    [593, 69],
    [595, 112],
    [614, 153],
    [624, 188],
    [556, 173],
    [490, 181],
    [439, 202],
    [373, 254],
    [345, 295],
    [319, 326],
    [313, 322],
  ],
  shell_palace: [
    [599, 28],
    [909, 28],
    [919, 46],
    [861, 51],
    [800, 81],
    [752, 128],
    [728, 178],
    [691, 186],
    [633, 189],
    [614, 136],
    [603, 101],
  ],
  driftwood_inn: [
    [925, 27],
    [1177, 26],
    [1210, 248],
    [1143, 250],
    [1104, 286],
    [1062, 326],
    [1047, 319],
    [1047, 213],
    [1039, 145],
    [1018, 109],
    [980, 79],
    [944, 66],
  ],
  lighthouse: [
    [951, 745],
    [1012, 744],
    [1097, 722],
    [1170, 677],
    [1223, 610],
    [1247, 570],
    [1289, 868],
    [925, 868],
    [936, 821],
  ],
  harbour_heights: [
    [300, 354],
    [316, 359],
    [307, 416],
    [327, 511],
    [380, 594],
    [470, 647],
    [562, 659],
    [633, 639],
    [680, 620],
    [663, 698],
    [673, 795],
    [653, 864],
    [215, 858],
  ],
  lagoon_huts: [
    [421, 315],
    [465, 285],
    [521, 262],
    [618, 271],
    [600, 327],
    [599, 376],
    [612, 453],
    [605, 504],
    [554, 547],
    [501, 550],
    [447, 522],
    [409, 476],
    [404, 404],
    [407, 359],
  ],
  mango_grove: [
    [629, 275],
    [705, 265],
    [776, 247],
    [815, 212],
    [838, 161],
    [851, 153],
    [863, 218],
    [938, 225],
    [955, 241],
    [951, 299],
    [951, 350],
    [884, 379],
    [831, 417],
    [800, 457],
    [779, 512],
    [702, 504],
    [610, 516],
    [618, 457],
    [607, 388],
    [606, 335],
  ],
  ember_lodge: [
    [826, 523],
    [837, 465],
    [879, 421],
    [931, 391],
    [984, 375],
    [1031, 416],
    [1096, 452],
    [1147, 510],
    [1117, 571],
    [1070, 615],
    [1013, 635],
    [962, 617],
    [888, 572],
  ],
};

const centers: Record<HotelId, [number, number]> = {
  lagoon_huts: [501, 382],
  mango_grove: [730, 367],
  ember_lodge: [979, 509],
  driftwood_inn: [1100, 140],
  lighthouse: [1111, 803],
  harbour_heights: [447, 743],
  coral_terraces: [454, 141],
  shell_palace: [688, 101],
};
function actionBadge() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.shadowColor = "#051d44ae";
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.arc(64, 60, 51, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd247";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 7;
  ctx.strokeStyle = "white";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(40, 60);
  ctx.lineTo(88, 60);
  ctx.moveTo(64, 36);
  ctx.lineTo(64, 84);
  ctx.strokeStyle = "#142f44";
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function outline(id: HotelId, texture: THREE.Texture) {
  const knots = borders[id].map(([u, v]) => {
    const [x, z] = point(u, v);
    return new THREE.Vector3(
      THREE.MathUtils.clamp(x, -14.8, 14.8),
      0,
      THREE.MathUtils.clamp(z, -14.8, 14.8),
    );
  });
  // A short tangent at every corner keeps the border within the cardboard.
  const curve = new THREE.CatmullRomCurve3(knots, true, "catmullrom", 0.24);
  const samples = curve.getPoints(knots.length * 6);
  const shape = new THREE.Shape(
    samples.map((p) => new THREE.Vector2(p.x, -p.z)),
  );
  const geom = new THREE.ShapeGeometry(shape);
  geom.rotateX(-Math.PI / 2);
  const overlay = new THREE.Mesh(
    geom,
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  overlay.position.y = 0.027;
  overlay.userData.deedHotelId = id;
  const core = new THREE.Mesh(
    new THREE.TubeGeometry(curve, knots.length * 6, 0.145, 8, true),
    new THREE.MeshBasicMaterial(),
  );
  core.position.y = 0.155;
  const trim = new THREE.Mesh(
    new THREE.TubeGeometry(curve, knots.length * 6, 0.216, 8, true),
    new THREE.MeshBasicMaterial({ color: "#fffbea" }),
  );
  trim.position.y = -0.002;
  const group = new THREE.Group();
  group.name = "Parcel " + id;
  const badge = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    }),
  );
  const [x, z] = point(...centers[id]);
  badge.position.set(x, 0.7, z);
  badge.renderOrder = 6;
  group.add(overlay, core, trim, badge);
  return {
    id,
    group,
    overlay,
    core,
    trim,
    badge,
    eligible: false,
    active: false,
    owned: false,
  };
}

export function makeParcels(scene: THREE.Scene) {
  const texture = actionBadge();
  const plots = HOTEL_IDS.map((id) => outline(id, texture));
  const root = new THREE.Group();
  plots.forEach(({ group }) => root.add(group));
  scene.add(root);
  const hitAreas = plots.map((p) => p.overlay);
  function sync(
    state: GameState | undefined,
    selected: HotelId | null,
    eligible: HotelId[],
  ) {
    for (const p of plots) {
      const owner = state?.seats.find(
        (s) => s.id === state.plots[p.id]?.ownerSeatId,
      );
      p.active = p.id === selected;
      p.eligible = eligible.includes(p.id);
      p.owned = !!owner;
      p.badge.visible = p.eligible && !p.active;
      p.trim.visible = p.core.visible = !!owner || p.active || p.eligible;
      p.core.material.color.set(
        owner?.color ?? (p.active ? "#ffac0d" : "#0f8399"),
      );
      p.trim.material.color.set(
        p.active ? "#ffdb38" : p.eligible ? "#fff080" : "#fff8de",
      );
      p.overlay.material.color.set(
        p.active
          ? "#ffd032"
          : p.eligible
            ? "#ffe14b"
            : (owner?.color ?? "#ffffff"),
      );
      p.overlay.material.opacity = owner?.color ? 0.12 : 0;
      if (!p.active && !p.eligible) p.trim.position.y = -0.002;
    }
  }
  function animate(t: number, pixel: number) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    for (const p of plots) {
      if (!p.active && !p.eligible) continue;
      const size =
        Math.min(3.75, Math.max(1.55, pixel * 40)) * (1 + 0.05 * pulse);
      p.badge.scale.set(size, size, 1);
      p.overlay.material.opacity = (p.active ? 0.24 : 0.11) + 0.09 * pulse;
      p.trim.position.y = (p.active ? 0.023 : 0.008) + 0.008 * pulse;
    }
  }
  sync(undefined, null, []);
  const projected = new THREE.Vector3();
  function hitBadge(
    camera: THREE.Camera,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    for (const p of plots) {
      if (!p.badge.visible) continue;
      projected.copy(p.badge.position).project(camera);
      if (
        Math.hypot(
          (projected.x + 1) * w * 0.5 - x,
          (1 - projected.y) * h * 0.5 - y,
        ) < 23
      )
        return p.id;
    }
    return null;
  }
  return { root, hitAreas, sync, animate, hitBadge };
}

/** A floating player-coloured chevron marks the active plane without covering it. */
export function turnPointer(colour: string) {
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 134;
  const ctx = c.getContext("2d")!;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(23, 20);
  ctx.lineTo(80, 41);
  ctx.lineTo(137, 20);
  ctx.lineTo(80, 107);
  ctx.closePath();
  ctx.strokeStyle = "#142d43";
  ctx.lineWidth = 24;
  ctx.stroke();
  ctx.strokeStyle = "#fffbf3";
  ctx.lineWidth = 15;
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  sprite.center.set(0.5, 0.07);
  sprite.scale.set(1.8, 1.5, 1);
  sprite.renderOrder = 4;
  return sprite;
}
