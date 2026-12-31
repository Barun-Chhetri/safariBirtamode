import type { LandmarkDef, MissionPhase, Point2D, RideMission } from '../types';
import { LANDMARKS } from '../map/landmarks';
import { RoadGraph, pathLength } from '../map/roadGraph';

const PASSENGERS = [
  { name: 'Suman', color: '#3b82f6' },
  { name: 'Aarati', color: '#ec4899' },
  { name: 'Prakash', color: '#10b981' },
  { name: 'Sabina', color: '#f59e0b' },
  { name: 'Bikash', color: '#6366f1' },
  { name: 'Pooja', color: '#e11d48' },
  { name: 'Niraj', color: '#0ea5e9' },
  { name: 'Kabita', color: '#a855f7' },
  { name: 'Ramesh', color: '#14b8a6' },
  { name: 'Anisha', color: '#f97316' },
];

export class MissionManager {
  phase: MissionPhase = 'idle';
  active: RideMission | null = null;
  private graph: RoadGraph;
  private counter = 0;
  private nextOfferTimer = 0;

  constructor(graph: RoadGraph) {
    this.graph = graph;
  }

  setGraph(graph: RoadGraph): void {
    this.graph = graph;
  }

  reset(): void {
    this.phase = 'idle';
    this.active = null;
    this.nextOfferTimer = 1.6;
  }

  queueNextOffer(delaySec = 1.4): void {
    this.phase = 'idle';
    this.nextOfferTimer = delaySec;
  }

  tickIdleOffer(dt: number, playerPos: Point2D, enabled: boolean): RideMission | null {
    if (!enabled || this.phase !== 'idle') return null;
    this.nextOfferTimer -= dt;
    if (this.nextOfferTimer <= 0) {
      return this.createOffer(playerPos);
    }
    return null;
  }

  createOffer(playerPos: Point2D): RideMission {
    this.counter++;
    const p = PASSENGERS[Math.floor(Math.random() * PASSENGERS.length)];

    // Prefer a pickup reasonably close (not trivial, not across the entire map)
    const sorted = [...LANDMARKS].sort((a, b) => {
      const da = Math.hypot(a.position.x - playerPos.x, a.position.z - playerPos.z);
      const db = Math.hypot(b.position.x - playerPos.x, b.position.z - playerPos.z);
      return da - db;
    });
    const pickupPool = sorted.slice(0, 4);
    const pickup = pickupPool[Math.floor(Math.random() * pickupPool.length)];

    // Pick a distinct drop-off landmark at least ~220 m away if possible
    const dropCandidates = LANDMARKS.filter(
      (lm) =>
        lm.id !== pickup.id &&
        Math.hypot(lm.position.x - pickup.position.x, lm.position.z - pickup.position.z) > 190,
    );
    const dropPool = dropCandidates.length > 0 ? dropCandidates : LANDMARKS.filter((lm) => lm.id !== pickup.id);
    const dropoff = dropPool[Math.floor(Math.random() * dropPool.length)];

    const routeToPickup = this.graph.findRoute(playerPos, pickup.position);
    const routeToDropoff = this.graph.findRoute(pickup.position, dropoff.position);
    const distanceMeters = Math.max(180, Math.round(pathLength(routeToDropoff)));
    const estimatedFare = Math.max(60, Math.round((55 + distanceMeters * 0.14) / 10) * 10);
    const targetTimeSec = Math.max(38, Math.round(distanceMeters / 6.8 + 18));

    this.active = {
      id: `ride-${this.counter}`,
      passengerName: p.name,
      passengerShirtColor: p.color,
      pickup,
      dropoff,
      estimatedFare,
      distanceMeters,
      targetTimeSec,
      elapsedSec: 0,
      routeToPickup,
      routeToDropoff,
    };
    this.phase = 'offered';
    return this.active;
  }

  acceptOffer(playerPos: Point2D): RideMission | null {
    if (!this.active || this.phase !== 'offered') return null;
    this.active.routeToPickup = this.graph.findRoute(playerPos, this.active.pickup.position);
    this.active.elapsedSec = 0;
    this.phase = 'to_pickup';
    return this.active;
  }

  skipOffer(): void {
    this.active = null;
    this.phase = 'idle';
    this.nextOfferTimer = 2.8;
  }

  checkProgress(
    dt: number,
    playerPos: Point2D,
    playerSpeedMs: number,
  ): { event: 'picked_up' | 'completed' | null; mission: RideMission | null } {
    if (!this.active) return { event: null, mission: null };

    if (this.phase === 'to_pickup') {
      const dist = Math.hypot(
        this.active.pickup.position.x - playerPos.x,
        this.active.pickup.position.z - playerPos.z,
      );
      if (dist <= 13.5 && Math.abs(playerSpeedMs) < 5.5) {
        this.active.routeToDropoff = this.graph.findRoute(
          playerPos,
          this.active.dropoff.position,
        );
        this.active.elapsedSec = 0;
        this.phase = 'to_dropoff';
        return { event: 'picked_up', mission: this.active };
      }
    } else if (this.phase === 'to_dropoff') {
      this.active.elapsedSec += dt;
      const dist = Math.hypot(
        this.active.dropoff.position.x - playerPos.x,
        this.active.dropoff.position.z - playerPos.z,
      );
      if (dist <= 14.5 && Math.abs(playerSpeedMs) < 5.8) {
        const fastBonus =
          this.active.elapsedSec <= this.active.targetTimeSec
            ? Math.round((this.active.targetTimeSec - this.active.elapsedSec) * 1.8 / 5) * 5 + 20
            : 0;
        this.active.lastSpeedBonus = Math.min(80, fastBonus);
        this.active.lastTotalFare = this.active.estimatedFare + this.active.lastSpeedBonus;
        this.active.lastRating =
          this.active.elapsedSec <= this.active.targetTimeSec
            ? 5.0
            : this.active.elapsedSec <= this.active.targetTimeSec * 1.35
              ? 4.7
              : 4.3;
        this.phase = 'completed';
        return { event: 'completed', mission: this.active };
      }
    }

    return { event: null, mission: null };
  }

  getActiveTarget(): LandmarkDef | null {
    if (!this.active) return null;
    if (this.phase === 'to_pickup') return this.active.pickup;
    if (this.phase === 'to_dropoff') return this.active.dropoff;
    return null;
  }

  getActiveRoute(): Point2D[] {
    if (!this.active) return [];
    if (this.phase === 'to_pickup') return this.active.routeToPickup;
    if (this.phase === 'to_dropoff') return this.active.routeToDropoff;
    return [];
  }
}
