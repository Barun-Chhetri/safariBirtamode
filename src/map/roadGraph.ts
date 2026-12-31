import type { Point2D, WorldRoad } from '../types';
import { dist2D } from './projection';

export interface GraphNode {
  id: number;
  x: number;
  z: number;
  edges: Array<{ to: number; weight: number; roadClass: WorldRoad['roadClass'] }>;
}

export interface NearestRoadResult {
  point: Point2D;
  heading: number;
  distance: number;
  road: WorldRoad;
  segmentIndex: number;
  t: number;
}

export class RoadGraph {
  readonly nodes: GraphNode[] = [];
  readonly roads: WorldRoad[];

  constructor(roads: WorldRoad[]) {
    this.roads = roads;
    this.build();
  }

  private build(): void {
    const snapRadius = 11;
    const findOrCreateNode = (x: number, z: number): GraphNode => {
      for (let i = 0; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        if (Math.hypot(n.x - x, n.z - z) <= snapRadius) {
          return n;
        }
      }
      const node: GraphNode = { id: this.nodes.length, x, z, edges: [] };
      this.nodes.push(node);
      return node;
    };

    for (const road of this.roads) {
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        const na = findOrCreateNode(a.x, a.z);
        const nb = findOrCreateNode(b.x, b.z);
        if (na.id === nb.id) continue;
        const w = Math.hypot(nb.x - na.x, nb.z - na.z);
        const existingAB = na.edges.some((e) => e.to === nb.id);
        if (!existingAB) {
          na.edges.push({ to: nb.id, weight: w, roadClass: road.roadClass });
          nb.edges.push({ to: na.id, weight: w, roadClass: road.roadClass });
        }
      }
    }
  }

  nearestNode(p: Point2D): GraphNode | null {
    let best: GraphNode | null = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  /** A* shortest path weighted slightly in favor of main roads */
  findRoute(from: Point2D, to: Point2D): Point2D[] {
    const start = this.nearestNode(from);
    const goal = this.nearestNode(to);
    if (!start || !goal) return [from, to];
    if (start.id === goal.id) return [from, to];

    const nCount = this.nodes.length;
    const gScore = new Float64Array(nCount).fill(Infinity);
    const fScore = new Float64Array(nCount).fill(Infinity);
    const cameFrom = new Int32Array(nCount).fill(-1);
    const openSet = new Set<number>([start.id]);
    const closedSet = new Set<number>();

    gScore[start.id] = 0;
    fScore[start.id] = Math.hypot(goal.x - start.x, goal.z - start.z);

    while (openSet.size > 0) {
      let current = -1;
      let bestF = Infinity;
      for (const id of openSet) {
        if (fScore[id] < bestF) {
          bestF = fScore[id];
          current = id;
        }
      }

      if (current === goal.id) {
        const path: Point2D[] = [{ x: to.x, z: to.z }];
        let cur = current;
        while (cur !== -1) {
          const node = this.nodes[cur];
          path.push({ x: node.x, z: node.z });
          cur = cameFrom[cur];
        }
        path.push({ x: from.x, z: from.z });
        path.reverse();
        return this.simplifyPath(path);
      }

      openSet.delete(current);
      closedSet.add(current);
      const curNode = this.nodes[current];

      for (const edge of curNode.edges) {
        if (closedSet.has(edge.to)) continue;
        const mult =
          edge.roadClass === 'primary'
            ? 0.92
            : edge.roadClass === 'secondary'
              ? 1.0
              : 1.18;
        const tentative = gScore[current] + edge.weight * mult;
        if (tentative < gScore[edge.to]) {
          cameFrom[edge.to] = current;
          gScore[edge.to] = tentative;
          const nb = this.nodes[edge.to];
          fScore[edge.to] = tentative + Math.hypot(goal.x - nb.x, goal.z - nb.z);
          openSet.add(edge.to);
        }
      }
    }

    // Fallback straight line if graph happens to be disconnected
    return [from, to];
  }

  private simplifyPath(points: Point2D[]): Point2D[] {
    if (points.length <= 2) return points;
    const out: Point2D[] = [points[0]];
    for (let i = 1; i < points.length; i++) {
      if (dist2D(out[out.length - 1], points[i]) > 2.5 || i === points.length - 1) {
        out.push(points[i]);
      }
    }
    return out;
  }

  /** Finds closest point on any road segment and its forward heading */
  nearestPointOnRoad(p: Point2D): NearestRoadResult | null {
    let best: NearestRoadResult | null = null;
    for (const road of this.roads) {
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        const abx = b.x - a.x;
        const abz = b.z - a.z;
        const lenSq = abx * abx + abz * abz;
        if (lenSq < 1e-4) continue;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / lenSq));
        const px = a.x + abx * t;
        const pz = a.z + abz * t;
        const d = Math.hypot(p.x - px, p.z - pz);
        if (!best || d < best.distance) {
          best = {
            point: { x: px, z: pz },
            heading: Math.atan2(abx, abz),
            distance: d,
            road,
            segmentIndex: i,
            t,
          };
        }
      }
    }
    return best;
  }
}

export function pathLength(points: Point2D[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += dist2D(points[i - 1], points[i]);
  }
  return total;
}

/** Distance from point p to segment a-b */
export function pointToSegmentDistance(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}
