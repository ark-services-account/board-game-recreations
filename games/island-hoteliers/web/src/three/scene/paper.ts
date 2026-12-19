import * as THREE from "three";
import { HOTEL_IDS, type HotelId } from "@island-hoteliers/game-data";
import { createBanknoteStack, createDeedCardFace } from "../models";
import { TABLE_Y } from "./layout";

export type PaperTray = "deeds" | "money" | null;

/**
 * Thin two-sided cards and note piles rest in world coordinates on the felt.
 * The board occludes their tucked ends; orbiting the camera never moves them.
 */
export function makePaper(scene: THREE.Scene) {
  const group = new THREE.Group();
  group.name = "Bank and title deeds";
  scene.add(group);
  const cardStock = new THREE.BoxGeometry(2.41, 3.18, 0.042);
  const stock = new THREE.MeshStandardMaterial({
    color: "#f6edd8",
    roughness: 0.79,
  });
  const targets: THREE.Mesh[] = [];
  function track(
    piece: THREE.Group,
    data: { deedHotelId?: HotelId; denomination?: number },
  ) {
    group.add(piece);
    piece.traverse((m) => {
      if (m instanceof THREE.Mesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        Object.assign(m.userData, data);
        targets.push(m);
      }
    });
  }
  const cards = HOTEL_IDS.map((id, i) => {
    const pivot = new THREE.Group();
    const cardstock = new THREE.Mesh(cardStock, stock);
    const front = createDeedCardFace(id, "cost"),
      back = createDeedCardFace(id, "tariff");
    front.position.z = 0.0225;
    back.rotation.y = Math.PI;
    back.position.z = -0.0225;
    pivot.add(cardstock, front, back);
    pivot.scale.setScalar(1.42);
    pivot.name = "Deed " + id;
    track(pivot, { deedHotelId: id });
    return { pivot, id, i, open: 0, lift: 0 };
  });
  const notes = [50, 100, 500, 1000, 5000].map((value, i) => {
    const pile = createBanknoteStack([value, value, value, value]);
    pile.scale.set(4.55, 0.85, 4.55);
    pile.name = "Bank " + value;
    track(pile, { denomination: value });
    return { pile, value, i, open: 0, lift: 0 };
  });
  let mode: PaperTray = null,
    hover: HotelId | number | null = null;
  function frame(dt: number) {
    let changed = false;
    function smooth(current: number, target: number, speed: number) {
      if (current === target) return current;
      changed = true;
      const next = THREE.MathUtils.lerp(
        current,
        target,
        1 - Math.exp(-dt * speed),
      );
      return Math.abs(next - target) < 0.0008 ? target : next;
    }
    for (const p of cards) {
      p.open = smooth(
        p.open,
        mode === "deeds" ? 1 : 0,
        10.5 - Math.abs(3.5 - p.i) * 0.8,
      );
      p.lift = smooth(p.lift, p.id === hover ? 1 : 0, 15);
      const o = p.open,
        d = p.i - 3.5;
      const rise = p.lift * o;
      p.pivot.position.set(
        d * 3.63,
        TABLE_Y + 0.041 + rise * 0.53,
        13.32 + o * (4.26 - 0.018 * d * d) + 0.45 * p.lift,
      );
      p.pivot.rotation.set(
        -Math.PI / 2 + rise * 0.19,
        0,
        d * 0.013 + Math.sin(p.i * 4.12) * 0.019,
        "YXZ",
      );
    }
    for (const p of notes) {
      p.open = smooth(p.open, mode === "money" ? 1 : 0, 9 + p.i * 0.8);
      p.lift = smooth(p.lift, p.value === hover ? 1 : 0, 15);
      p.pile.position.set(
        (p.i - 2) * 5.73,
        TABLE_Y + 0.01 + p.open * p.lift * 0.29,
        -14.26 - 2.45 * p.open - 0.4 * p.lift,
      );
      p.pile.rotation.y = Math.sin(p.i * 2.729) * 0.043;
    }
    return changed;
  }
  frame(0);
  return {
    group,
    targets,
    frame,
    setMode: (next: PaperTray) => {
      mode = next;
      hover = null;
    },
    setHover: (id: HotelId | number | null) => {
      hover = id;
    },
  };
}
