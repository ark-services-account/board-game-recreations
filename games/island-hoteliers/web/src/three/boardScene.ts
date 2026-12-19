/** Island Hoteliers tabletop: the procedurally painted island board and its pieces. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { GameEvent, GameState } from "@island-hoteliers/engine";
import type { HotelId } from "@island-hoteliers/game-data";
import { makeParcels, turnPointer } from "./scene/parcels";
import { makePaper, type PaperTray } from "./scene/paper";
import { arrival } from "./scene/arrival";
import { makeLivingBoard, TRACK_Y } from "./scene/living";
import { beatMs } from "@island-hoteliers/engine";
import { createDice } from "./dice";
import {
  HOTEL_IDS,
  PLAYER_COLORS,
  BUILDING_COUNTS,
} from "@island-hoteliers/game-data";
import {
  createAirplane,
  createBanknoteStack,
  createEntranceMarker,
  createHotelModel,
  createLandmark,
} from "./models";
import { boardSurface, namePlates } from "./scene/boardTexture";
import {
  BOARD_THICKNESS,
  LANDMARK_ANCHORS,
  PLOT_SPOTS,
  SPACE_POSES,
  VIEW_SPOTS,
  TABLE_Y,
  crossingMidpoint,
  spacePosition,
} from "./scene/layout";

// ---------------------------------------------------------------------------
// Contract surface
// ---------------------------------------------------------------------------

export interface SceneCallbacks {
  onPlayerClick?(seatId: string): void;
  onMoneyClick?(denomination: number): void;
  onSpaceClick?(index: number): void;
  onDeedClick?(hotelId: HotelId): void;
}

export interface GameSceneHandle {
  setSelection(
    selected: HotelId | null,
    eligible?: HotelId[],
    spaces?: number[],
    target?: number | null,
  ): void;
  previewBuild(id: HotelId | null, count: number): void;
  setTray(mode: PaperTray): void;
  resetView(): void;
  depart(): number;
  focus(site: HotelId | "harbour" | "lagoon"): void;
  setInsets(top: number, bottom: number): void;
  applyState(state: GameState): void;
  playEvents(events: GameEvent[]): void;
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Constants and scratch state (no per-frame allocations in the render loop)
// ---------------------------------------------------------------------------

const EVENT_MS = 580;

/** Scratch objects reused every frame / animation tick. */
const scratchVec = new THREE.Vector3();

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function money(n: number): string {
  return `$${n.toLocaleString("en-US")}`;
}

// Small utilities
// ---------------------------------------------------------------------------

function makeTextSprite(text: string, color: string, bg: string): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  const r = 28;
  g.beginPath();
  g.moveTo(r, 0);
  g.arcTo(256, 0, 256, 128, r);
  g.arcTo(256, 128, 0, 128, r);
  g.arcTo(0, 128, 0, 0, r);
  g.arcTo(0, 0, 256, 0, r);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.85)";
  g.lineWidth = 6;
  g.stroke();
  g.fillStyle = color;
  g.font = "bold 46px Arial";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 128, 66, 231);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
  );
  sprite.scale.set(3.2, 1.6, 1);
  return sprite;
}

function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    const kill = (m: THREE.Material) => {
      const record = m as unknown as Record<string, unknown>;
      for (const key of Object.keys(record)) {
        const value = record[key];
        if (
          value &&
          typeof value === "object" &&
          (value as THREE.Texture).isTexture
        ) {
          (value as THREE.Texture).dispose();
        }
      }
      m.dispose();
    };
    if (Array.isArray(mat)) mat.forEach(kill);
    else if (mat) kill(mat);
  });
}

function setShadow(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

// ---------------------------------------------------------------------------
// Scene factory
// ---------------------------------------------------------------------------

export function createGameScene(
  container: HTMLElement,
  cb: SceneCallbacks,
): GameSceneHandle {
  // --- renderer ------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || 960, container.clientHeight || 540);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  container.appendChild(renderer.domElement);

  // --- scene / camera / controls -------------------------------------------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#072c32");

  const camera = new THREE.OrthographicCamera(-20, 20, 20, -20, 0.1, 220);
  scene.add(camera);
  camera.position.set(0, 58, 31);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minZoom = 0.65;
  controls.maxZoom = 4;
  controls.zoomToCursor = true;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = 1.25; // stay above the table plane
  controls.update();
  controls.saveState();
  controls.touches.ONE = THREE.TOUCH.ROTATE;
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  controls.screenSpacePanning = false;
  controls.minZoom = 0.72;
  const clouds = arrival(container, camera);
  let travel: ((now: number) => void) | null = null;
  function focus(site: HotelId | "harbour" | "lagoon") {
    clouds.finish();
    setTray(null);
    const [x, z] =
      site === "harbour" || site === "lagoon" ? VIEW_SPOTS[site] : PLOT_SPOTS[site];
    const dest = new THREE.Vector3(x, 0.6, z),
      start = performance.now();
    const initial = controls.target.clone(),
      eye = camera.position.clone(),
      zoom = camera.zoom;
    const end = dest
      .clone()
      .add(
        site === "harbour"
          ? new THREE.Vector3(10, 40, 46)
          : new THREE.Vector3(15, 34, 53),
      );
    travel = (now) => {
      const k = matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 1
        : THREE.MathUtils.smoothstep(now - start, 0, 780);
      controls.target.lerpVectors(initial, dest, k);
      camera.position.lerpVectors(eye, end, k);
      camera.zoom = THREE.MathUtils.lerp(
        zoom,
        site === "harbour" || site === "lagoon" ? 2.6 : 2.72,
        k,
      );
      camera.updateProjectionMatrix();
      if (k === 1) travel = null;
    };
  }
  const resetView = () => {
    travel = null;
    clouds.finish();
    controls.reset();
    controls.update();
  };

  // --- lighting -------------------------------------------------------------
  scene.add(new THREE.HemisphereLight(0xfff9ee, 0x9eb5cc, 1.5));

  const key = new THREE.DirectionalLight(0xfff6e6, 1.72);
  key.position.set(-12, 30, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -22;
  key.shadow.camera.right = 22;
  key.shadow.camera.top = 22;
  key.shadow.camera.bottom = -22;
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 90;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xafc8ff, 0.32);
  fill.position.set(-18, 20, -12);
  scene.add(fill);

  // --- table ----------------------------------------------------------------
  const tableCanvas = document.createElement("canvas");
  tableCanvas.width = 512;
  tableCanvas.height = 512;
  {
    const g = tableCanvas.getContext("2d")!;
    // Tile a fine, low-contrast felt grain without a visible repeat seam.
    const felt = g.createImageData(512, 512);
    let seed = 9001;
    for (let i = 0; i < felt.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = (seed >>> 24) / 12 - 10;
      felt.data[i] = 12 + grain;
      felt.data[i + 1] = 88 + grain;
      felt.data[i + 2] = 91 + grain;
      felt.data[i + 3] = 255;
    }
    g.putImageData(felt, 0, 0);
    g.globalAlpha = 1;
  }
  const tableTex = new THREE.CanvasTexture(tableCanvas);
  tableTex.colorSpace = THREE.SRGBColorSpace;
  tableTex.wrapS = tableTex.wrapT = THREE.RepeatWrapping;
  tableTex.repeat.set(16, 16);
  const tableMat = new THREE.MeshLambertMaterial({ map: tableTex });
  const viewportPx = new THREE.Vector2();
  tableMat.onBeforeCompile = (shader) => {
    shader.uniforms.viewportPx = { value: viewportPx };
    shader.fragmentShader =
      "uniform vec2 viewportPx;\n" +
      shader.fragmentShader.replace(
        "#include <dithering_fragment>",
        `
      #include <dithering_fragment>
      vec2 edge=gl_FragCoord.xy/viewportPx-.5;
      gl_FragColor.rgb *= 1.-.47*smoothstep(.05,.50,dot(edge,edge));
    `,
      );
  };
  const tableGeo = new THREE.PlaneGeometry(260, 260);
  const table = new THREE.Mesh(tableGeo, tableMat);
  table.rotation.x = -Math.PI / 2;
  table.position.y = TABLE_Y;
  table.receiveShadow = true;
  scene.add(table);

  // --- board slab -----------------------------------------------------------
  const face = boardSurface(renderer);
  scene.add(face);
  const living = makeLivingBoard(face.material.map!);
  scene.add(living.root);
  scene.add(namePlates());
  const sideMat = new THREE.MeshLambertMaterial({ color: "#191821" });
  const boardGeo = new THREE.BoxGeometry(30, BOARD_THICKNESS, 30);
  const board = new THREE.Mesh(boardGeo, sideMat);
  board.position.y = TABLE_Y + BOARD_THICKNESS / 2 - 0.008;
  board.receiveShadow = true;
  board.castShadow = true;
  scene.add(board);

  // --- invisible click proxies for the 30 spaces ------------------------------
  const hitGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.25, 12);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const spaceMeshes: THREE.Object3D[] = [];
  SPACE_POSES.forEach((pose) => {
    const mesh = new THREE.Mesh(hitGeo, hitMat);
    mesh.position.set(pose.position.x, 0.3, pose.position.z);
    mesh.userData.spaceIndex = pose.index;
    scene.add(mesh);
    spaceMeshes.push(mesh);
  });

  // --- turn indicator ----------------------------------------------------------
  const ringGeo = new THREE.TorusGeometry(0.95, 0.1, 10, 40);
  const ringMat = new THREE.MeshBasicMaterial({
    color: "#ffe27a",
    transparent: true,
    opacity: 0.85,
  });
  const turnRing = new THREE.Mesh(ringGeo, ringMat);
  turnRing.rotation.x = -Math.PI / 2;
  turnRing.visible = false;
  scene.add(turnRing);

  // ---------------------------------------------------------------------------
  // Piece pools (rebuilt only when applyState sees a change)
  // ---------------------------------------------------------------------------

  interface PlotEntry {
    hotelId: HotelId;
    group: THREE.Group;
    signature: string;
  }
  const plotEntries: PlotEntry[] = [];
  const plotRoot = new THREE.Group();
  plotRoot.name = "plots";
  scene.add(plotRoot);

  interface EntranceEntry {
    key: string;
    group: THREE.Group;
  }
  const entranceEntries: EntranceEntry[] = [];
  const entranceRoot = new THREE.Group();
  entranceRoot.name = "entrances";
  scene.add(entranceRoot);

  interface PlaneEntry {
    seatId: string;
    colorHex: string;
    group: THREE.Group;
    marker: THREE.Sprite | null;
  }
  const planeEntries: PlaneEntry[] = [];
  const planeRoot = new THREE.Group();
  planeRoot.name = "planes";
  scene.add(planeRoot);

  // Landmarks: the ferry terminal beside the payday gate, the signal mast by the signal gate.
  const ferryModel = createLandmark("ferry_terminal");
  function fitModel(
    obj: THREE.Object3D,
    width: number,
    depth: number,
    height: number,
  ) {
    const size = new THREE.Box3()
      .setFromObject(obj)
      .getSize(new THREE.Vector3());
    obj.scale.set(width / size.x, height / size.y, depth / size.z);
  }
  fitModel(ferryModel, 2.6, 1.7, 1.5);
  ferryModel.rotation.y = 0.12;
  ferryModel.position.set(
    LANDMARK_ANCHORS.ferry.x,
    0,
    LANDMARK_ANCHORS.ferry.z,
  );
  setShadow(ferryModel);
  scene.add(ferryModel);
  const mastModel = createLandmark("signal_mast");
  fitModel(mastModel, 1.3, 1.3, 3.6);
  mastModel.rotation.y = -0.4;
  mastModel.position.set(
    LANDMARK_ANCHORS.mast.x,
    0,
    LANDMARK_ANCHORS.mast.z,
  );
  setShadow(mastModel);
  scene.add(mastModel);

  // ---------------------------------------------------------------------------
  // Registered parcels, paper accessories and the active selection.
  const parcels = makeParcels(scene);
  const paper = makePaper(scene);
  const dice = createDice(camera);
  let selected: HotelId | null = null;
  let eligible: HotelId[] = [];
  let offeredSpaces: number[] | undefined;
  let pickedSpace: number | null = null;
  function setSelection(
    id: HotelId | null,
    hotels: HotelId[] = [],
    spaces?: number[],
    target?: number | null,
  ) {
    pickedSpace = target ?? null;
    selected = id;
    eligible = hotels;
    offeredSpaces = spaces;
    parcels.sync(latest, selected, eligible);
    if (latest) showChoices(latest);
  }

  // Animation queue for dice, flights and payments
  // ---------------------------------------------------------------------------

  interface QueuedEvent {
    event: GameEvent;
  }
  const queue: QueuedEvent[] = [];
  let activeStart = -1;

  interface Animator {
    t0: number;
    dur: number;
    apply: (k: number) => void;
  }
  const animators: Animator[] = [];

  interface Floater {
    sprite: THREE.Sprite;
    born: number;
    life: number;
    from?: THREE.Vector3;
    to?: THREE.Vector3;
  }
  const floaters: Floater[] = [];

  function addFloater(
    text: string,
    color: string,
    bg: string,
    at: THREE.Vector3,
    travelTo?: THREE.Vector3,
  ): void {
    const sprite = makeTextSprite(text, color, bg);
    sprite.position.copy(at);
    sprite.position.y += 1.4;
    scene.add(sprite);
    floaters.push({
      sprite,
      born: performance.now() / 1000,
      life: travelTo ? 2.2 : 1.6,
      from: at.clone(),
      to: travelTo ? travelTo.clone() : undefined,
    });
  }

  function flyPlane(seatId: string, path: number[], to: number, dur: number) {
    const entry = planeEntries.find((p) => p.seatId === seatId);
    if (!entry || !path.length) {
      moving.delete(seatId);
      return;
    }
    const route = [
      spacePosition((path[0] + 29) % 30),
      ...path.map(spacePosition),
    ];
    if (path[path.length - 1] !== to) route.push(spacePosition(to));
    const curve = new THREE.CatmullRomCurve3(route);
    const jet = entry.group;
    const height = Math.min(5.4, 1.9 + path.length * 0.6);
    const a = new THREE.Vector3(),
      b = new THREE.Vector3();
    const pose = SPACE_POSES[to];
    const heading = Math.atan2(-pose.tangent.x, -pose.tangent.y);
    animators.push({
      t0: performance.now(),
      dur,
      apply(k) {
        const t = k * k * (3 - 2 * k);
        curve.getPointAt(t, jet.position);
        curve.getTangentAt(t, a);
        curve.getTangentAt(Math.min(1, t + 0.14), b);
        const lift = Math.sin(Math.PI * t);
        jet.position.y = TRACK_Y + 0.02 + height * lift;
        const yaw = Math.atan2(-a.x, -a.z);
        const settle = THREE.MathUtils.smoothstep(k, 0.76, 1);
        const bank = THREE.MathUtils.clamp(
          (a.x * b.z - a.z * b.x) * 1.45,
          -0.67,
          0.67,
        );
        jet.rotation.set(
          Math.sin(2 * Math.PI * k) * 0.31,
          yaw +
            settle *
              Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)),
          bank * lift,
          "YXZ",
        );
        jet.scale.setScalar(1.35 + 0.54 * lift);
        if (k === 1) {
          moving.delete(seatId);
          jet.rotation.set(0, heading, 0, "YXZ");
        }
      },
    });
  }

  // --- plot / entrance pops -----------------------------------------------------

  // Preview only the proposed stages. Shared geometry and textures remain cached
  // for the committed model, while preview materials belong to this group.
  const preview = new THREE.Group();
  scene.add(preview);
  const ghost = new THREE.MeshStandardMaterial({
    color: "#ffe9a6",
    emissive: "#804900",
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  function previewBuild(id: HotelId | null, count: number) {
    preview.clear();
    if (!id || !latest || count < 1) return;
    const current = latest.plots[id].buildings;
    const model = createHotelModel(
      id,
      current + count,
      current === BUILDING_COUNTS[id],
    );
    for (const g of model.children.slice(current)) {
      g.traverse((m) => {
        if (m instanceof THREE.Mesh) m.material = ghost;
      });
      preview.add(g);
    }
  }
  function popPlot(hotelId: HotelId, caption?: string, stage?: number): void {
    const entry = plotEntries.find((p) => p.hotelId === hotelId);
    if (caption)
      addFloater(
        caption,
        "#8a1020",
        "#ffe3e3",
        new THREE.Vector3(PLOT_SPOTS[hotelId][0], 0.3, PLOT_SPOTS[hotelId][1]),
      );
    if (!entry) return;
    const g =
      stage === undefined
        ? entry.group
        : entry.group.getObjectByName(hotelId + "-" + (stage - 1));
    if (!g) return;
    const initial = g.scale.y;
    g.scale.y = initial * 0.15;
    animators.push({
      t0: performance.now(),
      dur: EVENT_MS * 0.86,
      apply: (k) => {
        g.scale.y =
          initial *
          (0.15 +
            0.85 * easeInOut(k) +
            0.13 * Math.sin(k * Math.PI * 3) * Math.sin(k * Math.PI));
      },
    });
  }

  // ---------------------------------------------------------------------------
  // applyState
  // ---------------------------------------------------------------------------

  function syncPlots(state: GameState): void {
    for (const hotelId of HOTEL_IDS) {
      const plot = state.plots[hotelId];
      if (!plot) continue;
      const signature = `${plot.ownerSeatId ?? "-"}|${plot.buildings}|${plot.facility ? 1 : 0}`;
      const existing = plotEntries.find((p) => p.hotelId === hotelId);
      if (existing && existing.signature === signature) continue;
      if (existing) {
        plotRoot.remove(existing.group);
        disposeObject(existing.group);
        const idx = plotEntries.indexOf(existing);
        plotEntries.splice(idx, 1);
      }
      // Unowned land keeps its painted footprint only; an owner stages the model.
      if (!plot.ownerSeatId) continue;
      const group = createHotelModel(hotelId, plot.buildings, plot.facility);
      const [x, z] = PLOT_SPOTS[hotelId];
      const owner = state.seats.find((seat) => seat.id === plot.ownerSeatId);
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.37, 0.4, 0.18, 24),
        new THREE.MeshStandardMaterial({ color: owner?.color ?? "#fff" }),
      );
      pin.position.set(x, 0.16, z);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.39, 0.045, 6, 24),
        new THREE.MeshStandardMaterial({ color: "#fff9db" }),
      );
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = 0.08;
      pin.add(rim);
      group.add(pin);
      group.traverse((obj) => {
        obj.userData.deedHotelId = hotelId;
      });
      setShadow(group);
      plotRoot.add(group);
      plotEntries.push({ hotelId, group, signature });
    }
  }

  function syncEntrances(state: GameState): void {
    const indices = Object.keys(state.entrances).map(Number);
    // drop markers no longer present
    for (let i = entranceEntries.length - 1; i >= 0; i--) {
      const e = entranceEntries[i];
      const spaceIndex = Number(e.key.split("|")[1]);
      if (
        !indices.includes(spaceIndex) ||
        e.key !== state.entrances[spaceIndex].hotelId + "|" + spaceIndex
      ) {
        entranceRoot.remove(e.group);
        disposeObject(e.group);
        entranceEntries.splice(i, 1);
      }
    }
    for (const spaceIndex of indices) {
      const marker = state.entrances[spaceIndex];
      if (!marker) continue;
      if (
        entranceEntries.some((e) => Number(e.key.split("|")[1]) === spaceIndex)
      )
        continue;
      // If an event-driven drop-in is still on this exact space, adopt it instead of
      // stacking a second identical marker (avoids z-fighting during the animation).
      let group: THREE.Group;
      if (tempEntrance && tempEntranceSpace === spaceIndex) {
        group = tempEntrance;
        tempEntrance = null;
      } else {
        group = createEntranceMarker(marker.hotelId);
        placeEntrance(group, marker.hotelId, spaceIndex);
      }
      setShadow(group);
      entranceRoot.add(group);
      entranceEntries.push({ key: `${marker.hotelId}|${spaceIndex}`, group });
    }
  }

  /** Entrance markers sit beside the owning plot's land and its arrow points at that land. */
  function placeEntrance(
    group: THREE.Group,
    hotelId: HotelId,
    spaceIndex: number,
  ): void {
    const pose = SPACE_POSES[((spaceIndex % 30) + 30) % 30];
    // Winding is clockwise. Inner estates lie to the right as planes travel.
    const side = ["lagoon_huts", "mango_grove", "ember_lodge"].includes(hotelId) ? -1 : 1;
    const dirX = side * pose.outward.x,
      dirZ = side * pose.outward.y;
    group.position.set(
      pose.position.x + dirX * 1.36,
      0.03,
      pose.position.z + dirZ * 1.36,
    );
    group.scale.setScalar(1.55);
    // +Y on the relief's XY shape becomes -Z after laying it flat.
    group.rotation.y = Math.atan2(-dirX, -dirZ);
  }

  function syncPlanes(state: GameState): void {
    for (let i = planeEntries.length - 1; i >= 0; i--) {
      const entry = planeEntries[i];
      const seat = state.seats.find((s) => s.id === entry.seatId);
      if (!seat) {
        planeRoot.remove(entry.group);
        disposeObject(entry.group);
        if (entry.marker) disposeObject(entry.marker);
        planeEntries.splice(i, 1);
      }
    }

    state.seats.forEach((seat, seatIndex) => {
      const player = state.players.find((p) => p.seatId === seat.id);
      if (!player) return;
      const colorHex =
        seat.color || PLAYER_COLORS[seatIndex % PLAYER_COLORS.length];
      let entry = planeEntries.find((p) => p.seatId === seat.id);
      if (!entry) {
        const group = createAirplane(colorHex);
        setShadow(group);
        group.traverse((object) => (object.userData.seatId = seat.id));
        planeRoot.add(group);
        entry = { seatId: seat.id, colorHex, group, marker: null };
        planeEntries.push(entry);
      }
      if (player.eliminated) {
        entry.group.visible = false;
        if (entry.marker) entry.marker.visible = false;
        return;
      }
      entry.group.visible = true;
      const pose = SPACE_POSES[((player.position % 30) + 30) % 30];
      const n = state.players.filter(
        (p) => p.position === player.position && !p.eliminated,
      );
      const i = n.indexOf(player);
      const lateral = n.length > 1 ? ((i % 2) - 0.5) * 1.35 : 0;
      const lane =
        n.length > 2
          ? (Math.floor(i / 2) - (Math.ceil(n.length / 2) - 1) / 2) * 1.17
          : 0;
      if (!moving.has(seat.id)) {
        entry.group.position.set(
          pose.position.x + pose.tangent.x * lane + pose.outward.x * lateral,
          TRACK_Y + 0.02,
          pose.position.z + pose.tangent.y * lane + pose.outward.y * lateral,
        );
        entry.group.rotation.y = Math.atan2(-pose.tangent.x, -pose.tangent.y);
      }
      entry.group.scale.setScalar(n.length > 1 ? 1 : 1.35);
    });

    // turn highlight on the current player's airplane
    const currentSeatId = state.currentSeatId;
    let highlighted: PlaneEntry | undefined;
    for (const entry of planeEntries) {
      const active = entry.seatId === currentSeatId && entry.group.visible;
      if (active) highlighted = entry;
      if (!entry.marker) continue;
      entry.marker.visible = active;
    }
    if (highlighted) {
      turnRing.visible = true;
      ringMat.color.set(highlighted.colorHex);
      turnRing.position.set(
        highlighted.group.position.x,
        TRACK_Y + 0.08,
        highlighted.group.position.z,
      );
      if (!highlighted.marker) {
        const sprite = turnPointer(highlighted.colorHex);
        highlighted.marker = sprite;
        scene.add(sprite);
      }
      highlighted.marker.visible = true;
    } else {
      turnRing.visible = false;
    }
  }

  const choices = new Map<number, THREE.Sprite>();
  function numberMarker(i: number, chosen: boolean) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const pen = canvas.getContext("2d")!;
    pen.beginPath();
    pen.arc(64, 64, 57, 0, 2 * Math.PI);
    pen.fillStyle = chosen ? "#053d6b" : "#ffda50";
    pen.fill();
    pen.strokeStyle = chosen ? "white" : "#193a45";
    pen.lineWidth = 7;
    pen.stroke();
    pen.font = "900 72px Nunito,Arial";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillStyle = chosen ? "white" : "#10293c";
    pen.fillText(String(i), 64, 68, 93);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    m.userData.chosen = chosen;
    return m;
  }
  function showChoices(state: GameState) {
    const pending = state.pending;
    const allowed =
      offeredSpaces ??
      (pending?.kind === "place_entrance" ? pending.legalSpaces : []);
    for (const marker of choices.values()) marker.visible = false;
    for (const index of allowed) {
      let marker = choices.get(index);
      const chosen = index === pickedSpace;
      if (!marker || marker.userData.chosen !== chosen) {
        if (marker) {
          scene.remove(marker);
          marker.material.map?.dispose();
          marker.material.dispose();
        }
        marker = numberMarker(index, chosen);
        marker.scale.setScalar(2.3);
        marker.userData.spaceIndex = index;
        marker.position.copy(spacePosition(index)).setY(0.55);
        marker.renderOrder = 5;
        choices.set(index, marker);
        scene.add(marker);
      }
      marker.visible = true;
    }
  }

  let latest: GameState | undefined;
  function applyState(state: GameState): void {
    latest = state;
    if (disposed) return;
    parcels.sync(state, selected, eligible);
    showChoices(state);
    syncPlots(state);
    syncEntrances(state);
    syncPlanes(state);
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // playEvents
  // ---------------------------------------------------------------------------

  function runEvent(event: GameEvent): void {
    switch (event.kind) {
      case "dice_rolled":
        dice.roll(event);
        break;
      case "piece_moved":
        flyPlane(event.seatId, event.path, event.to, beatMs(event));
        break;
      case "bank_paid": {
        const payer = planeEntries.find((p) => p.seatId === event.seatId);
        const at = payer?.group.position.clone() ?? spacePosition(7);
        addFloater(`-${money(event.amount)}`, "#8a1020", "#ffe3e3", at);
        const stack = createBanknoteStack();
        stack.position.set(at.x, 1.1, at.z);
        setShadow(stack);
        scene.add(stack);
        animators.push({
          t0: performance.now(),
          dur: EVENT_MS * 2.5,
          apply: (k) => {
            stack.scale.setScalar(Math.max(0.001, 3 * (1 - k)));
            stack.position.y = 1.1 + 2 * k;
            if (k >= 1 && stack.parent) {
              stack.parent.remove(stack);
              disposeObject(stack);
            }
          },
        });
        break;
      }
      case "crossing": {
        const mid = crossingMidpoint(
          event.landmark === "red" ? 6 : 24,
          event.landmark === "red" ? 7 : 25,
        );
        const at = new THREE.Vector3(mid.x, 0, mid.z);
        if (event.landmark === "red") {
          if (event.amount)
            addFloater(`+${money(event.amount)}`, "#1d7a2f", "#eaffea", at);
        } else addFloater("ENTRANCES", "#2c3300", "#ffe25a", at);
        break;
      }
      case "stay_bill": {
        const payer = planeEntries.find((p) => p.seatId === event.payerSeatId);
        const owner = planeEntries.find((p) => p.seatId === event.ownerSeatId);
        const from = (
          payer ? payer.group.position : new THREE.Vector3()
        ).clone();
        from.y = 0.6;
        const to = (owner ? owner.group.position : from).clone();
        to.y = 0.6;
        addFloater(
          `-${money(event.amount)} x${event.nights}n`,
          "#8a1020",
          "#ffe3e3",
          from,
          to,
        );
        break;
      }
      case "land_bought":
        popPlot(event.hotelId);
        break;
      case "facility_added":
        popPlot(event.hotelId, "Facility", BUILDING_COUNTS[event.hotelId] + 1);
        break;
      case "repurchase":
        popPlot(event.hotelId, `-${money(event.price)}`);
        break;
      case "building_added":
        popPlot(
          event.hotelId,
          event.free
            ? queue[0]?.event.kind === "building_added"
              ? undefined
              : "FREE"
            : event.doubled
              ? "×2"
              : undefined,
          event.stage,
        );
        break;
      case "entrance_placed":
        // Visual drop-in only; the authoritative marker appears via applyState/ syncEntrances.
        dropEntranceMarker(event.hotelId, event.spaceIndex, event.paid);
        break;
      default:
        break;
    }
  }

  function dropEntranceMarker(
    hotelId: HotelId,
    spaceIndex: number,
    paid: number,
  ): void {
    const existing = entranceEntries.find(
      (e) => e.key === hotelId + "|" + spaceIndex,
    );
    if (existing) {
      animators.push({
        t0: performance.now(),
        dur: 420,
        apply: (k) => {
          existing.group.position.y = 4.2 * (1 - easeInOut(k));
        },
      });
    } else placeEntranceTemporary(hotelId, spaceIndex);
    if (!paid)
      addFloater(
        "FREE",
        "#1d7a2f",
        "#eaffea",
        spacePosition(spaceIndex).setY(0.4),
      );
  }

  let tempEntrance: THREE.Group | null = null;
  let tempEntranceSpace = -1;
  let tempEntranceBorn = 0;
  function placeEntranceTemporary(hotelId: HotelId, spaceIndex: number): void {
    if (tempEntrance) {
      tempEntrance.parent?.remove(tempEntrance);
      disposeObject(tempEntrance);
    }
    tempEntranceBorn = performance.now();
    const group = createEntranceMarker(hotelId);
    setShadow(group);
    placeEntrance(group, hotelId, spaceIndex);
    group.position.y = 4.2;
    entranceRoot.add(group);
    tempEntrance = group;
    tempEntranceSpace = spaceIndex;
    animators.push({
      t0: performance.now(),
      dur: EVENT_MS * 0.7,
      apply: (k) => {
        group.position.y = 4.2 * (1 - easeInOut(k));
      },
    });
  }

  const moving = new Set<string>();
  function playEvents(events: GameEvent[]): void {
    if (disposed || events.length === 0) return;
    // A multi-building permit can emit one payment per floor. Show the
    // combined debit once. A hidden tab resumes at the latest snapshot.
    if (document.hidden) return;
    if (
      events.some((e) => e.kind === "piece_moved") &&
      (travel || camera.zoom > 1.5)
    )
      resetView();
    const payments = new Map<
      string,
      Extract<GameEvent, { kind: "bank_paid" }>
    >();
    for (const event of events) {
      if (event.kind === "bank_paid") {
        const payment = payments.get(event.seatId);
        if (payment) payment.amount += event.amount;
        else {
          const copy = { ...event };
          payments.set(event.seatId, copy);
          queue.push({ event: copy });
        }
        continue;
      }
      if (event.kind === "piece_moved" && event.path.length) {
        moving.add(event.seatId);
        const plane = planeEntries.find((p) => p.seatId === event.seatId);
        if (plane)
          plane.group.position
            .copy(spacePosition((event.path[0] + 29) % 30))
            .setY(TRACK_Y + 0.02);
      }
      queue.push({ event });
    }
  }

  // ---------------------------------------------------------------------------
  // Pointer interaction
  // ---------------------------------------------------------------------------

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  type Hit = {
    hotel?: HotelId;
    seat?: string;
    value?: number;
    space?: number;
    paper?: boolean;
  };
  const touches = new Set<number>();
  let downX = 0,
    downY = 0,
    drag = false;
  function onPointerDown(ev: PointerEvent) {
    travel = null;
    touches.add(ev.pointerId);
    if (touches.size === 1) {
      downX = ev.clientX;
      downY = ev.clientY;
      drag = false;
    } else drag = true;
  }
  function onCancel(ev: PointerEvent) {
    touches.delete(ev.pointerId);
    drag = true;
  }
  const projected = new THREE.Vector3();
  function tap(ev: PointerEvent): Hit {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return {};
    const x = ev.clientX - rect.left,
      y = ev.clientY - rect.top;
    pointerNdc.set((x / rect.width) * 2 - 1, 1 - (y / rect.height) * 2);
    raycaster.setFromCamera(pointerNdc, camera);
    // Prioritise the nearest numbered target even if a model overlaps it.
    let best = ev.pointerType === "mouse" ? 16 : 23;
    let space: number | undefined;
    for (const [i, indicator] of choices) {
      if (!indicator.visible) continue;
      projected.copy(indicator.position).project(camera);
      const d = Math.hypot(
        (projected.x + 1) * 0.5 * rect.width - x,
        (1 - projected.y) * 0.5 * rect.height - y,
      );
      if (d < best) {
        best = d;
        space = i;
      }
    }
    if (space !== undefined) return { space };
    const badge = parcels.hitBadge(camera, x, y, rect.width, rect.height);
    if (badge) return { hotel: badge };
    const hitPlane = raycaster
      .intersectObjects(planeRoot.children, true)
      .find((h) => h.object.parent?.visible);
    if (hitPlane && cb.onPlayerClick)
      return { seat: hitPlane.object.userData.seatId };
    const hotel = raycaster.intersectObjects(plotRoot.children, true)[0];
    if (hotel) return { hotel: hotel.object.userData.deedHotelId };
    const plot = raycaster.intersectObjects(parcels.hitAreas, false)[0];
    if (plot) return { hotel: plot.object.userData.deedHotelId };
    // Never send taps through the board to the tucked ends of the cards.
    const surface = raycaster.intersectObject(board, false)[0];
    if (!surface) {
      const piece = raycaster.intersectObjects(paper.targets, false)[0];
      if (piece)
        return {
          paper: true,
          hotel: piece.object.userData.deedHotelId,
          value: piece.object.userData.denomination,
        };
    }
    const pathHit = raycaster.intersectObjects(spaceMeshes, false)[0];
    return pathHit ? { space: pathHit.object.userData.spaceIndex } : {};
  }
  function onPointerMove(ev: PointerEvent) {
    if (
      touches.has(ev.pointerId) &&
      Math.hypot(ev.clientX - downX, ev.clientY - downY) > 8
    )
      drag = true;
    if (
      ev.buttons ||
      ev.type === "pointerleave" ||
      ev.pointerType !== "mouse"
    ) {
      paper.setHover(null);
      renderer.domElement.style.cursor = ev.buttons ? "grabbing" : "";
      return;
    }
    const hit = tap(ev);
    paper.setHover(hit.paper ? (hit.hotel ?? hit.value ?? null) : null);
    renderer.domElement.style.cursor = Object.keys(hit).length
      ? "pointer"
      : "grab";
  }
  function onPointerUp(ev: PointerEvent) {
    if (
      !touches.delete(ev.pointerId) ||
      drag ||
      ev.button !== 0 ||
      Math.hypot(ev.clientX - downX, ev.clientY - downY) > 8
    )
      return;
    const hit = tap(ev);
    if (hit.hotel) cb.onDeedClick?.(hit.hotel);
    else if (hit.seat) cb.onPlayerClick?.(hit.seat);
    else if (hit.value) cb.onMoneyClick?.(hit.value);
    else if (hit.space !== undefined) cb.onSpaceClick?.(hit.space);
  }
  renderer.domElement.addEventListener("pointercancel", onCancel);
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerleave", onPointerMove);

  // ---------------------------------------------------------------------------
  // Resize + frame loop
  // ---------------------------------------------------------------------------

  let topInset = 0,
    bottomInset = 0,
    opened: PaperTray = null;
  let targetEdge = 0,
    edge = 0;
  let width = 1,
    height = 1;
  function project() {
    const avail = Math.max(height * 0.28, height - topInset - bottomInset);
    // In the neutral view, the board occupies all but a narrow strip of felt.
    // Move its centre as the selected tray slides out, leaving HUD space clear.
    const worldPerPixel = Math.max(
      30.95 / width,
      (27.6 + Math.abs(edge)) / avail,
    );
    camera.left = (-width * worldPerPixel) / 2;
    camera.right = -camera.left;
    camera.top = (height * worldPerPixel) / 2;
    camera.bottom = -camera.top;
    const pan = (bottomInset - topInset) / 2 + edge / (worldPerPixel * 2);
    camera.setViewOffset(width, height, 0, pan, width, height);
    camera.updateProjectionMatrix();
  }
  function resize(): void {
    width = container.clientWidth || 960;
    height = container.clientHeight || 540;
    renderer.setSize(width, height);
    renderer.getDrawingBufferSize(viewportPx);
    project();
  }
  function setInsets(top: number, bottom: number) {
    topInset = top;
    bottomInset = bottom;
    project();
  }
  function setTray(mode: PaperTray) {
    if (opened === mode) return;
    opened = mode;
    if (mode) resetView();
    paper.setMode(mode);
    targetEdge = mode === "deeds" ? 4.58 : mode === "money" ? -3.25 : 0;
  }
  resize();
  function clearHiddenQueue() {
    if (!document.hidden) return;
    dice.clear();
    queue.length = 0;
    for (const a of animators) a.apply(1);
    animators.length = 0;
    moving.clear();
    if (latest) syncPlanes(latest);
  }
  document.addEventListener("visibilitychange", clearHiddenQueue);
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  window.addEventListener("resize", resize);

  let disposed = false;
  let rafId = 0;
  let prevTime = performance.now() / 1000;

  function stepQueue(now: number): void {
    if (now < activeStart) return;
    // Keep the visible roll and flight in sync with the decision prompt.
    while (queue.length) {
      const e = queue.shift()!.event;
      runEvent(e);
      if (e.kind === "dice_rolled" || e.kind === "piece_moved") {
        activeStart = now + beatMs(e);
        break;
      }
    }
  }

  function frame(): void {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    const nowMs = performance.now();
    const t = nowMs / 1000;
    const dt = Math.min(0.1, t - prevTime);
    prevTime = t;

    travel?.(nowMs);
    clouds.frame(nowMs);
    living.animate(t);
    stepQueue(nowMs);

    if (animators.length) renderer.shadowMap.needsUpdate = true;
    for (let i = animators.length - 1; i >= 0; i--) {
      const a = animators[i];
      const k = (nowMs - a.t0) / a.dur;
      if (k <= 0) continue;
      const clamped = Math.min(1, k);
      a.apply(clamped);
      if (clamped >= 1) animators.splice(i, 1);
    }

    if (edge !== targetEdge) {
      edge = THREE.MathUtils.lerp(edge, targetEdge, 1 - Math.exp(-dt * 10));
      if (Math.abs(targetEdge - edge) < 0.003) edge = targetEdge;
      project();
    }
    if (paper.frame(dt)) renderer.shadowMap.needsUpdate = true;
    const unit = (camera.right - camera.left) / width / camera.zoom;
    parcels.animate(t, unit);
    for (const m of choices.values())
      if (m.visible)
        m.scale.setScalar(
          Math.min(2.48, Math.max(1.22, unit * (m.userData.chosen ? 34 : 30))),
        );
    dice.update(nowMs);

    // floaters rise / travel / fade
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      const age = t - f.born;
      const k = age / f.life;
      if (k >= 1) {
        scene.remove(f.sprite);
        disposeObject(f.sprite);
        floaters.splice(i, 1);
        continue;
      }
      if (f.from && f.to) {
        const e = easeInOut(Math.min(1, k * 1.4));
        f.sprite.position.x = f.from.x + (f.to.x - f.from.x) * e;
        f.sprite.position.z = f.from.z + (f.to.z - f.from.z) * e;
        f.sprite.position.y = 1.2 + e * 2.6 + Math.sin(age * 3) * 0.08;
      } else {
        f.sprite.position.y += dt * 1.15;
      }
      (f.sprite.material as THREE.SpriteMaterial).opacity = 1 - k * k;
    }

    if (turnRing.visible) {
      turnRing.scale.setScalar(1 + Math.sin(t * 4) * 0.07);
      ringMat.opacity = 0.6 + Math.sin(t * 4) * 0.25;
      const markerTarget = planeEntries.find(
        (p) => p.marker && p.marker.visible,
      );
      if (markerTarget) {
        const pos = markerTarget.group.position;
        const size = Math.max(
          1.12,
          Math.min(
            3.1,
            (28 * (camera.right - camera.left)) / width / camera.zoom,
          ),
        );
        markerTarget.marker!.scale.set(size, size * 0.83, 1);
        markerTarget.marker!.position.copy(pos);
        scratchVec
          .set(0, 1.04 + Math.sin(t * 4.2) * 0.15, 0)
          .applyQuaternion(camera.quaternion);
        markerTarget.marker!.position.add(scratchVec);
        turnRing.position.set(pos.x, TRACK_Y + 0.08, pos.z);
      }
    }

    // Retire a stale event-driven entrance marker if no applyState adopts it.
    if (tempEntrance && nowMs - tempEntranceBorn > 5000) {
      tempEntrance.parent?.remove(tempEntrance);
      disposeObject(tempEntrance);
      tempEntrance = null;
    }

    controls.update();
    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(frame);

  // ---------------------------------------------------------------------------
  // dispose
  // ---------------------------------------------------------------------------

  function dispose(): void {
    disposed = true;
    cancelAnimationFrame(rafId);
    ro.disconnect();
    document.removeEventListener("visibilitychange", clearHiddenQueue);
    window.removeEventListener("resize", resize);
    renderer.domElement.removeEventListener("pointerdown", onPointerDown);
    renderer.domElement.removeEventListener("pointerup", onPointerUp);
    renderer.domElement.removeEventListener("pointermove", onPointerMove);
    renderer.domElement.removeEventListener("pointerleave", onPointerMove);
    renderer.domElement.removeEventListener("pointercancel", onCancel);
    choices.forEach(disposeObject);
    controls.dispose();

    queue.length = 0;
    animators.length = 0;
    floaters.forEach((f) => disposeObject(f.sprite));
    floaters.length = 0;
    plotEntries.forEach((p) => disposeObject(p.group));
    entranceEntries.forEach((e) => disposeObject(e.group));
    planeEntries.forEach((p) => {
      if (p.marker) disposeObject(p.marker);
      disposeObject(p.group);
    });
    disposeObject(parcels.root);
    disposeObject(paper.group);
    disposeObject(ferryModel);
    disposeObject(mastModel);
    if (tempEntrance) disposeObject(tempEntrance);

    hitGeo.dispose();
    hitMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    tableGeo.dispose();
    tableMat.dispose();
    boardGeo.dispose();
    sideMat.dispose();
    clouds.dispose();
    disposeObject(living.root);
    disposeObject(face);
    preview.clear();
    ghost.dispose();
    dice.dispose();
    tableTex.dispose();
    key.shadow.dispose();
    renderer.dispose();
    if (renderer.domElement.parentElement === container) {
      container.removeChild(renderer.domElement);
    }
  }

  return {
    applyState,
    playEvents,
    dispose,
    setSelection,
    setInsets,
    setTray,
    resetView,
    focus,
    depart: clouds.depart,
    previewBuild,
  };
}
