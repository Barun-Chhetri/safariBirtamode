import fallbackRaw from '../data/birtamodeFallback.json';
import type {
  BirtamodeMapData,
  LatLon,
  OsmBuilding,
  OsmRoadWay,
  RoadClass,
  WorldBuilding,
  WorldRoad,
} from '../types';
import { CENTER_LAT, CENTER_LON, WORLD_RADIUS, dist2D, pointLatLonToWorld } from './projection';

const CACHE_KEY = 'safariBirtamode_osm_cache_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const FETCH_RADIUS_M = 1380;

interface RawFallback {
  roads: Array<{
    id: string;
    name?: string;
    highway: string;
    points: Array<[number, number]>;
  }>;
  buildings: Array<{
    id: string;
    name?: string;
    levels?: number;
    buildingType?: string;
    polygon: Array<[number, number]>;
  }>;
}

function classifyRoad(highway: string): { roadClass: RoadClass; width: number } {
  switch (highway) {
    case 'trunk':
    case 'trunk_link':
    case 'primary':
    case 'primary_link':
    case 'motorway':
      return { roadClass: 'primary', width: 14 };
    case 'secondary':
    case 'secondary_link':
    case 'tertiary':
    case 'tertiary_link':
      return { roadClass: 'secondary', width: 8.5 };
    default:
      return { roadClass: 'local', width: 5.5 };
  }
}

export function getFallbackMapData(): BirtamodeMapData {
  const raw = fallbackRaw as unknown as RawFallback;
  const roads: OsmRoadWay[] = raw.roads.map((r) => {
    const { roadClass, width } = classifyRoad(r.highway);
    return {
      id: r.id,
      name: r.name,
      highway: r.highway,
      roadClass,
      width,
      points: r.points.map(([lat, lon]) => ({ lat, lon })),
    };
  });

  const buildings: OsmBuilding[] = raw.buildings.map((b) => ({
    id: b.id,
    name: b.name,
    levels: b.levels ?? 2,
    buildingType: b.buildingType,
    polygon: b.polygon.map(([lat, lon]) => ({ lat, lon })),
  }));

  return {
    source: 'fallback',
    fetchedAt: Date.now(),
    roads,
    buildings,
  };
}

function readCachedMapData(): BirtamodeMapData | null {
  try {
    const text = localStorage.getItem(CACHE_KEY);
    if (!text) return null;
    const parsed = JSON.parse(text) as BirtamodeMapData;
    if (!parsed || !Array.isArray(parsed.roads) || parsed.roads.length < 15) return null;
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) return null;
    return { ...parsed, source: 'cache' };
  } catch {
    return null;
  }
}

function writeCachedMapData(data: BirtamodeMapData): void {
  try {
    // Keep cache compact so we don't blow localStorage quota
    const compact: BirtamodeMapData = {
      source: 'cache',
      fetchedAt: Date.now(),
      roads: data.roads.slice(0, 480),
      buildings: data.buildings.slice(0, 520),
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore quota errors gracefully
  }
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements: OverpassElement[];
}

function parseOverpassResponse(json: OverpassResponse): BirtamodeMapData | null {
  if (!json || !Array.isArray(json.elements)) return null;
  const nodes = new Map<number, LatLon>();
  for (const el of json.elements) {
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      nodes.set(el.id, { lat: el.lat, lon: el.lon });
    }
  }

  const allowedHighways = new Set([
    'trunk',
    'trunk_link',
    'primary',
    'primary_link',
    'secondary',
    'secondary_link',
    'tertiary',
    'tertiary_link',
    'unclassified',
    'residential',
    'service',
  ]);

  const roads: OsmRoadWay[] = [];
  const buildings: OsmBuilding[] = [];

  for (const el of json.elements) {
    if (el.type !== 'way' || !el.nodes || el.nodes.length < 2 || !el.tags) continue;
    const hw = el.tags.highway;
    if (hw && allowedHighways.has(hw)) {
      if (hw === 'service' && el.tags.service === 'driveway') continue;
      const pts: LatLon[] = [];
      for (const nid of el.nodes) {
        const n = nodes.get(nid);
        if (n) pts.push(n);
      }
      if (pts.length >= 2) {
        const { roadClass, width } = classifyRoad(hw);
        roads.push({
          id: `osm-r-${el.id}`,
          name: el.tags.name || el.tags['name:en'],
          highway: hw,
          roadClass,
          width,
          points: pts,
        });
      }
      continue;
    }

    if (el.tags.building && el.nodes.length >= 4) {
      const poly: LatLon[] = [];
      for (const nid of el.nodes) {
        const n = nodes.get(nid);
        if (n) poly.push(n);
      }
      if (poly.length >= 4) {
        const parsedLevels = parseInt(el.tags['building:levels'] || '', 10);
        const levels = Number.isFinite(parsedLevels)
          ? Math.max(1, Math.min(8, parsedLevels))
          : 2;
        buildings.push({
          id: `osm-b-${el.id}`,
          name: el.tags.name,
          levels,
          buildingType: el.tags.building,
          polygon: poly,
        });
      }
    }
  }

  if (roads.length < 10) return null;
  return {
    source: 'overpass',
    fetchedAt: Date.now(),
    roads,
    buildings,
  };
}

export async function fetchOverpassBirtamode(timeoutMs = 7500): Promise<BirtamodeMapData | null> {
  const query = `
    [out:json][timeout:12];
    (
      way["highway"~"^(trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential)$"](around:${FETCH_RADIUS_M},${CENTER_LAT},${CENTER_LON});
      way["building"](around:950,${CENTER_LAT},${CENTER_LON});
    );
    out body;
    >;
    out skel qt;
  `;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as OverpassResponse;
    const parsed = parseOverpassResponse(json);
    if (parsed) {
      writeCachedMapData(parsed);
    }
    return parsed;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Loads cached OSM data immediately if available, else the built-in fallback.
 * Optionally triggers a non-blocking background refresh from Overpass API.
 */
export function loadInitialMapData(): BirtamodeMapData {
  return readCachedMapData() ?? getFallbackMapData();
}

export function shouldRefreshFromOverpass(current: BirtamodeMapData): boolean {
  return current.source === 'fallback';
}

export function projectMapData(data: BirtamodeMapData): {
  roads: WorldRoad[];
  buildings: WorldBuilding[];
} {
  const roads: WorldRoad[] = [];
  for (const r of data.roads) {
    const pts = r.points.map(pointLatLonToWorld);
    // Keep segments mostly inside playable radius
    let anyInside = false;
    let totalLength = 0;
    for (let i = 0; i < pts.length; i++) {
      if (Math.hypot(pts[i].x, pts[i].z) <= WORLD_RADIUS + 180) anyInside = true;
      if (i > 0) totalLength += dist2D(pts[i - 1], pts[i]);
    }
    if (!anyInside || totalLength < 8) continue;
    roads.push({
      id: r.id,
      name: r.name || (r.roadClass === 'primary' ? 'Mahendra Highway' : 'Birtamode Road'),
      roadClass: r.roadClass,
      width: r.width,
      points: pts,
      totalLength,
    });
  }

  const buildings: WorldBuilding[] = [];
  for (const b of data.buildings) {
    const poly = b.polygon.map(pointLatLonToWorld);
    if (poly.length < 3) continue;
    // Strip closing duplicate vertex
    if (dist2D(poly[0], poly[poly.length - 1]) < 0.5) poly.pop();
    if (poly.length < 3) continue;
    let cx = 0;
    let cz = 0;
    for (const p of poly) {
      cx += p.x;
      cz += p.z;
    }
    cx /= poly.length;
    cz /= poly.length;
    if (Math.hypot(cx, cz) > WORLD_RADIUS - 40) continue;

    let maxR = 0;
    for (const p of poly) {
      maxR = Math.max(maxR, Math.hypot(p.x - cx, p.z - cz));
    }
    if (maxR < 2 || maxR > 85) continue;

    buildings.push({
      id: b.id,
      name: b.name,
      center: { x: cx, z: cz },
      radius: maxR,
      height: Math.max(4.5, b.levels * 3.6),
      polygon: poly,
      buildingType: b.buildingType,
    });
  }

  return { roads, buildings };
}
