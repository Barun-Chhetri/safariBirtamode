import * as THREE from 'three';
import type { Point2D, WorldRoad } from '../types';

interface Walker {
  group: THREE.Group;
  a: Point2D;
  b: Point2D;
  t: number;
  dir: 1 | -1;
  speed: number;
  nx: number;
  nz: number;
  sideOffset: number;
  waveTimer: number;
}

const SHIRTS = [0xe11d48, 0x2563eb, 0x16a34a, 0xd97706, 0x9333ea, 0x0891b2, 0xf43f5e];

export class PedestrianSystem {
  readonly group = new THREE.Group();
  private walkers: Walker[] = [];

  constructor(roads: WorldRoad[]) {
    const candidates = roads.filter((r) => r.roadClass !== 'local' && r.points.length >= 2);
    const count = 28;
    for (let i = 0; i < count && candidates.length > 0; i++) {
      const road = candidates[i % candidates.length];
      const segIdx = i % (road.points.length - 1);
      const a = road.points[segIdx];
      const b = road.points[segIdx + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 12) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const side = i % 2 === 0 ? 1 : -1;

      const g = new THREE.Group();
      const shirtMat = new THREE.MeshStandardMaterial({
        color: SHIRTS[i % SHIRTS.length],
        roughness: 0.78,
      });
      const pants = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.68, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 }),
      );
      pants.position.y = 0.34;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.24), shirtMat);
      torso.position.y = 0.98;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xc99672, roughness: 0.65 }),
      );
      head.position.y = 1.48;
      g.add(pants, torso, head);
      this.group.add(g);

      this.walkers.push({
        group: g,
        a,
        b,
        t: Math.random(),
        dir: i % 3 === 0 ? -1 : 1,
        speed: 1.15 + Math.random() * 0.6,
        nx,
        nz,
        sideOffset: side * (road.width * 0.5 + 1.9),
        waveTimer: 0,
      });
    }
  }

  update(dt: number, timeSec: number, playerPos: Point2D, playerHonking: boolean): void {
    for (let i = 0; i < this.walkers.length; i++) {
      const w = this.walkers[i];
      const len = Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z) || 1;
      w.t += ((w.speed * dt) / len) * w.dir;
      if (w.t >= 1) {
        w.t = 1;
        w.dir = -1;
      } else if (w.t <= 0) {
        w.t = 0;
        w.dir = 1;
      }

      const px = w.a.x + (w.b.x - w.a.x) * w.t + w.nx * w.sideOffset;
      const pz = w.a.z + (w.b.z - w.a.z) * w.t + w.nz * w.sideOffset;
      const distPlayer = Math.hypot(px - playerPos.x, pz - playerPos.z);

      if (playerHonking && distPlayer < 18) {
        w.waveTimer = 1.0;
      }

      let bobY = Math.abs(Math.sin(timeSec * 6 + i)) * 0.08;
      if (w.waveTimer > 0) {
        w.waveTimer -= dt;
        bobY = Math.abs(Math.sin(timeSec * 14 + i)) * 0.24;
      }

      w.group.position.set(px, 0.11 + bobY, pz);
      w.group.rotation.y = Math.atan2(
        (w.b.x - w.a.x) * w.dir,
        (w.b.z - w.a.z) * w.dir,
      );
    }
  }
}
