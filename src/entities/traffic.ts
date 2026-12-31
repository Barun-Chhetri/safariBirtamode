import * as THREE from 'three';
import type { Point2D, WorldRoad } from '../types';
import { lerpAngle } from '../map/projection';

interface TrafficVehicle {
  mesh: THREE.Group;
  road: WorldRoad;
  segIndex: number;
  t: number;
  direction: 1 | -1;
  baseSpeed: number;
  currentSpeed: number;
  laneOffset: number;
  length: number;
  pausedTimer: number;
}

function addVehicleShadow(g: THREE.Group, w: number, l: number): void {
  const s = new THREE.Mesh(
    new THREE.PlaneGeometry(w, l),
    new THREE.MeshBasicMaterial({ color: 0x0f1218, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  s.rotation.x = -Math.PI / 2;
  s.position.set(0.18, 0.025, -0.12);
  g.add(s);
}

function createMiniSafari(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  addVehicleShadow(g, 1.5, 2.5);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.62, 2.15),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35 }),
  );
  body.position.y = 0.6;
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 0.14, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 }),
  );
  roof.position.y = 1.98;
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.15, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x334155 }),
  );
  frame.position.set(0, 1.4, -0.95);
  const ws = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.9, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xbfdbfe, transparent: true, opacity: 0.5 }),
  );
  ws.position.set(0, 1.42, 0.95);
  g.add(body, roof, frame, ws);
  return g;
}

function createMotorbike(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  addVehicleShadow(g, 0.9, 1.9);
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.55, 1.65),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4 }),
  );
  chassis.position.y = 0.65;
  const rider = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.72, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 }),
  );
  rider.position.set(0, 1.24, -0.05);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }),
  );
  helmet.position.set(0, 1.72, 0.02);
  g.add(chassis, rider, helmet);
  return g;
}

function createAmbientBus(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  addVehicleShadow(g, 2.9, 8.2);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 2.55, 7.6),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.48 }),
  );
  body.position.y = 1.62;
  body.castShadow = true;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.35, 7.65),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 }),
  );
  stripe.position.y = 1.28;
  const win = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.75, 6.8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 }),
  );
  win.position.y = 2.18;
  g.add(body, stripe, win);
  return g;
}

export class TrafficSystem {
  readonly group = new THREE.Group();
  private vehicles: TrafficVehicle[] = [];
  private headingMap = new WeakMap<TrafficVehicle, number>();

  constructor(roads: WorldRoad[]) {
    const driveable = roads.filter(
      (r) => r.roadClass !== 'local' && r.points.length >= 2 && r.totalLength > 80,
    );
    const safariColors = [0x10b981, 0xf59e0b, 0xef4444, 0x8b5cf6, 0x06b6d4];
    const bikeColors = [0xb91c1c, 0x1e40af, 0x111827, 0x047857];
    const busColors = [0x166534, 0x991b1b, 0x1d4ed8];

    const count = Math.min(22, Math.max(10, driveable.length * 1.4));
    for (let i = 0; i < count; i++) {
      const road = driveable[i % driveable.length];
      const kind = i % 5 === 0 && road.roadClass === 'primary'
        ? 'bus'
        : i % 2 === 0
          ? 'safari'
          : 'bike';

      const mesh =
        kind === 'bus'
          ? createAmbientBus(busColors[i % busColors.length])
          : kind === 'safari'
            ? createMiniSafari(safariColors[i % safariColors.length])
            : createMotorbike(bikeColors[i % bikeColors.length]);

      const direction: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const segIndex = Math.floor(Math.random() * (road.points.length - 1));
      const baseSpeed =
        kind === 'bus'
          ? 7.5 + Math.random() * 2.5
          : kind === 'safari'
            ? 6.0 + Math.random() * 2.5
            : 9.0 + Math.random() * 3.5;

      const v: TrafficVehicle = {
        mesh,
        road,
        segIndex,
        t: Math.random(),
        direction,
        baseSpeed,
        currentSpeed: baseSpeed,
        laneOffset: road.width * 0.24 * direction,
        length: kind === 'bus' ? 4.4 : 1.5,
        pausedTimer: 0,
      };
      this.placeVehicle(v, 0.016);
      this.vehicles.push(v);
      this.group.add(mesh);
    }
  }

  private placeVehicle(v: TrafficVehicle, dt: number): void {
    const a = v.road.points[v.segIndex];
    const b = v.road.points[v.segIndex + 1];
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const segLen = Math.hypot(dx, dz) || 1;
    const tx = (dx / segLen) * v.direction;
    const tz = (dz / segLen) * v.direction;
    // Left-hand traffic in Nepal!
    const nx = tz;
    const nz = -tx;

    const px = a.x + dx * v.t + nx * Math.abs(v.laneOffset);
    const pz = a.z + dz * v.t + nz * Math.abs(v.laneOffset);
    v.mesh.position.set(px, 0.145, pz);

    const targetHeading = Math.atan2(tx, tz);
    const prev = this.headingMap.get(v) ?? targetHeading;
    const next = lerpAngle(prev, targetHeading, Math.min(1, dt * 8));
    this.headingMap.set(v, next);
    v.mesh.rotation.y = next;
  }

  update(dt: number, playerPos: Point2D, playerHonking: boolean): void {
    for (const v of this.vehicles) {
      const distPlayer = Math.hypot(v.mesh.position.x - playerPos.x, v.mesh.position.z - playerPos.z);

      if (playerHonking && distPlayer < 22) {
        v.pausedTimer = 1.3;
      }

      if (v.pausedTimer > 0) {
        v.pausedTimer -= dt;
        v.currentSpeed += (0 - v.currentSpeed) * Math.min(1, dt * 5);
      } else if (distPlayer < v.length + 5.5) {
        v.currentSpeed += (0 - v.currentSpeed) * Math.min(1, dt * 6);
      } else {
        v.currentSpeed += (v.baseSpeed - v.currentSpeed) * Math.min(1, dt * 2.5);
      }

      const a = v.road.points[v.segIndex];
      const b = v.road.points[v.segIndex + 1];
      if (!a || !b) continue;
      const segLen = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      v.t += ((v.currentSpeed * dt) / segLen) * v.direction;

      if (v.t >= 1) {
        if (v.segIndex < v.road.points.length - 2) {
          v.segIndex++;
          v.t = 0;
        } else {
          v.direction = -1;
          v.t = 1;
        }
      } else if (v.t <= 0) {
        if (v.segIndex > 0) {
          v.segIndex--;
          v.t = 1;
        } else {
          v.direction = 1;
          v.t = 0;
        }
      }

      this.placeVehicle(v, dt);
    }
  }
}
