import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { GameEvent } from "@hotel-tycoon/engine";

type Roll = Extract<GameEvent, { kind: "dice_rolled" }>;
type Mark = number | "H" | "DOUBLE" | "RED" | "GREEN";

// P07 and P25 show black moulded resin with gold inlays. Each rotation maps
// a local XY face onto its physical normal. Its inverse presents that face
// to the camera, so no independently maintained result table is needed.
const halfTurn = Math.PI / 2;
const sides = [
  new THREE.Euler(0, halfTurn, 0),
  new THREE.Euler(0, -halfTurn, 0),
  new THREE.Euler(-halfTurn, 0, 0),
  new THREE.Euler(halfTurn, 0, 0),
  new THREE.Euler(),
  new THREE.Euler(0, Math.PI, 0),
].map((e) => new THREE.Quaternion().setFromEuler(e));
const movement: Mark[] = [2, 5, 1, 6, 3, 4];
const permits: Mark[] = ["H", "RED", "GREEN", "DOUBLE", "GREEN", "GREEN"];
const radius = 0.18,
  flat = 0.5 - radius;
const pips = [
  [],
  [4],
  [0, 8],
  [0, 4, 8],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
];
const RESIN = 0,
  GOLD = 1,
  RED = 2,
  GREEN = 3;

function letter(mark: "H" | "DOUBLE") {
  const s = new THREE.Shape();
  if (mark === "H") {
    s.moveTo(-0.206, -0.266);
    for (const [x, y] of [
      [-0.206, 0.266],
      [-0.11, 0.266],
      [-0.11, 0.055],
      [0.11, 0.055],
      [0.11, 0.266],
      [0.206, 0.266],
      [0.206, -0.266],
      [0.11, -0.266],
      [0.11, -0.04],
      [-0.11, -0.04],
      [-0.11, -0.266],
    ])
      s.lineTo(x, y);
  } else {
    s.moveTo(-0.196, 0.14);
    s.bezierCurveTo(-0.16, 0.36, 0.21, 0.33, 0.19, 0.105);
    s.bezierCurveTo(0.185, 0.015, 0.097, -0.041, -0.071, -0.171);
    s.lineTo(0.2, -0.171);
    s.lineTo(0.2, -0.265);
    s.lineTo(-0.196, -0.265);
    s.lineTo(-0.196, -0.178);
    s.bezierCurveTo(-0.078, -0.045, 0.087, 0.035, 0.087, 0.116);
    s.bezierCurveTo(0.087, 0.218, -0.083, 0.214, -0.094, 0.111);
  }
  s.closePath();
  return s;
}

/** The rounded shell, punched face plates, recessed inlays and lettering
 * share one geometry and one draw call. No pip or symbol is a decal. */
function buildDie(marks: Mark[]) {
  const xyz: number[] = [],
    normals: number[] = [],
    finish: number[] = [];
  const p = new THREE.Vector3(),
    n = new THREE.Vector3();
  const shell = new RoundedBoxGeometry(1, 1, 1, 6, radius);
  const pos = shell.getAttribute("position"),
    normal = shell.getAttribute("normal");
  for (let i = 0; i < pos.count; i += 3) {
    const flatPlate = [0, 1, 2].every(
      (k) =>
        Math.max(
          Math.abs(normal.getX(i + k)),
          Math.abs(normal.getY(i + k)),
          Math.abs(normal.getZ(i + k)),
        ) > 0.99999,
    );
    if (flatPlate) continue;
    for (let k = 0; k < 3; k++) {
      xyz.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
      normals.push(normal.getX(i + k), normal.getY(i + k), normal.getZ(i + k));
      finish.push(RESIN);
    }
  }
  shell.dispose();
  marks.forEach((mark, index) => {
    const q = sides[index];
    function vertex(
      x: number,
      y: number,
      z: number,
      type: number,
      nx = 0,
      ny = 0,
    ) {
      p.set(x, y, z).applyQuaternion(q);
      n.set(nx, ny, 1).normalize().applyQuaternion(q);
      xyz.push(p.x, p.y, p.z);
      normals.push(n.x, n.y, n.z);
      finish.push(type);
    }
    function plate(shape: THREE.Shape, depth: number, type: number) {
      const geo = new THREE.ShapeGeometry(shape, 16);
      const points = geo.getAttribute("position");
      const order = geo.getIndex()!;
      for (let i = 0; i < order.count; i++) {
        const k = order.getX(i);
        vertex(points.getX(k), points.getY(k), depth, type);
      }
      geo.dispose();
    }
    const face = new THREE.Shape();
    face.moveTo(-flat, -flat);
    face.lineTo(-flat, flat);
    face.lineTo(flat, flat);
    face.lineTo(flat, -flat);
    face.closePath();
    function recess(cx: number, cy: number, r: number, fill: number) {
      const hole = new THREE.Path();
      hole.absarc(cx, cy, r, 0, Math.PI * 2, false);
      face.holes.push(hole);
      const contour = hole.getPoints(16);
      // The first ring is a sloped resin lip. A gold rim surrounds coloured
      // permission counters, while the smaller gold pips have dished centres.
      function ring(
        outer: number,
        inner: number,
        top: number,
        bottom: number,
        type: number,
      ) {
        const slope = (top - bottom) / ((outer - inner) * r);
        function at(i: number, size: number, z: number) {
          const { x, y } = contour[i];
          const dx = x - cx,
            dy = y - cy;
          vertex(
            cx + dx * size,
            cy + dy * size,
            z,
            type,
            -(dx / r) * slope * size,
            -(dy / r) * slope * size,
          );
        }
        for (let k = 0; k < contour.length - 1; k++) {
          at(k, outer, top);
          at(k + 1, outer, top);
          at(k, inner, bottom);
          if (inner) {
            at(k, inner, bottom);
            at(k + 1, outer, top);
            at(k + 1, inner, bottom);
          }
        }
      }
      ring(1, 0.91, 0.5, 0.488, RESIN);
      if (fill === GOLD) ring(0.91, 0, 0.488, 0.474, GOLD);
      else {
        ring(0.91, 0.733, 0.488, 0.488, GOLD);
        ring(0.733, 0, 0.488, 0.485, fill);
      }
    }
    if (typeof mark === "number") {
      for (const i of pips[mark])
        recess(
          ((i % 3) - 1) * 0.214,
          (1 - Math.floor(i / 3)) * 0.214,
          mark === 1 ? 0.098 : 0.085,
          GOLD,
        );
    } else if (mark === "RED" || mark === "GREEN") {
      recess(0, 0, 0.313, mark === "RED" ? RED : GREEN);
    } else plate(letter(mark), 0.501, GOLD);
    plate(face, 0.5, RESIN);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("finish", new THREE.Float32BufferAttribute(finish, 1));
  return geometry;
}

// Camera-space softboxes provide consistent reflections at all board angles
// without an environment-map prepass or per-frame shadow-map updates.
function lacquer() {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { opacity: { value: 1 } },
    vertexShader: `
      attribute float finish;
      varying float surface;
      varying vec3 N, P;
      void main() {
        surface = finish;
        N = normalMatrix * normal;
        P = mat3(modelViewMatrix) * position / length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float opacity;
      varying float surface;
      varying vec3 N, P;
      void main() {
        vec3 n = normalize(N);
        vec3 eye = normalize(vec3(-P.xy * .24, 1.));
        vec3 r = reflect(-eye, n);
        float fill = max(0., dot(n, normalize(vec3(-.5,.8,1.))));
        float front = max(0., n.z);
        float gloss = pow(max(0.,dot(r, normalize(vec3(-.7,.8,.5)))), 58.);
        float strip = smoothstep(.42,.48,r.y) * (1.-smoothstep(.48,.62,r.y)) * smoothstep(-.85,.55,r.z);
        float rim = pow(1.-front, 3.);
        vec3 ink = vec3(.002,.003,.006) + vec3(.008,.012,.022)*fill;
        ink += (rim*.038 + strip*.52 + gloss*.99) * vec3(.74,.86,1.);
        ink += vec3(.21,.32,.5)*pow(max(0.,dot(r,normalize(vec3(.9,-.22,-.34)))),24.);
        ink += vec3(.12,.17,.28)*pow(max(0.,dot(r,normalize(vec3(-.65,.57,.33)))),4.);
        if (surface > .5) {
          vec3 base = surface < 1.5 ? vec3(1.,.68,.17) :
            surface < 2.5 ? vec3(1.,.025,.024) : vec3(.008,.69,.22);
          ink = base*(.18+.63*front+.25*fill) + vec3(.22,.23,.17)*gloss;
          if (surface < 1.5) ink += vec3(.36,.31,.23) * front * smoothstep(-.16,.41,P.y-P.x*.58);
        }
        gl_FragColor = vec4(ink,opacity);
        #include <colorspace_fragment>
      }`,
  });
}

function describe(roll: Roll) {
  if (roll.permit)
    return {
      H: "All buildings free",
      GREEN: "Approved",
      RED: "Refused",
      DOUBLE: "Double cost",
      BLANK: "No permit",
    }[roll.permit];
  if (roll.nights)
    return roll.nights === 1 ? "1 night" : roll.nights + " nights";
  return roll.movement === 1 ? "1 space" : roll.movement + " spaces";
}

// Simulate one rounded cube in units of edge lengths. Fixed steps avoid
// frame-rate-dependent outcomes on phones. The six faces are interchangeable:
// once the die settles, rotate the markings by a cube symmetry for the server
// result. Its orientation never has to be steered mid-air.
const hz = 150;
const steps = 216;
const up = new THREE.Vector3(0, 1, 0);
const corners: THREE.Vector3[] = [];
for (const x of [-flat, flat])
  for (const y of [-flat, flat])
    for (const z of [-flat, flat]) corners.push(new THREE.Vector3(x, y, z));

function toss(direction: number) {
  const dt = 1 / hz;
  const p = new THREE.Vector3(0, 4.7, 0);
  const q = new THREE.Quaternion().random();
  const v = new THREE.Vector3(
    direction * (4.05 + Math.random() * 1.5),
    -2,
    1.9 + Math.random() * 1.5,
  );
  const w = new THREE.Vector3(
    7 + Math.random() * 4,
    Math.random() * 12 - 6,
    -direction * (7 + Math.random() * 5),
  );
  const dq = new THREE.Quaternion();
  const axis = new THREE.Vector3(),
    impulse = new THREE.Vector3(),
    torque = new THREE.Vector3();
  const offsets = corners.map(() => new THREE.Vector3());
  const positions = [p.clone()],
    rotations = [q.clone()];
  const inverseInertia = 6.5;

  for (let i = 1; i <= steps; i++) {
    v.y -= 52 * dt;
    p.addScaledVector(v, dt);
    const speed = w.length();
    if (speed > 0.0001) {
      axis.copy(w).multiplyScalar(1 / speed);
      q.premultiply(dq.setFromAxisAngle(axis, speed * dt)).normalize();
    }
    // Each corner has a spherical fillet. Use its lowest point as a contact.
    let bottom = Infinity;
    for (let k = 0; k < 8; k++) {
      const r = offsets[k].copy(corners[k]).applyQuaternion(q);
      r.y -= radius;
      bottom = Math.min(bottom, r.y);
    }
    if (p.y + bottom <= 0) {
      p.y = -bottom;
      const rebound = -v.y * 0.42;
      for (let pass = 0; pass < 4; pass++) {
        for (const r of offsets) {
          if (p.y + r.y > 0.004) continue;
          const vy = v.y + w.z * r.x - w.x * r.z;
          if (vy >= 0) continue;
          const restitution = pass || vy > -2 ? 0 : 0.46;
          const normal =
            (-(1 + restitution) * vy) /
            (1 + inverseInertia * (r.x ** 2 + r.z ** 2));
          impulse.set(0, normal, 0);
          v.y += normal;
          w.addScaledVector(torque.crossVectors(r, impulse), inverseInertia);
          // Friction trades sliding velocity for spin at the instant of impact.
          impulse.crossVectors(w, r).add(v);
          impulse.y = 0;
          impulse
            .multiplyScalar(-1 / (1 + inverseInertia * r.lengthSq()))
            .clampLength(0, 0.39 * normal);
          v.add(impulse);
          w.addScaledVector(torque.crossVectors(r, impulse), inverseInertia);
        }
      }
      if (rebound > 1.1) v.y = Math.max(v.y, rebound);
      w.multiplyScalar(0.9);
      v.x *= 0.9;
      v.z *= 0.9;
    }
    positions.push(p.clone());
    rotations.push(q.clone());
  }
  return { positions, rotations };
}

function trajectory(direction: number, face: number) {
  let path = toss(direction);
  // Prefer throws that come to rest in the time and space available.
  const score = (trial: ReturnType<typeof toss>) => {
    const end = trial.positions[steps];
    return (
      (end.y - 0.5) * 30 +
      end.distanceTo(trial.positions[steps - 12]) * 6 +
      Math.max(0, Math.abs(end.x * direction - 3.7) - 1.2) +
      Math.max(0, Math.abs(end.z - 1.3) - 1.6)
    );
  };
  for (let attempt = 0; attempt < 6 && score(path) > 0.17; attempt++) {
    const test = toss(direction);
    if (score(test) < score(path)) path = test;
  }

  const { positions, rotations } = path;
  const final = rotations[steps];
  const horizontal = new THREE.Vector3();
  let yaw = 0,
    best = -Infinity;
  for (const orientation of sides) {
    horizontal.set(0, 0, 1).applyQuaternion(orientation).applyQuaternion(final);
    if (horizontal.x > best) {
      best = horizontal.x;
      yaw = Math.atan2(-horizontal.z, horizontal.x);
    }
  }
  const result = new THREE.Quaternion()
    .setFromAxisAngle(up, yaw)
    .multiply(sides[2])
    .multiply(sides[face].clone().invert());
  const correction = final.clone().invert().multiply(result);
  const landing = positions[steps].clone();
  const r = new THREE.Vector3();
  // Keep the last fraction of a second stable even after a grazing collision.
  for (let i = 0; i <= steps; i++) {
    const settle = THREE.MathUtils.smoothstep(i, steps - 35, steps);
    const q = rotations[i].multiply(correction).slerp(result, settle);
    const p = positions[i];
    p.x = (p.x - landing.x) * (1 - settle);
    p.z = (p.z - landing.z) * (1 - settle);
    let support = 0;
    for (const c of corners)
      support = Math.max(support, radius - r.copy(c).applyQuaternion(q).y);
    p.y = Math.max(support, THREE.MathUtils.lerp(p.y, 0.5, settle));
  }
  return path;
}

// A rounded cube projects to a rounded hexagon on the table. Compute its
// support along the projected edge normals, then soften as it leaves the floor.
// This follows the die even between static board shadow-map refreshes.
function castShadow() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      sun: { value: new THREE.Vector3() },
      basis: { value: new THREE.Matrix3() },
      height: { value: 0 },
      opacity: { value: 1 },
    },
    vertexShader: `
      varying vec2 offset;
      void main(){
        offset = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 offset;
      uniform mat3 basis;
      uniform vec3 sun;
      uniform float height, opacity;
      vec2 projectSun(vec3 v){ return v.xz + v.y*sun.xz; }
      float bound(vec2 p, vec2 e, vec2 a, vec2 b) {
        vec2 n = vec2(-e.y,e.x)/max(.00001,length(e));
        return abs(dot(n,p)) - .32*(abs(dot(n,a))+abs(dot(n,b)));
      }
      void main(){
        vec2 x=projectSun(basis[0]), y=projectSun(basis[1]), z=projectSun(basis[2]);
        vec2 p=offset-height*sun.xz;
        float d = max(bound(p,x,y,z),max(bound(p,y,z,x),bound(p,z,x,y))) - .175;
        float gap=max(0.,height-.5);
        float blur=.085+.21*gap;
        float shade=.50*(1.-smoothstep(-blur,blur,d))/(1.+gap*.88);
        float ao=.69*exp(-dot(offset,offset)*2.85)/(1.+gap*6.);
        gl_FragColor=vec4(.011,.018,.035, opacity*(1.-(1.-shade)*(1.-ao)));
        #include <colorspace_fragment>
      }`,
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2),
    material,
  );
  shadow.renderOrder = 15;
  return shadow;
}

// Choose a landing patch near the centre of the player's current view. Avoid
// buildings, aircraft and entrances over the last two contacts of the throw.
function landingPoint(
  scene: THREE.Object3D,
  camera: THREE.OrthographicCamera,
  size: number,
  yaw: number,
  path: ReturnType<typeof trajectory>,
) {
  const view = camera.getWorldDirection(new THREE.Vector3());
  const center = camera.position
    .clone()
    .addScaledVector(view, -camera.position.y / view.y);
  const boxes: THREE.Box3[] = [];
  const add = (o: THREE.Object3D) => {
    if (o.visible) boxes.push(new THREE.Box3().setFromObject(o));
  };
  scene
    .getObjectByName("plots")
    ?.children.forEach((plot) => plot.children.forEach(add));
  for (const name of ["planes", "entrances"])
    scene.getObjectByName(name)?.children.forEach(add);
  const best = center.clone();
  let cost = Infinity;
  const trial = new THREE.Vector3(),
    at = new THREE.Vector3();
  const probes = [steps, 144, 96, 54].map((i) =>
    path.positions[i].clone().applyAxisAngle(up, yaw).multiplyScalar(size),
  );
  for (let x = -4; x <= 4; x++)
    for (let z = -4; z <= 4; z++) {
      trial
        .set(x * 0.5 * size, 0, z * 0.5 * size)
        .applyAxisAngle(up, yaw)
        .add(center);
      let score = x * x + z * z;
      if (score >= cost) continue;
      for (let i = 0; i < probes.length; i++) {
        at.copy(probes[i]).add(trial);
        if (Math.abs(at.x) > 14 || Math.abs(at.z) > 14) score += 10;
        for (const box of boxes) {
          const d = box.distanceToPoint(at) / size;
          if (d < 0.8) score += (0.8 - d) * (i === 0 ? 110 : 14);
        }
      }
      if (score < cost) {
        cost = score;
        best.copy(trial);
      }
    }
  best.y = 0.14;
  return best;
}

export function createDice(camera: THREE.OrthographicCamera) {
  const scene = camera.parent!;
  const group = new THREE.Group();
  group.name = "Table dice";
  group.visible = false;
  scene.add(group);
  const body = buildDie(movement),
    permit = buildDie(permits);
  const mesh = new THREE.Mesh(body, lacquer());
  mesh.renderOrder = 16;
  const shadow = castShadow();
  const label = document.createElement("canvas");
  label.width = 512;
  label.height = 128;
  const ctx = label.getContext("2d")!;
  const labelMap = new THREE.CanvasTexture(label);
  labelMap.colorSpace = THREE.SRGBColorSpace;
  const badge = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: labelMap,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );
  badge.renderOrder = 30;
  group.add(mesh, shadow, badge);
  const basis = new THREE.Matrix4();
  const reduced =
    typeof matchMedia !== "undefined" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clear = () => {
    group.visible = false;
  };
  let start = 0,
    direction = 1;
  let path: ReturnType<typeof trajectory>;
  const sight = new THREE.Vector3();
  const below = new THREE.Vector3();
  function roll(event: Roll) {
    if (event.permit === "BLANK") return clear();
    const marks = event.permit ? permits : movement;
    const index = marks.indexOf(
      event.permit || event.movement || event.nights || 1,
    );
    if (index < 0) return clear();
    mesh.geometry = event.permit ? permit : body;
    direction = -direction;
    path = trajectory(direction, index);
    camera.getWorldDirection(sight);
    const yaw = Math.atan2(-sight.x, -sight.z);
    const side =
      Math.min(camera.right - camera.left, camera.top - camera.bottom) /
      camera.zoom;
    const size = THREE.MathUtils.clamp(side * 0.093, 1.18, 2.96);
    group.rotation.y = yaw;
    shadow.material.uniforms.sun.value
      .set(0.4, 0, -0.3)
      .applyAxisAngle(up, -yaw);
    group.position.copy(landingPoint(scene, camera, size, yaw, path));
    group.scale.setScalar(size);
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = '900 55px Nunito, "Segoe UI", sans-serif';
    const text = describe(event);
    const half = Math.min(248, ctx.measureText(text).width / 2 + 42);
    ctx.beginPath();
    ctx.roundRect(256 - half, 8, half * 2, 112, 56);
    ctx.fillStyle = "#071c34";
    ctx.fill();
    ctx.strokeStyle = "#ffe09a";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = "#fff3cd";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 66, 406);
    labelMap.needsUpdate = true;
    group.visible = true;
    start = performance.now();
    update(start);
  }
  function update(now: number) {
    if (!group.visible) return;
    const ms = Math.max(0, now - start);
    if (ms >= 2000) return clear();
    const frame = reduced ? steps : Math.min(steps, (ms * steps) / 1150);
    const k = Math.min(steps - 1, Math.floor(frame));
    mesh.position.lerpVectors(
      path.positions[k],
      path.positions[k + 1],
      frame - k,
    );
    mesh.quaternion.slerpQuaternions(
      path.rotations[k],
      path.rotations[k + 1],
      frame - k,
    );
    const alpha = reduced
      ? 1
      : THREE.MathUtils.smoothstep(ms, 0, 80) *
        (1 - THREE.MathUtils.smoothstep(ms, 1770, 2000));
    mesh.material.uniforms.opacity.value = alpha;
    shadow.position.set(mesh.position.x, 0, mesh.position.z);
    const uniforms = shadow.material.uniforms;
    uniforms.basis.value.setFromMatrix4(
      basis.makeRotationFromQuaternion(mesh.quaternion),
    );
    uniforms.height.value = mesh.position.y;
    uniforms.opacity.value = alpha;
    // Keep the caption legible and directly below the die when orbiting.
    const width = THREE.MathUtils.clamp(
      (camera.view?.width ?? 390) * 0.325,
      111,
      148,
    );
    const labelUnits =
      (width * (camera.right - camera.left)) /
      (camera.view?.width ?? 390) /
      camera.zoom /
      group.scale.x;
    below
      .set(0, -1, 0)
      .applyQuaternion(camera.quaternion)
      .applyAxisAngle(up, -group.rotation.y);
    badge.position
      .copy(mesh.position)
      .addScaledVector(below, 0.85 + labelUnits * 0.14);
    badge.scale.set(labelUnits, labelUnits / 4, 1);
    badge.material.opacity =
      alpha * (reduced ? 1 : THREE.MathUtils.smoothstep(ms, 1000, 1160));
  }
  function dispose() {
    scene.remove(group);
    body.dispose();
    permit.dispose();
    mesh.material.dispose();
    shadow.geometry.dispose();
    shadow.material.dispose();
    labelMap.dispose();
    badge.material.dispose();
  }
  return { roll, update, clear, dispose };
}
