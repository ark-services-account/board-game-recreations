import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { point, TO_PHOTO } from "./layout";

export const TRACK_Y = 0.125;
type UV = [number, number];
const TAU = Math.PI * 2;

// Outer and inner ends of each seam, traced clockwise around the printed
// route from START. The broad arrow and two crossing strips have uneven widths.
const seams: [number, number, number, number][] = [
  [1064, 352, 1006, 373],
  [1210, 470, 1143, 494],
  [1229, 563, 1135, 555],
  [1185, 647, 1108, 597],
  [1060, 723, 1045, 635],
  [960, 711, 989, 632],
  [884, 673, 927, 594],
  [801, 635, 828, 515],
  [684, 613, 719, 513],
  [620, 633, 641, 524],
  [538, 643, 565, 556],
  [456, 635, 489, 557],
  [374, 593, 434, 525],
  [325, 510, 399, 489],
  [316, 442, 400, 430],
  [318, 376, 402, 374],
  [342, 309, 412, 324],
  [393, 250, 458, 282],
  [470, 207, 501, 265],
  [560, 181, 546, 255],
  [626, 191, 615, 267],
  [700, 191, 717, 255],
  [740, 132, 800, 222],
  [783, 89, 833, 159],
  [850, 61, 864, 126],
  [950, 54, 925, 128],
  [998, 108, 947, 137],
  [1041, 177, 962, 184],
  [1044, 242, 961, 248],
  [1043, 307, 963, 305],
];

function track(map: THREE.Texture) {
  const tops: number[] = [],
    sides: number[] = [],
    uvs: number[] = [],
    tint: number[] = [];
  const v = new THREE.Vector3();
  const vertex = (p: THREE.Vector2) => {
    tops.push(p.x, TRACK_Y, p.y);
    v.set(p.x / 30 + 0.5, p.y / 30 + 0.5, 1).applyMatrix3(TO_PHOTO);
    uvs.push(v.x / v.z / 1600, 1 - v.y / v.z / 898);
  };
  function wall(
    a: THREE.Vector2,
    b: THREE.Vector2,
    c: THREE.Vector2,
    d: THREE.Vector2,
    low: number,
    high: number,
    hex: number,
  ) {
    sides.push(
      a.x,
      low,
      a.y,
      b.x,
      low,
      b.y,
      c.x,
      high,
      c.y,
      c.x,
      high,
      c.y,
      d.x,
      high,
      d.y,
      a.x,
      low,
      a.y,
    );
    const color = new THREE.Color(hex);
    for (let i = 0; i < 6; i++) tint.push(color.r, color.g, color.b);
  }
  for (let i = 0; i < seams.length; i++) {
    const [a, b, c, d] = seams[i],
      [e, f, g, h] = seams[(i + 1) % seams.length];
    const corners = [
      [a, b],
      [e, f],
      [g, h],
      [c, d],
    ].map(([u, v]) => new THREE.Vector2(...point(u, v)));
    const center = corners
      .reduce((sum, p) => sum.add(p), new THREE.Vector2())
      .multiplyScalar(0.25);
    const rim: THREE.Vector2[] = [];
    corners.forEach((p, j) => {
      const prev = corners[(j + 3) % 4],
        next = corners[(j + 1) % 4];
      const curve = new THREE.QuadraticBezierCurve(
        p.clone().lerp(prev, 0.17),
        p,
        p.clone().lerp(next, 0.17),
      );
      rim.push(...curve.getPoints(4).map((q) => q.lerp(center, 0.024)));
    });
    const top = rim.map((p) => p.clone().lerp(center, 0.031));
    for (let j = 0; j < rim.length; j++) {
      const k = (j + 1) % rim.length;
      vertex(center);
      vertex(top[k]);
      vertex(top[j]);
      wall(rim[j], rim[k], rim[k], rim[j], 0.002, 0.085, 0x9ba6b3);
      wall(rim[j], rim[k], top[k], top[j], 0.085, TRACK_Y, 0xfff9e4);
    }
  }
  function geometry(positions: number[]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geo.computeVertexNormals();
    return geo;
  }
  const face = geometry(tops),
    trim = geometry(sides);
  face.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  trim.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
  const surface = new THREE.Mesh(
    face,
    new THREE.MeshLambertMaterial({ map, toneMapped: false }),
  );
  const edge = new THREE.Mesh(
    trim,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  surface.castShadow = surface.receiveShadow = edge.receiveShadow = true;
  surface.name = "Thirty raised route tiles";
  edge.name = "Bevelled tile edges";
  return [surface, edge];
}

// Bake all the painted parts of a miniature into a single vertex-coloured mesh.
// Individual trees, tyres, lamps, etc. cost no additional draw calls.
class Miniature {
  private parts: THREE.BufferGeometry[] = [];
  add(
    geometry: THREE.BufferGeometry,
    hex: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry;
    if (geo !== geometry) geometry.dispose();
    geo.deleteAttribute("uv");
    geo.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z);
    const color = new THREE.Color(hex);
    const colors = new THREE.BufferAttribute(
      new Float32Array(geo.getAttribute("position").count * 3),
      3,
    );
    for (let i = 0; i < colors.count; i++)
      colors.setXYZ(i, color.r, color.g, color.b);
    geo.setAttribute("color", colors);
    this.parts.push(geo);
  }
  ball(
    hex: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
  ) {
    this.add(
      new THREE.SphereGeometry(1, 8, 5).scale(w, h, d),
      hex,
      x,
      y,
      z,
      0,
      yaw,
    );
  }
  box(
    hex: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    this.add(new THREE.BoxGeometry(w, h, d), hex, x, y, z);
  }
  mesh(name: string) {
    const geometry = mergeGeometries(this.parts);
    this.parts.forEach((g) => g.dispose());
    this.parts = [];
    const result = new THREE.Mesh(
      geometry,
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    );
    result.name = name;
    result.receiveShadow = true;
    return result;
  }
}

function scenery() {
  const scene = new Miniature();
  const bank: UV[] = [
    [681, 852],
    [688, 827],
    [695, 801],
    [697, 779],
    [691, 752],
    [685, 729],
    [681, 704],
    [690, 678],
    [702, 654],
    [715, 633],
    [763, 705],
    [772, 685],
    [789, 666],
    [1058, 213],
    [1075, 205],
    [1091, 211],
    [1106, 225],
    [1133, 219],
    [1154, 229],
    [1179, 224],
    [1192, 245],
    [1143, 252],
    [1101, 268],
    [1064, 249],
    [1084, 296],
    [1067, 317],
    [944, 738],
    [955, 762],
    [949, 790],
    [938, 822],
    [928, 852],
    [1202, 650],
    [1222, 623],
    [1236, 603],
    [1252, 584],
  ];
  bank.forEach(([u, v], i) => {
    const [x, z] = point(u, v);
    const r = 0.23 + ((i * 13) % 7) * 0.027;
    scene.add(
      new THREE.CylinderGeometry(0.055, 0.077, 0.29, 6),
      0x755436,
      x,
      0.135,
      z,
    );
    scene.ball(0x346b38, x, 0.31, z, r, r * 0.78, r);
    scene.ball(
      [0x6da735, 0x88b742, 0x459148][i % 3],
      x - 0.055,
      0.415,
      z + 0.035,
      r * 0.83,
      r * 0.79,
      r * 0.87,
    );
  });
  // Coconut palms only on the unused sand margins outside construction pads.
  const sand: UV[] = [
    [417, 90],
    [479, 74],
    [580, 79],
    [606, 104],
    [625, 145],
    [637, 172],
    [828, 45],
    [910, 41],
    [1004, 816],
    [995, 849],
    [1111, 746],
    [1230, 687],
  ];
  sand.forEach(([u, v], i) => {
    const [x, z] = point(u, v),
      h = 0.58 + (i % 3) * 0.108;
    scene.add(
      new THREE.CylinderGeometry(0.041, 0.082, h, 7),
      0xb98750,
      x,
      h / 2,
      z,
      0,
      0,
      0.105,
    );
    for (let j = 0; j < 7; j++) {
      const yaw = (j * TAU) / 7 + i * 1.65,
        r = 0.192 + 0.038 * (j % 3);
      scene.add(
        new THREE.SphereGeometry(1, 5, 4).scale(r * 1.22, 0.041, 0.097),
        [0x569031, 0x3d8036, 0x8fbd3a][j % 3],
        x - h * 0.05 + Math.cos(yaw) * r,
        h - 0.018 * (j % 2),
        z - Math.sin(yaw) * r,
        0,
        yaw,
        -0.14 * (j % 3),
      );
    }
    scene.ball(0xf1ba4c, x - 0.035, h - 0.081, z + 0.057, 0.066, 0.075, 0.072);
  });
  // Safety cones at the two ends of the city construction road.
  for (const [u, v] of [
    [366, 652],
    [407, 652],
    [628, 663],
    [661, 670],
    [563, 749],
    [419, 729],
  ]) {
    const [x, z] = point(u, v);
    scene.box(0x3d4651, x, 0.024, z, 0.155, 0.047, 0.155);
    scene.add(
      new THREE.CylinderGeometry(0.015, 0.068, 0.189, 6),
      0xfa6a21,
      x,
      0.135,
      z,
    );
    scene.add(
      new THREE.CylinderGeometry(0.032, 0.045, 0.04, 6),
      0xfff2dc,
      x,
      0.148,
      z,
    );
  }
  const trees = scene.mesh("Riverbank, jungle, palms and road cones");
  trees.castShadow = true;
  return trees;
}

// +X is the direction of travel for all the moving miniatures.
function tipper(paint: number) {
  const car = new Miniature();
  car.box(0x293646, 0, 0.104, 0, 0.656, 0.083, 0.255);
  car.box(paint, 0.223, 0.207, 0, 0.235, 0.18, 0.286);
  car.box(0x255173, 0.224, 0.312, 0, 0.196, 0.122, 0.272);
  car.box(paint, 0.218, 0.386, 0, 0.226, 0.035, 0.302);
  car.box(0x344a55, 0.343, 0.185, 0, 0.025, 0.067, 0.148);
  car.box(0xb8c7cd, 0.361, 0.12, 0, 0.037, 0.05, 0.304);
  car.box(paint, -0.131, 0.187, 0, 0.443, 0.058, 0.326);
  car.box(paint, -0.338, 0.26, 0, 0.03, 0.158, 0.325);
  car.box(paint, 0.071, 0.27, 0, 0.032, 0.197, 0.325);
  for (const side of [-1, 1]) {
    car.box(paint, -0.13, 0.263, 0.15 * side, 0.433, 0.14, 0.031);
    car.box(0xfff4c5, 0.345, 0.214, 0.107 * side, 0.018, 0.05, 0.053);
    car.box(0xf44b28, -0.358, 0.15, 0.095 * side, 0.02, 0.045, 0.06);
    car.box(0xfff8c3, -0.129, 0.272, 0.168 * side, 0.288, 0.039, 0.008);
    for (const x of [-0.244, -0.064, 0.236]) {
      car.add(
        new THREE.CylinderGeometry(0.088, 0.088, 0.058, 10),
        0x1d2530,
        x,
        0.092,
        side * 0.142,
        Math.PI / 2,
      );
      car.add(
        new THREE.CylinderGeometry(0.043, 0.043, 0.012, 8),
        0xb5c4cc,
        x,
        0.092,
        side * 0.173,
        Math.PI / 2,
      );
    }
  }
  for (let j = 0; j < 8; j++)
    car.ball(
      [0xb58758, 0x9b6c4e, 0xd8ac70][j % 3],
      -0.254 + (j % 4) * 0.082,
      0.295 + 0.019 * (j % 3),
      j < 4 ? -0.048 : 0.048,
      0.076,
      0.075,
      0.09,
    );
  return car.mesh("City tipper");
}

function koi(color: number) {
  const fish = new Miniature();
  fish.ball(color, 0.01, 0, 0, 0.256, 0.074, 0.098);
  fish.ball(0xffecd3, 0.082, 0.047, 0, 0.061, 0.032, 0.075);
  fish.ball(0xffb845, -0.091, 0.053, 0, 0.065, 0.025, 0.057);
  for (const side of [-1, 1]) {
    fish.ball(
      color,
      -0.04,
      0.002,
      0.085 * side,
      0.114,
      0.016,
      0.042,
      0.56 * side,
    );
    fish.ball(0x183145, 0.17, 0.034, 0.055 * side, 0.02, 0.019, 0.021);
  }
  const body = fish.mesh("Koi");
  const fins = new Miniature();
  for (const side of [-1, 1])
    fins.ball(color, -0.091, 0, 0.044 * side, 0.115, 0.02, 0.042, 0.438 * side);
  const tail = fins.mesh("Tail");
  tail.position.x = -0.186;
  body.add(tail);
  return { body, tail };
}

function route(points: UV[]) {
  const path = new THREE.CatmullRomCurve3(
    points.map(([u, v]) => {
      const [x, z] = point(u, v);
      return new THREE.Vector3(x, 0, z);
    }),
    true,
    "centripetal",
  );
  path.arcLengthDivisions = 340;
  path.updateArcLengths();
  return path;
}

export function makeLivingBoard(map: THREE.Texture) {
  const root = new THREE.Group();
  root.name = "Living board";
  root.add(...track(map), scenery());

  // Two lanes follow the original painted bend, looping at the barricades.
  const road = route([
    [380, 656],
    [397, 697],
    [433, 724],
    [481, 742],
    [536, 744],
    [599, 727],
    [637, 693],
    [653, 646],
    [649, 634],
    [643, 642],
    [627, 687],
    [594, 717],
    [536, 734],
    [480, 731],
    [438, 714],
    [406, 690],
    [390, 655],
    [385, 638],
    [379, 642],
  ]);
  const river = route([
    [707, 861],
    [720, 799],
    [713, 747],
    [709, 702],
    [730, 657],
    [758, 635],
    [741, 671],
    [732, 704],
    [742, 758],
    [743, 804],
    [731, 851],
  ]);
  const sea = route([
    [426, 46],
    [473, 33],
    [549, 32],
    [633, 33],
    [696, 35],
    [665, 48],
    [607, 45],
    [550, 41],
    [491, 46],
    [435, 59],
  ]);
  const lagoon = route([
    [1031, 850],
    [1047, 824],
    [1061, 820],
    [1076, 842],
    [1109, 862],
    [1072, 862],
    [1034, 860],
  ]);
  const trucks = [tipper(0xffb32c), tipper(0x2c9fc2)];
  const fish = [river, river, river, sea, sea, lagoon].map((path, i) => {
    const { body, tail } = koi([0xff7029, 0xffc947, 0xff5937][i % 3]);
    const scale = [1.13, 0.86, 0.92, 0.98, 0.76, 1][i];
    body.scale.setScalar(scale);
    return { path, body, tail, scale };
  });
  const shadows = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x122339,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
    trucks.length + fish.length,
  );
  shadows.name = "Contact shadows";
  shadows.frustumCulled = false;
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const ripple = new THREE.RingGeometry(
    0.87,
    1,
    12,
    1,
    -Math.PI * 0.47,
    Math.PI * 0.94,
  );
  ripple.rotateX(-Math.PI / 2);
  const ripples = new THREE.InstancedMesh(
    ripple,
    new THREE.MeshBasicMaterial({
      color: 0xd5ffff,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    fish.length * 2,
  );
  ripples.name = "Koi wakes";
  ripples.frustumCulled = false;
  ripples.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(...trucks, ...fish.map((f) => f.body), shadows, ripples);

  const aux = new THREE.Object3D(),
    tangent = new THREE.Vector3();
  const place = (
    mesh: THREE.Mesh,
    path: THREE.CatmullRomCurve3,
    t: number,
    height: number,
  ) => {
    path.getPointAt(t, mesh.position);
    mesh.position.y = height;
    // Look a short distance ahead to keep the heading continuous at the seam.
    path.getPointAt((t + 0.005) % 1, tangent).sub(mesh.position);
    mesh.rotation.y = Math.atan2(-tangent.z, tangent.x);
  };
  function shadow(mesh: THREE.Mesh, index: number, w: number, h: number) {
    aux.position.set(mesh.position.x + 0.036, 0.012, mesh.position.z - 0.026);
    aux.rotation.y = mesh.rotation.y;
    aux.scale.set(w, 1, h);
    aux.updateMatrix();
    shadows.setMatrixAt(index, aux.matrix);
  }
  function animate(t: number) {
    trucks.forEach((truck, i) => {
      place(truck, road, (t / 19 + i * 0.478) % 1, 0.009);
      shadow(truck, i, 0.436, 0.203);
    });
    fish.forEach(({ body, tail, path, scale }, i) => {
      const speed = path === lagoon ? 10 : 21;
      place(
        body,
        path,
        (t / speed + i * 0.325) % 1,
        0.081 + 0.013 * Math.sin(3 * t + i),
      );
      const beat = Math.sin(t * 8 + i);
      body.rotation.y += beat * 0.083;
      tail.rotation.y = -beat * 0.49;
      shadow(body, i + trucks.length, 0.32 * scale, 0.094 * scale);
      for (let j = 0; j < 2; j++) {
        const phase = (t * 0.95 + i * 0.2 + j * 0.5) % 1;
        const offset = (0.14 + phase * 0.406) * scale;
        aux.position.set(
          body.position.x - offset * Math.cos(body.rotation.y),
          0.028,
          body.position.z + offset * Math.sin(body.rotation.y),
        );
        aux.rotation.y = body.rotation.y + Math.PI;
        const r = scale * Math.sin(Math.PI * phase) * 0.236;
        aux.scale.set(r * 0.51, 1, r);
        aux.updateMatrix();
        ripples.setMatrixAt(i * 2 + j, aux.matrix);
      }
    });
    shadows.instanceMatrix.needsUpdate =
      ripples.instanceMatrix.needsUpdate = true;
  }
  animate(0);
  return { root, animate };
}
