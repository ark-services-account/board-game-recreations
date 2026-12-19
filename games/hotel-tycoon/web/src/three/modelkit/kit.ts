/**
 * Shared low-level helpers for the Hotel Tycoon model library (Agent M).
 *
 * Everything here is deterministic and cached: geometries, materials and textures are
 * memoised by key so repeated models (four airplanes per game state, dice, cards) share
 * GPU resources. No randomness without an explicit seed.
 */

import * as THREE from "three";

/* ------------------------------------------------------------------ *
 * Deterministic pseudo-randomness (seeded only; never Math.random()).
 * ------------------------------------------------------------------ */

export function hashString(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ *
 * Material cache.
 * ------------------------------------------------------------------ */

export interface MatOptions {
  transparent?: boolean;
  opacity?: number;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture | null;
  side?: THREE.Side;
  emissive?: string;
  emissiveIntensity?: number;
  flatShading?: boolean;
}

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

export function mat(color: string, options: MatOptions = {}): THREE.MeshStandardMaterial {
  // Texture maps are referenced by uuid in the cache key (JSON.stringify would recurse
  // into THREE.Texture.toJSON and warn on stub canvases).
  const key = JSON.stringify([
    color,
    options.transparent ?? false,
    options.opacity ?? 1,
    options.roughness ?? 0.62,
    options.metalness ?? 0.04,
    options.map ? options.map.uuid : null,
    options.side ?? 0,
    options.emissive ?? null,
    options.emissiveIntensity ?? null,
    options.flatShading ?? false,
  ]);
  const hit = materialCache.get(key);
  if (hit) return hit;
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: options.roughness ?? 0.62,
    metalness: options.metalness ?? 0.04,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    flatShading: options.flatShading ?? false,
  });
  if (options.map) material.map = options.map;
  if (options.emissive) {
    material.emissive = new THREE.Color(options.emissive);
    material.emissiveIntensity = options.emissiveIntensity ?? 1;
  }
  materialCache.set(key, material);
  return material;
}

/* ------------------------------------------------------------------ *
 * Geometry cache. Low segment counts everywhere to stay under ~5k tris/model.
 * ------------------------------------------------------------------ */

const geometryCache = new Map<string, THREE.BufferGeometry>();

function cached<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  const hit = geometryCache.get(key);
  if (hit) return hit as T;
  const geo = make();
  geometryCache.set(key, geo);
  return geo;
}

export function boxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
  return cached(`box:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
}

/**
 * Rounded-edge box built from a segmented BoxGeometry whose vertices are pushed out
 * along (vertex - clampedInnerPoint), the same positional transform three's addon uses.
 * The transform depends only on position so duplicated seam vertices land identically.
 */
export function roundedBoxGeo(
  w: number,
  h: number,
  d: number,
  radius: number,
  segments = 4,
): THREE.BufferGeometry {
  return cached(`rbox:${w}:${h}:${d}:${radius}:${segments}`, () => {
    const r = Math.min(radius, Math.min(w, h, d) / 2 - 1e-6);
    const geo = new THREE.BoxGeometry(w, h, d, segments, segments, segments);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const hx = w / 2 - r;
    const hy = h / 2 - r;
    const hz = d / 2 - r;
    const v = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i);
      c.set(
        Math.min(Math.max(v.x, -hx), hx),
        Math.min(Math.max(v.y, -hy), hy),
        Math.min(Math.max(v.z, -hz), hz),
      );
      const dx = v.x - c.x;
      const dy = v.y - c.y;
      const dz = v.z - c.z;
      const len = Math.hypot(dx, dy, dz);
      if (len > 1e-9) {
        pos.setXYZ(i, c.x + (dx / len) * r, c.y + (dy / len) * r, c.z + (dz / len) * r);
      } else {
        // Vertex already on the inner box face centre line: leave it.
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  });
}

export function cylGeo(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 12,
  openEnded = false,
  thetaStart = 0,
  thetaLength = Math.PI * 2,
): THREE.CylinderGeometry {
  return cached(
    `cyl:${radiusTop}:${radiusBottom}:${height}:${radialSegments}:${openEnded}:${thetaStart.toFixed(3)}:${thetaLength.toFixed(3)}`,
    () => new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments, 1, openEnded, thetaStart, thetaLength),
  );
}

export function coneGeo(radius: number, height: number, radialSegments = 8): THREE.ConeGeometry {
  return cached(`cone:${radius}:${height}:${radialSegments}`, () => new THREE.ConeGeometry(radius, height, radialSegments));
}

export function sphereGeo(
  radius: number,
  widthSegments = 12,
  heightSegments = 8,
  phiStart = 0,
  phiLength = Math.PI * 2,
  thetaStart = 0,
  thetaLength = Math.PI,
): THREE.SphereGeometry {
  return cached(
    `sph:${radius}:${widthSegments}:${heightSegments}:${phiStart.toFixed(3)}:${phiLength.toFixed(3)}:${thetaStart.toFixed(3)}:${thetaLength.toFixed(3)}`,
    () => new THREE.SphereGeometry(radius, widthSegments, heightSegments, phiStart, phiLength, thetaStart, thetaLength),
  );
}

export function capsuleGeo(radius: number, length: number, capSegments = 6, radialSegments = 12): THREE.CapsuleGeometry {
  return cached(`cap:${radius}:${length}:${capSegments}:${radialSegments}`, () => new THREE.CapsuleGeometry(radius, length, capSegments, radialSegments));
}

export function planeGeo(w: number, h: number): THREE.PlaneGeometry {
  return cached(`plane:${w}:${h}`, () => new THREE.PlaneGeometry(w, h));
}

/* ------------------------------------------------------------------ *
 * Mesh helpers.
 * ------------------------------------------------------------------ */

export interface PutOptions {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  name?: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export function put(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  opts: PutOptions = {},
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
  if (opts.name) mesh.name = opts.name;
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  parent.add(mesh);
  return mesh;
}

/** Tag a root group so the scene controller can identify and swap models. */
export function tagRoot(
  root: THREE.Group,
  kind: string,
  extra: Record<string, unknown> = {},
): THREE.Group {
  Object.assign(root.userData, extra);
  const id = root.userData.id !== undefined && root.userData.id !== null ? String(root.userData.id) : "default";
  root.name = `${kind}:${id}`;
  root.userData.kind = kind;
  return root;
}

/** Flat rounded plinth used as every hotel's base sheet (photos H01-H08). */
export function basePlinth(parent: THREE.Object3D, color: string, w: number, d: number): THREE.Mesh {
  const geo = roundedBoxGeo(w, 0.09, d, 0.045, 2);
  return put(parent, geo, mat(color, { roughness: 0.8 }), { y: 0.045, name: "base" });
}