import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  BuildingCollider,
  ChargingStationDef,
  LandmarkDef,
  Point2D,
  TimeOfDay,
  WorldBuilding,
  WorldRoad,
} from '../types';
import { CHARGING_STATIONS, LANDMARKS } from './landmarks';
import { WORLD_RADIUS } from './projection';
import { pointToSegmentDistance } from './roadGraph';

export interface WorldHandles {
  root: THREE.Group;
  colliders: BuildingCollider[];
  streetLightMaterials: THREE.MeshStandardMaterial[];
  landmarkBeacons: Map<string, { beam: THREE.Mesh; ring: THREE.Mesh; sprite: THREE.Sprite }>;
  chargingPads: Array<{ def: ChargingStationDef; ring: THREE.Mesh; glow: THREE.Mesh }>;
  routeGroup: THREE.Group;
  pickupMarker: THREE.Group;
  dropoffMarker: THREE.Group;
  skyDome: THREE.Mesh;
  updateRoute: (points: Point2D[], colorHex: number) => void;
  clearRoute: () => void;
  setLandmarkDiscovered: (id: string) => void;
  applyTimeOfDay: (mode: TimeOfDay) => void;
  animate: (timeSec: number) => void;
  dispose: () => void;
}

const SHOP_SIGNS: Array<{ en: string; ne: string; bg: string; fg: string }> = [
  { en: 'HOTEL & LODGE', ne: 'होटल एण्ड लज', bg: '#881337', fg: '#fde68a' },
  { en: 'PHARMACY', ne: 'औषधि पसल', bg: '#065f46', fg: '#ecfdf5' },
  { en: 'TEA HOUSE', ne: 'चिया पसल', bg: '#92400e', fg: '#fef3c7' },
  { en: 'HARDWARE', ne: 'हार्डवेयर', bg: '#1e3a8a', fg: '#e0f2fe' },
  { en: 'MOBILE CENTER', ne: 'मोबाइल सेन्टर', bg: '#1e293b', fg: '#38bdf8' },
  { en: 'KIRANA STORE', ne: 'किराना पसल', bg: '#9a3412', fg: '#ffedd5' },
  { en: 'SWEET SHOP', ne: 'मिठाइ पसल', bg: '#9d174d', fg: '#fce7f3' },
  { en: 'ELECTRONICS', ne: 'इलेक्ट्रोनिक्स', bg: '#0f766e', fg: '#ccfbf1' },
  { en: 'FANCY STORE', ne: 'फेन्सी स्टोर', bg: '#b45309', fg: '#fffbeb' },
  { en: 'AUTO & EV', ne: 'अटो एण्ड ईभी', bg: '#0369a1', fg: '#e0f2fe' },
];

// Authentic Nepali Terai town plaster/stucco colors
const BUILDING_PALETTE = [
  0xf5f0e6, // warm white stucco
  0xebe2d0, // cream concrete
  0xd5d8dc, // weathered cement grey
  0xf2d9a8, // butter ochre
  0xd9e8d6, // soft mint
  0xcfe2f0, // sky blue plaster
  0xebc8bc, // terracotta peach
  0xf0d2d6, // dusty rose
  0xe8be90, // warm sandstone
  0xdde4c8, // pale pistachio
  0xf4ece1, // ivory
  0xcfd3d6, // slate plaster
];

// Signature Birtamode corrugated tin/metal roof colors from drone footage
const TIN_ROOF_COLORS = {
  blue: 0x1568c7,
  blueAlt: 0x1f7ee0,
  rust: 0xa0512a,
  red: 0xb92b27,
  green: 0x1f6e40,
};

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * 1) Real Map / Satellite-Style Urban Base Ground Texture (aligned to OSM roads!)
 * Eliminates flat green fields inside town — dense urban blocks, paved courtyards,
 * dusty roads/alleys, and patchwork Terai agricultural plains around the perimeter.
 */
function createUrbanBaseMapTexture(roads: WorldRoad[], radius: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const scale = size / (radius * 2);
  const toPx = (x: number, z: number): [number, number] => [half + x * scale, half + z * scale];

  // Outer Terai patchwork warm earth/agricultural base
  ctx.fillStyle = '#9aa073';
  ctx.fillRect(0, 0, size, size);

  const rng = seededRandom(424242);
  // Patchwork farm plots around the outskirts
  for (let i = 0; i < 420; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const distCenter = Math.hypot(px - half, py - half);
    if (distCenter < size * 0.24) continue;
    const pw = 18 + rng() * 52;
    const ph = 14 + rng() * 44;
    const pick = rng();
    ctx.fillStyle =
      pick < 0.34
        ? '#8c9963'
        : pick < 0.62
          ? '#a9a279'
          : pick < 0.84
            ? '#7d8c57'
            : '#b5ab89';
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((rng() - 0.5) * 0.28);
    ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
    ctx.strokeStyle = 'rgba(72, 78, 52, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph);
    ctx.restore();
  }

  // Dense urban concrete/courtyard city footprint radiating from Mukti Chowk
  const urbanGrad = ctx.createRadialGradient(half, half, size * 0.08, half, half, size * 0.38);
  urbanGrad.addColorStop(0, '#afa79a'); // dense warm bazaar stone/concrete core
  urbanGrad.addColorStop(0.55, '#a8a090'); // mid-town concrete/dirt courtyards
  urbanGrad.addColorStop(0.84, 'rgba(164, 156, 134, 0.68)');
  urbanGrad.addColorStop(1, 'rgba(156, 154, 118, 0)');
  ctx.fillStyle = urbanGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle satellite-style city block grain, rooftop hints & narrow alleys inside town
  for (let i = 0; i < 2800; i++) {
    const rad = Math.pow(rng(), 0.72) * (size * 0.34);
    const theta = rng() * Math.PI * 2;
    const px = half + Math.cos(theta) * rad;
    const py = half + Math.sin(theta) * rad;
    const w = 4 + rng() * 14;
    const h = 4 + rng() * 12;
    const pick = rng();
    ctx.fillStyle =
      pick < 0.38
        ? 'rgba(130, 125, 116, 0.46)'
        : pick < 0.68
          ? 'rgba(182, 174, 158, 0.4)'
          : pick < 0.85
            ? 'rgba(92, 108, 72, 0.32)'
            : 'rgba(110, 102, 92, 0.38)';
    ctx.fillRect(px - w * 0.5, py - h * 0.5, w, h);
  }

  // Paint soft dusty street-corridor aprons & urban AO aligned beneath EVERY OSM road
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const road of roads) {
    if (road.points.length < 2) continue;
    ctx.beginPath();
    const [sx, sy] = toPx(road.points[0].x, road.points[0].z);
    ctx.moveTo(sx, sy);
    for (let i = 1; i < road.points.length; i++) {
      const [px, py] = toPx(road.points[i].x, road.points[i].z);
      ctx.lineTo(px, py);
    }
    ctx.strokeStyle =
      road.roadClass === 'primary'
        ? 'rgba(72, 68, 62, 0.58)'
        : road.roadClass === 'secondary'
          ? 'rgba(95, 90, 82, 0.48)'
          : 'rgba(115, 108, 98, 0.36)';
    ctx.lineWidth = Math.max(4, (road.width + 18) * scale);
    ctx.stroke();
  }

  // Fine sandy/gravel noise across entire map so ground never looks flat or plastic
  for (let i = 0; i < 12000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const shade = rng() > 0.5 ? 'rgba(255,248,232,0.06)' : 'rgba(40,36,28,0.08)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Crisp weathered asphalt canvas texture (high contrast vs. concrete sidewalks & buildings) */
function createAsphaltTexture(isPrimary: boolean, isSecondary: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Rich weathered charcoal-slate asphalt for strong road readability & depth
  ctx.fillStyle = isPrimary ? '#363a40' : isSecondary ? '#454a51' : '#585c62';
  ctx.fillRect(0, 0, 256, 256);

  const rng = seededRandom(isPrimary ? 101 : isSecondary ? 202 : 303);
  // Aggregate asphalt speckle
  for (let i = 0; i < 3800; i++) {
    const v = Math.floor(40 + rng() * 52);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.3)`;
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }

  // Subtle asphalt patch repairs & faint cracks
  ctx.fillStyle = 'rgba(26, 28, 32, 0.25)';
  ctx.fillRect(28, 42, 48, 36);
  ctx.fillRect(172, 162, 54, 42);

  if (isPrimary) {
    // Dusty roadside grit along outer edges
    const leftDust = ctx.createLinearGradient(0, 0, 24, 0);
    leftDust.addColorStop(0, 'rgba(176, 166, 144, 0.45)');
    leftDust.addColorStop(1, 'rgba(176, 166, 144, 0)');
    ctx.fillStyle = leftDust;
    ctx.fillRect(0, 0, 24, 256);
    const rightDust = ctx.createLinearGradient(256, 0, 232, 0);
    rightDust.addColorStop(0, 'rgba(176, 166, 144, 0.45)');
    rightDust.addColorStop(1, 'rgba(176, 166, 144, 0)');
    ctx.fillStyle = rightDust;
    ctx.fillRect(232, 0, 24, 256);

    // Subtle darker tire tracks
    ctx.fillStyle = 'rgba(16, 18, 22, 0.24)';
    ctx.fillRect(46, 0, 28, 256);
    ctx.fillRect(182, 0, 28, 256);

    // Crisp weathered white edge lines
    ctx.fillStyle = 'rgba(248, 244, 232, 0.8)';
    ctx.fillRect(15, 0, 4, 256);
    ctx.fillRect(237, 0, 4, 256);

    // Bold dashed white lane centerlines (outer carriageways + middle)
    ctx.fillStyle = 'rgba(255, 252, 242, 0.9)';
    ctx.fillRect(124, 18, 8, 84);
    ctx.fillRect(124, 146, 8, 84);
    ctx.fillStyle = 'rgba(248, 244, 232, 0.52)';
    ctx.fillRect(68, 30, 4, 62);
    ctx.fillRect(184, 158, 4, 62);
  } else if (isSecondary) {
    ctx.fillStyle = 'rgba(168, 158, 138, 0.35)';
    ctx.fillRect(0, 0, 12, 256);
    ctx.fillRect(244, 0, 12, 256);
    ctx.fillStyle = 'rgba(245, 240, 225, 0.72)';
    ctx.fillRect(125, 28, 6, 76);
    ctx.fillRect(125, 156, 6, 72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Raised concrete sidewalk paving texture */
function createSidewalkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c2bab0';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(72, 68, 62, 0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const rng = seededRandom(717);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(50,46,40,0.12)';
    ctx.fillRect(rng() * 128, rng() * 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMedianCurbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < 128; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? '#f8fafc' : '#1f2937';
    ctx.fillRect(0, y, 64, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createZebraTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = 'rgba(248, 246, 238, 0.78)';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(10 + i * 31, 8, 17, 112);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCorrugatedRoofTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(x, 0, 3, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + 4, 0, 3, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 4 Distinct Procedural Nepali Building Facade Textures:
 * 0 = Painted stucco & shuttered ground-floor bazaar
 * 1 = Exposed red/terracotta Nepali brick + concrete lintels
 * 2 = Modern commercial glass curtain strip & tile
 * 3 = Weathered concrete townhouse with recessed balcony grilles
 */
function createFacadeTexture(variant: 0 | 1 | 2 | 3): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRandom(500 + variant * 97);

  if (variant === 1) {
    // Authentic Nepali red/terracotta brickwork
    ctx.fillStyle = '#c8836b';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 12) {
      const off = (y / 12) % 2 === 0 ? 0 : 12;
      for (let x = -12; x < 268; x += 24) {
        const shade = Math.floor(rng() * 26 - 13);
        ctx.fillStyle = `rgb(${182 + shade},${106 + shade},${82 + shade})`;
        ctx.fillRect(x + off + 1, y + 1, 22, 10);
      }
    }
    // Concrete floor slabs
    ctx.fillStyle = '#dfd8cd';
    ctx.fillRect(0, 82, 256, 8);
    ctx.fillRect(0, 168, 256, 9);
  } else if (variant === 2) {
    // Modern commercial tiled facade
    ctx.fillStyle = '#e5ebf0';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.24)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 80, 256, 6);
    ctx.fillRect(0, 166, 256, 8);
  } else if (variant === 3) {
    // Weathered cement concrete plaster with grime streaks
    ctx.fillStyle = '#d4d0c7';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(90,85,78,0.16)' : 'rgba(255,252,245,0.14)';
      ctx.fillRect(rng() * 256, rng() * 256, 3 + rng() * 6, 4 + rng() * 14);
    }
    ctx.fillStyle = 'rgba(68, 64, 58, 0.32)';
    ctx.fillRect(0, 82, 256, 7);
    ctx.fillRect(0, 168, 256, 8);
  } else {
    // Classic painted Nepali stucco bazaar
    ctx.fillStyle = '#f6f1e7';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(110, 96, 78, 0.24)';
    ctx.fillRect(0, 82, 256, 6);
    ctx.fillRect(0, 168, 256, 7);
    // Subtle weathering under roof parapet
    const topAO = ctx.createLinearGradient(0, 0, 0, 24);
    topAO.addColorStop(0, 'rgba(55, 48, 40, 0.22)');
    topAO.addColorStop(1, 'rgba(55, 48, 40, 0)');
    ctx.fillStyle = topAO;
    ctx.fillRect(0, 0, 256, 24);
  }

  // Ground-floor rolling metal shutters (on ALL variants for true bazaar feel!)
  for (let s = 0; s < 3; s++) {
    const sx = 10 + s * 80;
    const isOpen = variant !== 3 && s === 1 && rng() > 0.35;
    ctx.fillStyle = isOpen ? '#2b241d' : s % 2 === 0 ? '#3b4656' : '#4a5568';
    ctx.fillRect(sx, 184, 68, 70);
    if (isOpen) {
      // Warm interior shop glow
      ctx.fillStyle = 'rgba(253, 210, 130, 0.45)';
      ctx.fillRect(sx + 6, 194, 56, 52);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let ry = 189; ry < 252; ry += 6) {
        ctx.fillRect(sx + 2, ry, 64, 2);
      }
    }
    ctx.strokeStyle = 'rgba(15,23,42,0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx, 184, 68, 70);
  }

  // Upper floor windows / modern strip glass
  if (variant === 2) {
    for (const yBase of [18, 102]) {
      ctx.fillStyle = '#0f2942';
      ctx.fillRect(10, yBase, 236, 48);
      ctx.fillStyle = '#60a5fa';
      ctx.globalAlpha = 0.28;
      ctx.fillRect(14, yBase + 4, 228, 22);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
      ctx.lineWidth = 2;
      for (let gx = 48; gx < 246; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, yBase);
        ctx.lineTo(gx, yBase + 48);
        ctx.stroke();
      }
    }
  } else {
    for (const yBase of [18, 104]) {
      for (let col = 0; col < 4; col++) {
        const x = 14 + col * 60;
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(x, yBase, 38, 46);
        ctx.fillStyle = '#93c5fd';
        ctx.globalAlpha = 0.22;
        ctx.fillRect(x + 3, yBase + 3, 32, 20);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(245, 242, 235, 0.62)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, yBase, 38, 46);
        // Window grille bars
        ctx.beginPath();
        ctx.moveTo(x + 19, yBase);
        ctx.lineTo(x + 19, yBase + 46);
        ctx.moveTo(x, yBase + 23);
        ctx.lineTo(x + 38, yBase + 23);
        ctx.stroke();
      }
      // Subtle balcony ledge shadow
      ctx.fillStyle = 'rgba(30, 26, 20, 0.25)';
      ctx.fillRect(0, yBase + 52, 256, 4);
    }
  }

  // Bottom ambient occlusion darkening right where building meets the street
  const botAO = ctx.createLinearGradient(0, 224, 0, 256);
  botAO.addColorStop(0, 'rgba(0,0,0,0)');
  botAO.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = botAO;
  ctx.fillRect(0, 224, 256, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft rounded-rect / radial contact shadow decal texture */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  grad.addColorStop(0, 'rgba(18, 16, 12, 0.56)');
  grad.addColorStop(0.58, 'rgba(20, 18, 14, 0.34)');
  grad.addColorStop(1, 'rgba(20, 18, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * 5) Cloud-Textured Sky Dome Shader (soft golden-lit wispy clouds drifting over eastern Nepal!)
 */
function createSkyDome(): THREE.Mesh {
  const geom = new THREE.SphereGeometry(2650, 32, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      topColor: { value: new THREE.Color('#2c629c') },
      midColor: { value: new THREE.Color('#cfdfe8') },
      bottomColor: { value: new THREE.Color('#f7cfa0') },
      cloudColor: { value: new THREE.Color('#fff5e4') },
      cloudOpacity: { value: 0.58 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      uniform vec3 cloudColor;
      uniform float cloudOpacity;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float h = vDir.y;
        vec3 col = h > 0.09
          ? mix(midColor, topColor, smoothstep(0.09, 0.68, h))
          : mix(bottomColor, midColor, smoothstep(-0.08, 0.14, h));

        // Warm sun glow near southwest golden-hour horizon
        vec3 sunDir = normalize(vec3(-0.62, 0.24, 0.74));
        float sunAmt = max(dot(vDir, sunDir), 0.0);
        col += vec3(1.0, 0.82, 0.55) * pow(sunAmt, 8.0) * 0.34;
        col += vec3(1.0, 0.94, 0.82) * pow(sunAmt, 90.0) * 0.65;

        // Soft drifting clouds across sky hemisphere
        if (h > 0.02) {
          vec2 uv = vDir.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          float c = fbm(uv);
          float mask = smoothstep(0.46, 0.78, c) * smoothstep(0.02, 0.18, h) * smoothstep(0.95, 0.35, h);
          vec3 cCol = mix(cloudColor, vec3(1.0, 0.86, 0.68), pow(sunAmt, 3.0) * 0.5);
          col = mix(col, cCol, mask * cloudOpacity);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geom, mat);
}

/** Distant low-poly horizon tree-line + eastern Nepal foothills silhouette to the North (-Z) */
function createHorizonSilhouette(radius: number): THREE.Group {
  const g = new THREE.Group();
  const rng = seededRandom(8888);

  // 360° distant tree line ring so the flat Terai horizon never cuts off abruptly
  const treeCount = 120;
  const ringGeo = new THREE.DodecahedronGeometry(26, 0);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x6b7f5a });
  const ringInst = new THREE.InstancedMesh(ringGeo, ringMat, treeCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2;
    const dist = radius + 240 + rng() * 140;
    const hScale = 0.6 + rng() * 0.9;
    dummy.position.set(Math.cos(a) * dist, 10 * hScale, Math.sin(a) * dist);
    dummy.scale.set(1.5 + rng(), hScale, 1.5);
    dummy.rotation.y = rng() * Math.PI;
    dummy.updateMatrix();
    ringInst.setMatrixAt(i, dummy.matrix);
  }
  ringInst.instanceMatrix.needsUpdate = true;
  g.add(ringInst);

  // Distant blue-violet Churia / Ilam eastern hills stretching along the northern horizon (-Z)
  const buildHillRange = (dist: number, baseH: number, color: number, seed: number) => {
    const hRng = seededRandom(seed);
    const segs = 48;
    const arcSpan = Math.PI * 1.15;
    const startA = -Math.PI * 0.5 - arcSpan * 0.5;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = startA + t * arcSpan;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const edgeFade = Math.sin(t * Math.PI);
      const ridge =
        baseH *
        edgeFade *
        (0.5 + 0.35 * Math.sin(t * 13 + seed) + 0.28 * hRng());
      positions.push(x, -10, z);
      positions.push(x, ridge, z);
      if (i < segs) {
        const idx = i * 2;
        indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true }),
    );
    return mesh;
  };

  // Two layered atmospheric foothill silhouettes north of Birtamode
  g.add(buildHillRange(2220, 210, 0x8ea0b2, 17));
  g.add(buildHillRange(2060, 130, 0x7b8c98, 31));
  return g;
}

function createSignTexture(sign: { en: string; ne: string; bg: string; fg: string }): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = sign.bg;
  ctx.fillRect(0, 0, 256, 72);
  ctx.strokeStyle = sign.fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 64);

  ctx.fillStyle = sign.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 21px "DM Sans", sans-serif';
  ctx.fillText(sign.en, 128, 25);
  ctx.font = '600 18px sans-serif';
  ctx.fillText(sign.ne, 128, 51);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNameplateSprite(name: string, nepaliName: string, accentHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const pad = 10;
  const r = 24;
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(512 - pad - r, pad);
  ctx.quadraticCurveTo(512 - pad, pad, 512 - pad, pad + r);
  ctx.lineTo(512 - pad, 100 - r);
  ctx.quadraticCurveTo(512 - pad, 100, 512 - pad - r, 100);
  ctx.lineTo(270, 100);
  ctx.lineTo(256, 120);
  ctx.lineTo(242, 100);
  ctx.lineTo(pad + r, 100);
  ctx.quadraticCurveTo(pad, 100, pad, 100 - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shortName = name
    .replace('Medical College Teaching Hospital', 'Hospital')
    .replace('English Higher Secondary School', 'Eng. H.S.S.')
    .replace('English Boarding Secondary School', 'Eng. Boarding')
    .replace('Progressive English School', 'Progressive')
    .replace('Secondary School & Indreni Campus', '& Indreni Campus')
    .replace('Secondary School', 'Sec. School');
  ctx.font = shortName.length > 26 ? 'bold 23px "DM Sans", sans-serif' : 'bold 28px "DM Sans", sans-serif';
  ctx.fillText(shortName, 256, 40);

  ctx.fillStyle = '#fde68a';
  ctx.font = '600 22px sans-serif';
  ctx.fillText(nepaliName, 256, 73);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
  );
  sprite.scale.set(28, 7, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function makeRibbonSegment(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  width: number,
  y: number,
  uvScaleLen: number,
): THREE.BufferGeometry {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  const nx = (-dz / len) * (width * 0.5);
  const nz = (dx / len) * (width * 0.5);
  const vMax = len / uvScaleLen;

  const positions = new Float32Array([
    ax - nx, y, az - nz,
    ax + nx, y, az + nz,
    bx - nx, y, bz - nz,
    bx + nx, y, bz + nz,
  ]);
  const normals = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
  const uvs = new Float32Array([0, 0, 1, 0, 0, vMax, 1, vMax]);
  const indices = [0, 2, 1, 1, 2, 3];

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

function createPitchedRoofGeometry(): THREE.BufferGeometry {
  const hw = 0.54;
  const hd = 0.54;
  const h = 1.0;
  const positions = new Float32Array([
    -hw, 0, -hd,  0, h, -hd,   -hw, 0, hd,
    -hw, 0, hd,   0, h, -hd,    0, h, hd,
    0, h, -hd,    hw, 0, -hd,   0, h, hd,
    0, h, hd,     hw, 0, -hd,   hw, 0, hd,
    -hw, 0, hd,   0, h, hd,     hw, 0, hd,
    hw, 0, -hd,   0, h, -hd,   -hw, 0, -hd,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 0, 1,
    0, 1, 1, 0, 1, 1,
    0, 0, 1, 0, 0, 1,
    0, 1, 1, 0, 1, 1,
    0, 0, 0.5, 1, 1, 0,
    0, 0, 0.5, 1, 1, 0,
  ]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

function createCrossSign(size: number, color: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  g.add(
    new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.32, 0.4), mat),
    new THREE.Mesh(new THREE.BoxGeometry(size * 0.32, size, 0.4), mat),
  );
  return g;
}

function createParkedBus(color: number, accent: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 2.75, 9.6),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45 }),
  );
  body.position.y = 1.95;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.42, 9.64),
    new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4 }),
  );
  stripe.position.y = 1.45;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(2.61, 0.9, 8.6),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.4 }),
  );
  glass.position.y = 2.45;
  g.add(body, stripe, glass);
  const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.34, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  for (const [wx, wz] of [
    [-1.25, 2.8],
    [1.25, 2.8],
    [-1.25, -2.8],
    [1.25, -2.8],
  ]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.52, wz);
    g.add(w);
  }
  return g;
}

function createTargetRingGroup(colorHex: number): THREE.Group {
  const group = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 5.6, 36),
    new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = 0.28;
  outer.name = 'ringOuter';
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(4.4, 32),
    new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.24 }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.25;
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 3.8, 30, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  pillar.position.y = 15;
  pillar.name = 'pillar';
  group.add(outer, disc, pillar);
  group.visible = false;
  return group;
}

function createWaitingNpc(shirtColor: number): THREE.Group {
  const g = new THREE.Group();
  const pants = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.78, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }),
  );
  pants.position.y = 0.39;
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.74, 0.34),
    new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 }),
  );
  torso.position.y = 1.15;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xc99672, roughness: 0.65 }),
  );
  head.position.y = 1.76;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 }),
  );
  hair.position.y = 1.79;
  const armGeo = new THREE.BoxGeometry(0.16, 0.62, 0.16);
  const armMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });
  const armL = new THREE.Mesh(armGeo, armMat);
  armL.position.set(-0.38, 1.12, 0);
  const armR = new THREE.Mesh(armGeo, armMat);
  armR.position.set(0.38, 1.38, 0.12);
  armR.rotation.x = -0.8;
  armR.rotation.z = -0.35;
  g.add(pants, torso, head, hair, armL, armR);
  return g;
}

function createKhanepaniWaterTower(): THREE.Group {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe2c75a, roughness: 0.72 });
  const greenTankMat = new THREE.MeshStandardMaterial({ color: 0x4f7f56, roughness: 0.6 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xc9d1c8, roughness: 0.7 });
  const lawn = new THREE.Mesh(
    new THREE.CircleGeometry(14, 24),
    new THREE.MeshStandardMaterial({ color: 0x5c8b43, roughness: 0.95 }),
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = 0.08;
  g.add(lawn);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 19, 6), yellowMat);
    leg.position.set(Math.cos(a) * 4.4, 9.5, Math.sin(a) * 4.4);
    g.add(leg);
  }
  for (const ry of [6, 12, 17.5]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.3, 6, 16), yellowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    g.add(ring);
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 5.4, 5.8, 18), greenTankMat);
  tank.position.y = 21.8;
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 6.2, 1.4, 18), capMat);
  dome.position.y = 25.4;
  g.add(tank, dome);
  return g;
}

export function buildBirtamodeWorld(
  roads: WorldRoad[],
  osmBuildings: WorldBuilding[],
  discoveredIds: Set<string>,
): WorldHandles {
  const root = new THREE.Group();
  const colliders: BuildingCollider[] = [];
  const streetLightMaterials: THREE.MeshStandardMaterial[] = [];
  const landmarkBeacons = new Map<
    string,
    { beam: THREE.Mesh; ring: THREE.Mesh; sprite: THREE.Sprite }
  >();
  const chargingPads: Array<{
    def: ChargingStationDef;
    ring: THREE.Mesh;
    glow: THREE.Mesh;
  }> = [];

  // 5) Cloud-Textured Sky Dome + Distant Horizon Silhouette & Northern Eastern Hills
  const skyDome = createSkyDome();
  root.add(skyDome);
  root.add(createHorizonSilhouette(WORLD_RADIUS));

  // 1) Real Satellite-Style Urban Base Map Ground (aligned to OSM roads!)
  const mapRadius = WORLD_RADIUS + 460;
  const urbanGroundTex = createUrbanBaseMapTexture(roads, mapRadius);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(mapRadius * 2, mapRadius * 2),
    new THREE.MeshStandardMaterial({
      map: urbanGroundTex,
      roughness: 0.96,
      metalness: 0,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  root.add(ground);

  // Subtle soft distant Terai apron outside base map blending into fog
  const outerApron = new THREE.Mesh(
    new THREE.RingGeometry(mapRadius - 20, mapRadius + 900, 48),
    new THREE.MeshBasicMaterial({ color: 0x9aa179 }),
  );
  outerApron.rotation.x = -Math.PI / 2;
  outerApron.position.y = -0.15;
  root.add(outerApron);

  // --- Shared Baked Contact Shadow Layer (GPU-cheap massive depth boost!) ---
  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const addBlobShadow = (x: number, z: number, sx: number, sz: number, angle = 0) => {
    // Shift slightly opposite warm afternoon sun (to the NE)
    dummy.position.set(x + 2.2, 0.102, z - 2.0);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(sx * 1.24, 1, sz * 1.24);
    dummy.updateMatrix();
    shadowMatrices.push(dummy.matrix.clone());
  };

  // --- 4) Upgraded Weathered Asphalt Roads, Raised Sidewalks, Medians & Zebra Crossings ---
  const primaryGeoms: THREE.BufferGeometry[] = [];
  const secondaryGeoms: THREE.BufferGeometry[] = [];
  const localGeoms: THREE.BufferGeometry[] = [];
  const sidewalkGeoms: THREE.BufferGeometry[] = [];

  const addJointDisc = (list: THREE.BufferGeometry[], x: number, z: number, r: number, y: number) => {
    const disc = new THREE.CircleGeometry(r, 12);
    disc.rotateX(-Math.PI / 2);
    disc.translate(x, y, z);
    list.push(disc);
  };

  interface RoadSeg {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    halfW: number;
  }
  const roadSegs: RoadSeg[] = [];

  const medianCurbMat = new THREE.MeshStandardMaterial({
    map: createMedianCurbTexture(),
    roughness: 0.84,
  });
  const medianLawnMat = new THREE.MeshStandardMaterial({ color: 0x457938, roughness: 0.94 });
  const medianMatrices: THREE.Matrix4[] = [];
  const medianLawnMatrices: THREE.Matrix4[] = [];
  const medianShrubMatrices: THREE.Matrix4[] = [];
  const zebraMatrices: THREE.Matrix4[] = [];

  for (const road of roads) {
    const isPrimary = road.roadClass === 'primary';
    const isSecondary = road.roadClass === 'secondary';
    const target = isPrimary ? primaryGeoms : isSecondary ? secondaryGeoms : localGeoms;
    const y = isPrimary ? 0.14 : isSecondary ? 0.125 : 0.11;
    const uvLen = isPrimary ? 16 : 12;

    for (let i = 0; i < road.points.length; i++) {
      const p = road.points[i];
      if (i > 0) {
        const prev = road.points[i - 1];
        const dx = p.x - prev.x;
        const dz = p.z - prev.z;
        const segLen = Math.hypot(dx, dz);
        if (segLen > 0.5) {
          target.push(makeRibbonSegment(prev.x, prev.z, p.x, p.z, road.width, y, uvLen));
          roadSegs.push({ ax: prev.x, az: prev.z, bx: p.x, bz: p.z, halfW: road.width * 0.5 });

          // Raised concrete sidewalks & curbs
          if (road.roadClass !== 'local') {
            sidewalkGeoms.push(
              makeRibbonSegment(prev.x, prev.z, p.x, p.z, road.width + 5.2, 0.095, 10),
            );
          }

          if (isPrimary && segLen > 32) {
            const angle = Math.atan2(dx, dz);
            const mx = (prev.x + p.x) * 0.5;
            const mz = (prev.z + p.z) * 0.5;
            if (Math.hypot(mx, mz) > 36) {
              const medLen = Math.max(8, segLen - 26);
              dummy.position.set(mx, 0.28, mz);
              dummy.rotation.set(0, angle, 0);
              dummy.scale.set(1.25, 0.28, medLen);
              dummy.updateMatrix();
              medianMatrices.push(dummy.matrix.clone());

              dummy.position.set(mx, 0.43, mz);
              dummy.scale.set(0.86, 0.06, medLen - 0.6);
              dummy.updateMatrix();
              medianLawnMatrices.push(dummy.matrix.clone());

              const bushCount = Math.max(1, Math.floor(medLen / 9));
              for (let b = 0; b < bushCount; b++) {
                const bt = (b + 0.5) / bushCount - 0.5;
                dummy.position.set(
                  mx + (dx / segLen) * bt * (medLen - 3),
                  0.74,
                  mz + (dz / segLen) * bt * (medLen - 3),
                );
                dummy.rotation.set(0, b * 1.1, 0);
                dummy.scale.set(0.55, 0.5, 0.55);
                dummy.updateMatrix();
                medianShrubMatrices.push(dummy.matrix.clone());
              }
            }

            // Zebra crossings near intersections
            for (const frac of [0.1, 0.9]) {
              const zx = prev.x + dx * frac;
              const zz = prev.z + dz * frac;
              if (Math.hypot(zx, zz) > 19) {
                dummy.position.set(zx, 0.155, zz);
                dummy.rotation.set(-Math.PI / 2, 0, -angle);
                dummy.scale.set(road.width * 0.92, 4.2, 1);
                dummy.updateMatrix();
                zebraMatrices.push(dummy.matrix.clone());
              }
            }
          }
        }
      }
      addJointDisc(target, p.x, p.z, road.width * 0.5, y);
      if (road.roadClass !== 'local') {
        addJointDisc(sidewalkGeoms, p.x, p.z, road.width * 0.5 + 2.6, 0.095);
      }
    }
  }

  // Wide paved Mukti Chowk junction apron with crisp circular asphalt border
  const muktiApron = new THREE.Mesh(
    new THREE.CircleGeometry(28.5, 36),
    new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.9 }),
  );
  muktiApron.rotation.x = -Math.PI / 2;
  muktiApron.position.set(0, 0.132, 0);
  root.add(muktiApron);

  const muktiSidewalkRing = new THREE.Mesh(
    new THREE.RingGeometry(28.5, 32, 36),
    new THREE.MeshStandardMaterial({ map: createSidewalkTexture(), roughness: 0.92 }),
  );
  muktiSidewalkRing.rotation.x = -Math.PI / 2;
  muktiSidewalkRing.position.set(0, 0.1, 0);
  root.add(muktiSidewalkRing);

  const mergeAndAdd = (geoms: THREE.BufferGeometry[], mat: THREE.Material) => {
    if (geoms.length === 0) return;
    const merged = mergeGeometries(geoms, false);
    if (merged) root.add(new THREE.Mesh(merged, mat));
    for (const g of geoms) g.dispose();
  };

  mergeAndAdd(
    sidewalkGeoms,
    new THREE.MeshStandardMaterial({ map: createSidewalkTexture(), roughness: 0.92 }),
  );
  mergeAndAdd(localGeoms, new THREE.MeshStandardMaterial({ map: createAsphaltTexture(false, false), roughness: 0.9 }));
  mergeAndAdd(secondaryGeoms, new THREE.MeshStandardMaterial({ map: createAsphaltTexture(false, true), roughness: 0.88 }));
  mergeAndAdd(primaryGeoms, new THREE.MeshStandardMaterial({ map: createAsphaltTexture(true, false), roughness: 0.85 }));

  if (medianMatrices.length > 0) {
    const medInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), medianCurbMat, medianMatrices.length);
    const lawnInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), medianLawnMat, medianLawnMatrices.length);
    medianMatrices.forEach((m, i) => medInst.setMatrixAt(i, m));
    medianLawnMatrices.forEach((m, i) => lawnInst.setMatrixAt(i, m));
    medInst.instanceMatrix.needsUpdate = true;
    lawnInst.instanceMatrix.needsUpdate = true;
    root.add(medInst, lawnInst);
  }
  if (medianShrubMatrices.length > 0) {
    const bushInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.9, 0),
      new THREE.MeshStandardMaterial({ color: 0x3b6e2d, roughness: 0.9 }),
      medianShrubMatrices.length,
    );
    medianShrubMatrices.forEach((m, i) => bushInst.setMatrixAt(i, m));
    bushInst.instanceMatrix.needsUpdate = true;
    root.add(bushInst);
  }
  // Extra 4 crosswalks right at Mukti Chowk approaches
  for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
    dummy.position.set(Math.sin(ang) * 20, 0.158, Math.cos(ang) * 20);
    dummy.rotation.set(-Math.PI / 2, 0, -ang);
    dummy.scale.set(12.2, 4.0, 1);
    dummy.updateMatrix();
    zebraMatrices.push(dummy.matrix.clone());
  }
  if (zebraMatrices.length > 0) {
    const zInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: createZebraTexture(), transparent: true, depthWrite: false }),
      zebraMatrices.length,
    );
    zebraMatrices.forEach((m, i) => zInst.setMatrixAt(i, m));
    zInst.instanceMatrix.needsUpdate = true;
    root.add(zInst);
  }

  // Bus Park wide concrete bay
  const busParkLm = LANDMARKS.find((l) => l.id === 'birtamode-bus-park')!;
  const busApron = new THREE.Mesh(
    new THREE.PlaneGeometry(58, 44),
    new THREE.MeshStandardMaterial({ color: 0x56595c, roughness: 0.92 }),
  );
  busApron.rotation.x = -Math.PI / 2;
  busApron.position.set(busParkLm.position.x + 8, 0.092, busParkLm.position.z - 2);
  root.add(busApron);

  const isClearForStructure = (x: number, z: number, pad: number): boolean => {
    if (Math.hypot(x, z) < 28 + pad) return false;
    if (
      Math.abs(x - (busParkLm.position.x + 8)) < 29 + pad &&
      Math.abs(z - (busParkLm.position.z - 2)) < 22 + pad
    ) {
      return false;
    }
    if (Math.hypot(x - -210, z - -145) < 19 + pad) return false;
    for (const st of CHARGING_STATIONS) {
      if (Math.hypot(x - st.position.x, z - st.position.z) < st.radius + 5 + pad) return false;
    }
    for (const lm of LANDMARKS) {
      const lmClear = lm.kind === 'school' || lm.kind === 'college' ? 21 : 11;
      if (Math.hypot(x - lm.position.x, z - lm.position.z) < lmClear + pad * 0.45) return false;
    }
    for (const seg of roadSegs) {
      if (pointToSegmentDistance(x, z, seg.ax, seg.az, seg.bx, seg.bz) < seg.halfW + pad) {
        return false;
      }
    }
    return true;
  };

  // --- 2) 5x Building Density with 4 Procedural Facades & Rooftop Details ---
  type RoofStyle = 'flat' | 'blue' | 'blueAlt' | 'rust' | 'red' | 'green';
  interface BuildingSpec {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    angle: number;
    color: number;
    facadeVariant: 0 | 1 | 2 | 3;
    roof: RoofStyle;
    hasAwning: boolean;
    hasWaterTank: boolean;
    tankColor: number;
    hasSolar: boolean;
    hasStairBox: boolean;
    signIndex: number;
  }

  const buildingSpecs: BuildingSpec[] = [];
  const rng = seededRandom(202699);
  const pickRoof = (): RoofStyle => {
    const r = rng();
    if (r < 0.25) return 'blue';
    if (r < 0.4) return 'blueAlt';
    if (r < 0.56) return 'rust';
    if (r < 0.62) return 'red';
    if (r < 0.68) return 'green';
    return 'flat';
  };
  const pickTankColor = (): number => {
    const r = rng();
    if (r < 0.42) return 0x16a34a;
    if (r < 0.74) return 0x1d4ed8;
    return 0x1f2937;
  };
  const pickFacade = (): 0 | 1 | 2 | 3 => {
    const r = rng();
    if (r < 0.36) return 0; // painted stucco bazaar
    if (r < 0.58) return 1; // Nepali red brick
    if (r < 0.76) return 2; // modern commercial glass/tile
    return 3; // weathered concrete townhouse
  };

  const specialLandmarkCoords = [
    LANDMARKS.find((l) => l.id === 'bc-hospital')!.position,
    LANDMARKS.find((l) => l.id === 'kankai-hospital')!.position,
    LANDMARKS.find((l) => l.id === 'hanuman-central')!.position,
  ];

  // Include OSM building footprints
  for (const b of osmBuildings) {
    if (specialLandmarkCoords.some((p) => Math.hypot(p.x - b.center.x, p.z - b.center.z) < 28)) {
      continue;
    }
    const maxW = Math.min(26, Math.max(8, b.radius * 1.4));
    const maxD = Math.min(22, Math.max(7, b.radius * 1.1));
    if (!isClearForStructure(b.center.x, b.center.z, Math.min(maxW, maxD) * 0.38)) continue;
    let angle = 0;
    if (b.polygon.length >= 2) {
      angle = Math.atan2(b.polygon[1].x - b.polygon[0].x, b.polygon[1].z - b.polygon[0].z);
    }
    const roof = pickRoof();
    buildingSpecs.push({
      x: b.center.x,
      z: b.center.z,
      w: maxW,
      d: maxD,
      h: Math.min(21, Math.max(7.2, b.height)),
      angle,
      color: BUILDING_PALETTE[Math.floor(rng() * BUILDING_PALETTE.length)],
      facadeVariant: pickFacade(),
      roof,
      hasAwning: rng() > 0.25,
      hasWaterTank: true,
      tankColor: pickTankColor(),
      hasSolar: roof === 'flat' && rng() > 0.45,
      hasStairBox: roof === 'flat' && rng() > 0.35,
      signIndex: rng() > 0.38 ? Math.floor(rng() * SHOP_SIGNS.length) : -1,
    });
  }

  const placedCenters: Array<{ x: number; z: number; r: number }> = buildingSpecs.map((s) => ({
    x: s.x,
    z: s.z,
    r: Math.hypot(s.w, s.d) * 0.42,
  }));

  const tryAddBuilding = (
    bx: number,
    bz: number,
    w: number,
    d: number,
    stories: number,
    angle: number,
    isRoadFront: boolean,
  ): boolean => {
    if (Math.hypot(bx, bz) > WORLD_RADIUS - 85) return false;
    if (!isClearForStructure(bx, bz, Math.min(w, d) * 0.45 + 1.2)) return false;
    const r = Math.hypot(w, d) * 0.4;
    for (let i = 0; i < placedCenters.length; i++) {
      const pc = placedCenters[i];
      if (Math.hypot(pc.x - bx, pc.z - bz) < pc.r + r - 1.6) return false;
    }
    if (specialLandmarkCoords.some((p) => Math.hypot(p.x - bx, p.z - bz) < 31)) return false;

    placedCenters.push({ x: bx, z: bz, r });
    const roof = pickRoof();
    buildingSpecs.push({
      x: bx,
      z: bz,
      w,
      d,
      h: stories * 3.8 + rng() * 1.4,
      angle,
      color: BUILDING_PALETTE[Math.floor(rng() * BUILDING_PALETTE.length)],
      facadeVariant: pickFacade(),
      roof,
      hasAwning: isRoadFront && rng() > 0.22,
      hasWaterTank: true,
      tankColor: pickTankColor(),
      hasSolar: roof === 'flat' && rng() > 0.48,
      hasStairBox: roof === 'flat' && rng() > 0.36,
      signIndex: isRoadFront && rng() > 0.28 ? Math.floor(rng() * SHOP_SIGNS.length) : -1,
    });
    return true;
  };

  // A) Tightly packed dual-row roadside shopfronts along ALL roads!
  for (const road of roads) {
    const step = road.roadClass === 'primary' ? 12.5 : road.roadClass === 'secondary' ? 14.5 : 16.5;
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 12) continue;
      const tx = dx / segLen;
      const tz = dz / segLen;
      const nx = -tz;
      const nz = tx;
      const angle = Math.atan2(dx, dz);

      const count = Math.max(1, Math.floor(segLen / step));
      for (let k = 0; k < count; k++) {
        const distAlong = (k + 0.5) * (segLen / count);
        for (const side of [-1, 1]) {
          // Row 1: tightly packed street-facing commercial buildings
          const w = 9 + rng() * 6.5;
          const d = 9 + rng() * 6.5;
          const setback = road.width * 0.5 + d * 0.5 + 2.6 + rng() * 1.4;
          const bx = a.x + tx * distAlong + nx * side * setback;
          const bz = a.z + tz * distAlong + nz * side * setback;
          const stories =
            road.roadClass === 'primary'
              ? 3 + Math.floor(rng() * 3)
              : 2 + Math.floor(rng() * 3);
          tryAddBuilding(bx, bz, w, d, stories, angle + (side === -1 ? Math.PI : 0), true);

          // Row 2: dense interior neighborhood behind street fronts
          if (road.roadClass !== 'local' && rng() > 0.25) {
            const w2 = 10 + rng() * 8;
            const d2 = 10 + rng() * 8;
            const setback2 = setback + d * 0.5 + d2 * 0.5 + 2.5 + rng() * 3.5;
            tryAddBuilding(
              a.x + tx * distAlong + nx * side * setback2,
              a.z + tz * distAlong + nz * side * setback2,
              w2,
              d2,
              2 + Math.floor(rng() * 3),
              angle + (side === -1 ? Math.PI : 0),
              false,
            );
          }
        }
      }
    }
  }

  // B) Dense interior urban-block infill grid across central Birtamode (eliminates empty space!)
  const maxBuildings = 1550;
  for (let gx = -920; gx <= 920 && buildingSpecs.length < maxBuildings; gx += 21) {
    for (let gz = -760; gz <= 760 && buildingSpecs.length < maxBuildings; gz += 21) {
      const dist = Math.hypot(gx, gz);
      if (dist > 960) continue;
      // Slightly more sparse on outer edge for organic town fade into fields
      if (dist > 620 && rng() > 0.52) continue;
      if (rng() > 0.84) continue;
      const jx = gx + (rng() - 0.5) * 8;
      const jz = gz + (rng() - 0.5) * 8;
      const w = 9 + rng() * 9;
      const d = 9 + rng() * 9;
      const stories = dist < 380 ? 2 + Math.floor(rng() * 4) : 2 + Math.floor(rng() * 2);
      const ang = Math.floor(rng() * 2) * (Math.PI * 0.5) + (rng() - 0.5) * 0.14;
      tryAddBuilding(jx, jz, w, d, stories, ang, false);
    }
  }

  const finalBuildings = buildingSpecs.slice(0, maxBuildings);

  // Group buildings by their 4 procedural facade textures (only 4 draw calls total!)
  const facadeBuckets: BuildingSpec[][] = [[], [], [], []];
  for (const b of finalBuildings) facadeBuckets[b.facadeVariant].push(b);

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const tempColor = new THREE.Color();

  for (let v = 0; v < 4; v++) {
    const list = facadeBuckets[v];
    if (list.length === 0) continue;
    const mat = new THREE.MeshStandardMaterial({
      map: createFacadeTexture(v as 0 | 1 | 2 | 3),
      roughness: v === 2 ? 0.45 : 0.86,
      metalness: v === 2 ? 0.25 : 0.04,
    });
    const inst = new THREE.InstancedMesh(boxGeo, mat, list.length);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      dummy.position.set(b.x, b.h * 0.5, b.z);
      dummy.rotation.set(0, b.angle, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, tempColor.setHex(b.color));
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
  }

  // Rooftop slabs & parapet walls on EVERY building
  const parapetInst = new THREE.InstancedMesh(
    boxGeo,
    new THREE.MeshStandardMaterial({ color: 0xcdc6ba, roughness: 0.92 }),
    finalBuildings.length,
  );
  const tinSpecs = finalBuildings.filter((b) => b.roof !== 'flat');
  const tinInst = new THREE.InstancedMesh(
    createPitchedRoofGeometry(),
    new THREE.MeshStandardMaterial({
      map: createCorrugatedRoofTexture(),
      roughness: 0.52,
      metalness: 0.24,
    }),
    Math.max(1, tinSpecs.length),
  );
  const tankInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.65, 0.65, 1.38, 8),
    new THREE.MeshStandardMaterial({ roughness: 0.48 }),
    Math.max(1, finalBuildings.length),
  );
  const solarSpecs = finalBuildings.filter((b) => b.hasSolar);
  const solarInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.6, 0.1, 1.65),
    new THREE.MeshStandardMaterial({ color: 0x0f2a52, metalness: 0.72, roughness: 0.22 }),
    Math.max(1, solarSpecs.length),
  );
  const stairSpecs = finalBuildings.filter((b) => b.hasStairBox);
  const stairInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.8, 2.4, 2.8),
    new THREE.MeshStandardMaterial({ color: 0xded7cb, roughness: 0.88 }),
    Math.max(1, stairSpecs.length),
  );
  const awningSpecs = finalBuildings.filter((b) => b.hasAwning);
  const awningInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.18, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.68 }),
    Math.max(1, awningSpecs.length),
  );

  const signTextures = SHOP_SIGNS.map(createSignTexture);
  const signMatrices: THREE.Matrix4[][] = SHOP_SIGNS.map(() => []);

  let tinIdx = 0;
  let tankIdx = 0;
  let solarIdx = 0;
  let stairIdx = 0;
  let awningIdx = 0;

  for (let i = 0; i < finalBuildings.length; i++) {
    const b = finalBuildings[i];

    // Grounded soft contact shadow under EVERY building!
    addBlobShadow(b.x, b.z, b.w, b.d, b.angle);

    // Parapet slab trim
    dummy.position.set(b.x, b.h + 0.32, b.z);
    dummy.rotation.set(0, b.angle, 0);
    dummy.scale.set(b.w + 0.38, b.roof === 'flat' ? 0.92 : 0.44, b.d + 0.38);
    dummy.updateMatrix();
    parapetInst.setMatrixAt(i, dummy.matrix);

    if (b.roof !== 'flat') {
      dummy.position.set(b.x, b.h + 0.18, b.z);
      dummy.rotation.set(0, b.angle, 0);
      dummy.scale.set(b.w, 1.85 + (i % 3) * 0.55, b.d);
      dummy.updateMatrix();
      tinInst.setMatrixAt(tinIdx, dummy.matrix);
      tinInst.setColorAt(tinIdx, tempColor.setHex(TIN_ROOF_COLORS[b.roof]));
      tinIdx++;
    }

    if (b.hasWaterTank) {
      dummy.position.set(
        b.x + Math.cos(b.angle) * (b.w * 0.22),
        b.h + (b.roof === 'flat' ? 1.15 : 1.75),
        b.z - Math.sin(b.angle) * (b.w * 0.22),
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tankInst.setMatrixAt(tankIdx, dummy.matrix);
      tankInst.setColorAt(tankIdx, tempColor.setHex(b.tankColor));
      tankIdx++;
    }

    if (b.hasStairBox) {
      dummy.position.set(
        b.x - Math.cos(b.angle) * (b.w * 0.18),
        b.h + 1.4,
        b.z + Math.sin(b.angle) * (b.w * 0.18),
      );
      dummy.rotation.set(0, b.angle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stairInst.setMatrixAt(stairIdx++, dummy.matrix);
    }

    if (b.hasSolar) {
      dummy.position.set(
        b.x + Math.sin(b.angle) * (b.w * 0.12),
        b.h + 0.98,
        b.z + Math.cos(b.angle) * (b.w * 0.12),
      );
      dummy.rotation.set(0.34, b.angle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      solarInst.setMatrixAt(solarIdx++, dummy.matrix);
    }

    if (b.hasAwning) {
      const fx = Math.sin(b.angle);
      const fz = Math.cos(b.angle);
      dummy.position.set(
        b.x - fx * (b.d * 0.5 + 0.95),
        3.15,
        b.z - fz * (b.d * 0.5 + 0.95),
      );
      dummy.rotation.set(0.22, b.angle, 0);
      dummy.scale.set(b.w * 0.92, 1, 2.15);
      dummy.updateMatrix();
      awningInst.setMatrixAt(awningIdx, dummy.matrix);
      awningInst.setColorAt(
        awningIdx,
        tempColor.setHex(i % 4 === 0 ? 0x1368c9 : i % 4 === 1 ? 0x9b4f2b : i % 4 === 2 ? 0xb92b27 : 0x0f766e),
      );
      awningIdx++;
    }

    if (b.signIndex >= 0 && b.h >= 6) {
      const fx = Math.sin(b.angle);
      const fz = Math.cos(b.angle);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.angle + Math.PI, 0));
      m.compose(
        new THREE.Vector3(b.x - fx * (b.d * 0.5 + 0.18), 4.38, b.z - fz * (b.d * 0.5 + 0.18)),
        q,
        new THREE.Vector3(Math.min(6.8, b.w * 0.7), 1.85, 1),
      );
      signMatrices[b.signIndex].push(m);
    }

    const radius = Math.hypot(b.w, b.d) * 0.5;
    colliders.push({
      minX: b.x - radius,
      maxX: b.x + radius,
      minZ: b.z - radius,
      maxZ: b.z + radius,
      cx: b.x,
      cz: b.z,
      rx: b.w * 0.5,
      rz: b.d * 0.5,
      angle: b.angle,
      radius,
    });
  }

  parapetInst.instanceMatrix.needsUpdate = true;
  tinInst.count = tinIdx;
  tinInst.instanceMatrix.needsUpdate = true;
  if (tinInst.instanceColor) tinInst.instanceColor.needsUpdate = true;
  tankInst.count = tankIdx;
  tankInst.instanceMatrix.needsUpdate = true;
  if (tankInst.instanceColor) tankInst.instanceColor.needsUpdate = true;
  solarInst.count = solarIdx;
  solarInst.instanceMatrix.needsUpdate = true;
  stairInst.count = stairIdx;
  stairInst.instanceMatrix.needsUpdate = true;
  awningInst.count = awningIdx;
  awningInst.instanceMatrix.needsUpdate = true;
  if (awningInst.instanceColor) awningInst.instanceColor.needsUpdate = true;

  root.add(parapetInst, tinInst, tankInst, solarInst, stairInst, awningInst);

  // Bilingual Nepali/English Signboards
  const signGeo = new THREE.PlaneGeometry(1, 1);
  for (let s = 0; s < SHOP_SIGNS.length; s++) {
    const mats = signMatrices[s];
    if (mats.length === 0) continue;
    const inst = new THREE.InstancedMesh(
      signGeo,
      new THREE.MeshBasicMaterial({ map: signTextures[s] }),
      mats.length,
    );
    mats.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  }

  // Parked roadside scooters/motorbikes
  const bikeMats: THREE.Matrix4[] = [];
  for (const road of roads) {
    if (road.roadClass !== 'primary') continue;
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 30) continue;
      const tx = dx / len;
      const tz = dz / len;
      const nx = -tz;
      const nz = tx;
      const angle = Math.atan2(dx, dz);
      const parkCount = Math.min(10, Math.floor(len / 15));
      for (let k = 0; k < parkCount; k++) {
        const d = 14 + k * ((len - 28) / Math.max(1, parkCount));
        const side = k % 2 === 0 ? 1 : -1;
        const px = a.x + tx * d + nx * side * (road.width * 0.5 + 1.05);
        const pz = a.z + tz * d + nz * side * (road.width * 0.5 + 1.05);
        if (Math.hypot(px, pz) < 28) continue;
        dummy.position.set(px, 0.58, pz);
        dummy.rotation.set(0, angle + Math.PI * 0.36 * side, 0);
        dummy.scale.set(0.42, 0.86, 1.55);
        dummy.updateMatrix();
        bikeMats.push(dummy.matrix.clone());
      }
    }
  }
  if (bikeMats.length > 0) {
    const bInst = new THREE.InstancedMesh(
      boxGeo,
      new THREE.MeshStandardMaterial({ roughness: 0.45 }),
      bikeMats.length,
    );
    const bColors = [0x1f2937, 0xb91c1c, 0x1d4ed8, 0x475569, 0x0f766e];
    bikeMats.forEach((m, i) => {
      bInst.setMatrixAt(i, m);
      bInst.setColorAt(i, tempColor.setHex(bColors[i % bColors.length]));
    });
    bInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    root.add(bInst);
  }

  // --- Dense Roadside & Courtyard Terai Trees + Palms ---
  const treeCoords: Array<{ x: number; z: number; s: number; palm: boolean }> = [];
  // Roadside avenue trees along primary & secondary roads
  for (const road of roads) {
    if (road.roadClass === 'local') continue;
    const interval = road.roadClass === 'primary' ? 28 : 34;
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 22) continue;
      const tx = dx / len;
      const tz = dz / len;
      const nx = -tz;
      const nz = tx;
      const count = Math.floor(len / interval);
      for (let k = 0; k < count; k++) {
        const d = (k + 0.5) * (len / count);
        const side = (i + k) % 2 === 0 ? 1 : -1;
        const x = a.x + tx * d + nx * side * (road.width * 0.5 + 2.3);
        const z = a.z + tz * d + nz * side * (road.width * 0.5 + 2.3);
        if (Math.hypot(x, z) < 32) continue;
        treeCoords.push({ x, z, s: 0.8 + rng() * 0.45, palm: rng() > 0.78 });
      }
    }
  }
  // Scattered courtyard & outskirts trees
  for (let i = 0; i < 420; i++) {
    const rad = 55 + Math.pow(rng(), 0.7) * (WORLD_RADIUS - 80);
    const theta = rng() * Math.PI * 2;
    const x = Math.cos(theta) * rad;
    const z = Math.sin(theta) * rad;
    if (!isClearForStructure(x, z, 3.0)) continue;
    treeCoords.push({ x, z, s: 0.85 + rng() * 0.85, palm: rng() > 0.7 });
  }

  const leafyTrees = treeCoords.filter((t) => !t.palm);
  const palmTrees = treeCoords.filter((t) => t.palm);
  if (leafyTrees.length > 0) {
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.26, 0.44, 4.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 }),
      leafyTrees.length,
    );
    const canopyInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(2.75, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      leafyTrees.length,
    );
    const greens = [0x3b6e2e, 0x497d39, 0x598c44, 0x2f5c27];
    leafyTrees.forEach((t, i) => {
      dummy.position.set(t.x, 2.2 * t.s, t.z);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 5.1 * t.s, t.z);
      dummy.scale.set(t.s * 1.12, t.s * 0.88, t.s * 1.12);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);
      canopyInst.setColorAt(i, tempColor.setHex(greens[i % greens.length]));
      if (i < 280) addBlobShadow(t.x, t.z, 4.4 * t.s, 4.4 * t.s);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    root.add(trunkInst, canopyInst);
  }
  if (palmTrees.length > 0) {
    const pTrunk = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.24, 9.6, 6),
      new THREE.MeshStandardMaterial({ color: 0x735c46, roughness: 0.95 }),
      palmTrees.length,
    );
    const pTop = new THREE.InstancedMesh(
      new THREE.ConeGeometry(2.35, 1.85, 7),
      new THREE.MeshStandardMaterial({ color: 0x407532, roughness: 0.85 }),
      palmTrees.length,
    );
    palmTrees.forEach((t, i) => {
      dummy.position.set(t.x, 4.8 * t.s, t.z);
      dummy.rotation.set(0, i, 0);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      pTrunk.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 9.7 * t.s, t.z);
      dummy.rotation.set(Math.PI, i, 0);
      dummy.scale.set(t.s, t.s * 0.8, t.s);
      dummy.updateMatrix();
      pTop.setMatrixAt(i, dummy.matrix);
    });
    pTrunk.instanceMatrix.needsUpdate = true;
    pTop.instanceMatrix.needsUpdate = true;
    root.add(pTrunk, pTop);
  }

  // --- Utility Poles, Streetlights & Overhead Cables ---
  const poleCoords: Array<{ x: number; z: number; angle: number }> = [];
  for (const road of roads) {
    if (road.roadClass === 'local') continue;
    const interval = road.roadClass === 'primary' ? 38 : 52;
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 22) continue;
      const tx = dx / len;
      const tz = dz / len;
      const nx = -tz;
      const nz = tx;
      const side = i % 2 === 0 ? 1 : -1;
      const angle = Math.atan2(dx, dz);
      const count = Math.max(1, Math.floor(len / interval));
      for (let k = 0; k < count; k++) {
        const d = (k + 0.5) * (len / count);
        const px = a.x + tx * d + nx * side * (road.width * 0.5 + 1.55);
        const pz = a.z + tz * d + nz * side * (road.width * 0.5 + 1.55);
        if (Math.hypot(px, pz) < 20) continue;
        poleCoords.push({
          x: px,
          z: pz,
          angle: side === 1 ? angle + Math.PI / 2 : angle - Math.PI / 2,
        });
      }
    }
  }
  if (poleCoords.length > 0) {
    const poleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.11, 0.16, 7.8, 6),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 }),
      poleCoords.length,
    );
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.18,
      roughness: 0.25,
    });
    streetLightMaterials.push(lampMat);
    const lampInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.95, 0.26, 0.44),
      lampMat,
      poleCoords.length,
    );
    poleCoords.forEach((p, i) => {
      dummy.position.set(p.x, 3.9, p.z);
      dummy.rotation.set(0, p.angle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x + Math.sin(p.angle) * 0.5, 7.8, p.z + Math.cos(p.angle) * 0.5);
      dummy.updateMatrix();
      lampInst.setMatrixAt(i, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    lampInst.instanceMatrix.needsUpdate = true;
    root.add(poleInst, lampInst);
  }

  const wirePoints: THREE.Vector3[] = [];
  for (let i = 0; i < poleCoords.length - 1; i++) {
    const a = poleCoords[i];
    const b = poleCoords[i + 1];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d > 14 && d < 62) {
      for (const hOff of [0, -0.45]) {
        wirePoints.push(new THREE.Vector3(a.x, 7.0 + hOff, a.z));
        wirePoints.push(new THREE.Vector3((a.x + b.x) * 0.5, 6.2 + hOff, (a.z + b.z) * 0.5));
        wirePoints.push(new THREE.Vector3((a.x + b.x) * 0.5, 6.2 + hOff, (a.z + b.z) * 0.5));
        wirePoints.push(new THREE.Vector3(b.x, 7.0 + hOff, b.z));
      }
    }
  }
  if (wirePoints.length > 0) {
    root.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(wirePoints),
        new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.54 }),
      ),
    );
  }

  // --- Hero Landmarks with Grounded Contact Shadows ---
  const waterTower = createKhanepaniWaterTower();
  waterTower.position.set(-210, 0, -145);
  addBlobShadow(-210, -145, 13, 13);
  root.add(waterTower);

  const tinRoofSharedMat = new THREE.MeshStandardMaterial({
    map: createCorrugatedRoofTexture(),
    color: 0x1568c7,
    roughness: 0.48,
    metalness: 0.25,
  });

  const buildLandmark = (lm: LandmarkDef) => {
    const group = new THREE.Group();
    group.position.set(lm.position.x, 0, lm.position.z);

    if (lm.id === 'mukti-chowk') {
      // Upgraded Mukti Chowk monument roundabout with crisp steps, planters & grounded shadow
      const curb = new THREE.Mesh(
        new THREE.CylinderGeometry(8.2, 8.8, 0.56, 32),
        new THREE.MeshStandardMaterial({ color: 0xe6e0d4, roughness: 0.84 }),
      );
      curb.position.y = 0.28;
      const grass = new THREE.Mesh(
        new THREE.CylinderGeometry(7.2, 7.2, 0.62, 32),
        new THREE.MeshStandardMaterial({ color: 0x45793a, roughness: 0.92 }),
      );
      grass.position.y = 0.31;
      const step1 = new THREE.Mesh(
        new THREE.CylinderGeometry(3.4, 3.8, 0.5, 8),
        new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.78 }),
      );
      step1.position.y = 0.85;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(2.3, 2.8, 1.6, 8),
        new THREE.MeshStandardMaterial({ color: 0xf8f5ee, roughness: 0.7 }),
      );
      base.position.y = 1.6;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 1.38, 7.6, 8),
        new THREE.MeshStandardMaterial({ color: 0xfcf8ee, roughness: 0.62 }),
      );
      shaft.position.y = 5.9;
      const goldBand = new THREE.Mesh(
        new THREE.CylinderGeometry(1.04, 1.04, 0.65, 8),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.58 }),
      );
      goldBand.position.y = 8.6;
      const spire = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.98, 0),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.38,
          metalness: 0.78,
          roughness: 0.18,
        }),
      );
      spire.position.y = 10.9;
      group.add(curb, grass, step1, base, shaft, goldBand, spire);
      addBlobShadow(0, 0, 14, 14);

      // Iconic big NE corner Peepal tree + grounded shadow
      const pTrunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 1.25, 6.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 }),
      );
      pTrunk.position.set(25, 3.1, -20);
      const pCrown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(8.5, 1),
        new THREE.MeshStandardMaterial({ color: 0x336929, roughness: 0.9 }),
      );
      pCrown.position.set(25, 9.8, -20);
      pCrown.scale.set(1.15, 0.78, 1.08);
      group.add(pTrunk, pCrown);
      addBlobShadow(25, -20, 15, 15);

      // Long royal-blue corrugated tin market shed right beside Mukti Chowk
      const shedBody = new THREE.Mesh(
        new THREE.BoxGeometry(12, 5.2, 26),
        new THREE.MeshStandardMaterial({ map: createFacadeTexture(0), color: 0xeae4d8, roughness: 0.85 }),
      );
      shedBody.position.set(-22, 2.6, -24);
      const shedRoof = new THREE.Mesh(createPitchedRoofGeometry(), tinRoofSharedMat);
      shedRoof.position.set(-22, 5.2, -24);
      shedRoof.scale.set(12.8, 2.8, 26.5);
      group.add(shedBody, shedRoof);
      addBlobShadow(-22, -24, 14, 27);

      colliders.push(
        { minX: -8.6, maxX: 8.6, minZ: -8.6, maxZ: 8.6, cx: 0, cz: 0, rx: 6.4, rz: 6.4, angle: 0, radius: 8.6 },
        { minX: -28.5, maxX: -15.5, minZ: -37.5, maxZ: -10.5, cx: -22, cz: -24, rx: 6.2, rz: 13.2, angle: 0, radius: 14.6 },
      );
    } else if (lm.id === 'hanuman-central') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(28, 14, 22),
        new THREE.MeshStandardMaterial({ color: 0xcbd0d6, roughness: 0.65 }),
      );
      body.position.set(0, 7, 25);
      const glassFace = new THREE.Mesh(
        new THREE.BoxGeometry(28.4, 10, 14),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.55 }),
      );
      glassFace.position.set(0, 7.6, 25);
      const bbFrame = new THREE.Mesh(
        new THREE.BoxGeometry(10.5, 9.2, 0.8),
        new THREE.MeshStandardMaterial({ color: 0xd94e28, roughness: 0.45 }),
      );
      bbFrame.position.set(0, 8.2, 13.7);
      const bbScreen = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 6.2, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 }),
      );
      bbScreen.position.set(0, 8.2, 13.65);
      const atrium = new THREE.Mesh(
        new THREE.CylinderGeometry(5.8, 5.8, 14, 12, 1, false, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.3 }),
      );
      atrium.rotation.z = Math.PI / 2;
      atrium.rotation.y = Math.PI / 2;
      atrium.position.set(0, 14, 25);
      group.add(body, glassFace, bbFrame, bbScreen, atrium);
      addBlobShadow(lm.position.x, lm.position.z + 25, 29, 23);

      colliders.push({
        minX: lm.position.x - 14.5,
        maxX: lm.position.x + 14.5,
        minZ: lm.position.z + 13.5,
        maxZ: lm.position.z + 36.5,
        cx: lm.position.x,
        cz: lm.position.z + 25,
        rx: 14,
        rz: 11,
        angle: 0,
        radius: 17.8,
      });
    } else if (lm.id === 'bc-hospital') {
      const main = new THREE.Mesh(
        new THREE.BoxGeometry(40, 22, 18),
        new THREE.MeshStandardMaterial({ color: 0xf4ece1, roughness: 0.5 }),
      );
      main.position.set(0, 11, -24);
      const salmonWing = new THREE.Mesh(
        new THREE.BoxGeometry(14, 22.3, 18.4),
        new THREE.MeshStandardMaterial({ color: 0xdca48e, roughness: 0.55 }),
      );
      salmonWing.position.set(-13, 11.15, -24);
      const glassStrip = new THREE.Mesh(
        new THREE.BoxGeometry(40.4, 12, 12.2),
        new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.25, metalness: 0.5 }),
      );
      glassStrip.position.set(0, 11.8, -24);
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(15, 1.1, 7),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }),
      );
      canopy.position.set(2, 5.2, -12.5);
      const cross = createCrossSign(5.5, 0xef4444);
      cross.position.set(4, 19.2, -14.6);
      group.add(main, salmonWing, glassStrip, canopy, cross);
      addBlobShadow(lm.position.x, lm.position.z - 24, 42, 20);

      colliders.push({
        minX: lm.position.x - 20,
        maxX: lm.position.x + 20,
        minZ: lm.position.z - 33,
        maxZ: lm.position.z - 15,
        cx: lm.position.x,
        cz: lm.position.z - 24,
        rx: 20,
        rz: 9,
        angle: 0,
        radius: 22,
      });
    } else if (lm.id === 'kankai-hospital') {
      const main = new THREE.Mesh(
        new THREE.BoxGeometry(24, 14, 14),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }),
      );
      main.position.set(0, 7, -18);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(24.4, 2.2, 14.4),
        new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.4 }),
      );
      trim.position.set(0, 12.6, -18);
      const cross = createCrossSign(4.2, 0xef4444);
      cross.position.set(0, 9.2, -10.8);
      group.add(main, trim, cross);
      addBlobShadow(lm.position.x, lm.position.z - 18, 26, 16);

      colliders.push({
        minX: lm.position.x - 12,
        maxX: lm.position.x + 12,
        minZ: lm.position.z - 25,
        maxZ: lm.position.z - 11,
        cx: lm.position.x,
        cz: lm.position.z - 18,
        rx: 12,
        rz: 7,
        angle: 0,
        radius: 13.9,
      });
    } else if (lm.id === 'birtamode-bus-park') {
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(36, 0.7, 10),
        new THREE.MeshStandardMaterial({ color: 0x1568c7, roughness: 0.5 }),
      );
      roof.position.set(10, 6.2, -14);
      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(36.2, 0.85, 0.6),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 }),
      );
      fascia.position.set(10, 5.8, -9.1);
      group.add(roof, fascia);
      addBlobShadow(lm.position.x + 10, lm.position.z - 14, 37, 12);
      for (const px of [-6, 10, 26]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 6.2, 6),
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }),
        );
        post.position.set(px, 3.1, -14);
        group.add(post);
      }
      const busColors: Array<[number, number]> = [
        [0x15803d, 0xfef08a],
        [0xb91c1c, 0xfde68a],
        [0x1d4ed8, 0xe0f2fe],
        [0xd97706, 0xffffff],
      ];
      busColors.forEach(([c, a], idx) => {
        const bus = createParkedBus(c, a);
        const bx = -2 + idx * 8.5;
        const bz = -2 + (idx % 2) * 1.5;
        bus.position.set(bx, 0, bz);
        bus.rotation.y = 0.08;
        addBlobShadow(lm.position.x + bx, lm.position.z + bz, 3.2, 10.2, 0.08);
        group.add(bus);
      });
    } else if (lm.id === 'anarmani-charpane') {
      const archMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.45 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.5, roughness: 0.3 });
      const pL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 9.5, 1.8), archMat);
      pL.position.set(0, 4.75, -10.5);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(1.8, 9.5, 1.8), archMat);
      pR.position.set(0, 4.75, 10.5);
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 23.2), goldMat);
      top.position.set(0, 10.2, 0);
      group.rotation.y = 0.26;
      group.add(pL, pR, top);
    } else if (lm.id === 'sainik-mode') {
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 1.7, 1.4, 8),
        new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.7 }),
      );
      ped.position.set(12, 0.7, -12);
      const ob = new THREE.Mesh(
        new THREE.ConeGeometry(1.0, 6.2, 6),
        new THREE.MeshStandardMaterial({ color: lm.color, roughness: 0.4 }),
      );
      ob.position.set(12, 4.4, -12);
      const mBody = new THREE.Mesh(
        new THREE.BoxGeometry(18, 4.8, 12),
        new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.8 }),
      );
      mBody.position.set(-20, 2.4, -18);
      const mRoof = new THREE.Mesh(createPitchedRoofGeometry(), tinRoofSharedMat);
      mRoof.position.set(-20, 4.8, -18);
      mRoof.scale.set(18.5, 2.4, 12.6);
      group.add(ped, ob, mBody, mRoof);
      addBlobShadow(lm.position.x - 20, lm.position.z - 18, 20, 14);
    } else if (lm.kind === 'school' || lm.kind === 'college') {
      // Distinct Walled Nepali School / College Campus Compound
      const isCollege = lm.kind === 'college';
      const isPublic = lm.sector === 'public';
      const accentHex = new THREE.Color(lm.color);
      const wallColor = isPublic ? 0xf3e4c3 : isCollege ? 0xeef2f7 : 0xf7f2e7;
      const bw = isCollege ? 22 : isPublic ? 24 : 18;
      const bd = isCollege ? 12 : 10;
      const bh = isCollege ? 12.5 : isPublic ? 9.5 : 10.5;

      // Courtyard & green assembly/playground lawn
      const yard = new THREE.Mesh(
        new THREE.PlaneGeometry(bw + 10, bd + 14),
        new THREE.MeshStandardMaterial({ color: 0xb9b1a3, roughness: 0.94 }),
      );
      yard.rotation.x = -Math.PI / 2;
      yard.position.set(0, 0.092, -6);
      group.add(yard);

      const turf = new THREE.Mesh(
        new THREE.PlaneGeometry(bw + 4, 8),
        new THREE.MeshStandardMaterial({ color: 0x4c843c, roughness: 0.95 }),
      );
      turf.rotation.x = -Math.PI / 2;
      turf.position.set(0, 0.1, 1);
      group.add(turf);

      // Low compound gate pillars & welcome crossbar arch
      const gateMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45 });
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.4, 0.95), gateMat);
      pL.position.set(-4.2, 2.2, 5.2);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.4, 0.95), gateMat);
      pR.position.set(4.2, 2.2, 5.2);
      const gateTop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.9, 0.9), gateMat);
      gateTop.position.set(0, 4.35, 5.2);
      group.add(pL, pR, gateTop);

      // Academic main building block with corrugated roof & facade texture
      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bd),
        new THREE.MeshStandardMaterial({
          map: createFacadeTexture(isCollege ? 2 : isPublic ? 0 : 1),
          color: wallColor,
          roughness: 0.72,
        }),
      );
      bldg.position.set(0, bh * 0.5, -9.5);
      const roofMat = new THREE.MeshStandardMaterial({
        map: createCorrugatedRoofTexture(),
        color: accentHex,
        roughness: 0.48,
        metalness: 0.22,
      });
      const roof = new THREE.Mesh(createPitchedRoofGeometry(), roofMat);
      roof.position.set(0, bh, -9.5);
      roof.scale.set(bw + 0.8, 2.2, bd + 0.8);
      group.add(bldg, roof);
      addBlobShadow(lm.position.x, lm.position.z - 9.5, bw + 2, bd + 2);

      // Accent facade fascia band
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.4, 1.1, bd + 0.4),
        gateMat,
      );
      band.position.set(0, bh - 0.8, -9.5);
      group.add(band);

      // Flagpole with subtle crimson/blue pennant
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 7.6, 6),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 }),
      );
      pole.position.set(bw * 0.32, 3.8, 1.8);
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.9, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 }),
      );
      flag.position.set(bw * 0.32 + 0.58, 7.0, 1.8);
      group.add(pole, flag);

      colliders.push({
        minX: lm.position.x - bw * 0.5,
        maxX: lm.position.x + bw * 0.5,
        minZ: lm.position.z - 9.5 - bd * 0.5,
        maxZ: lm.position.z - 9.5 + bd * 0.5,
        cx: lm.position.x,
        cz: lm.position.z - 9.5,
        rx: bw * 0.5,
        rz: bd * 0.5,
        angle: 0,
        radius: Math.hypot(bw, bd) * 0.5,
      });
    } else {
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 1.7, 1.4, 8),
        new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.7 }),
      );
      ped.position.set(11, 0.7, -11);
      const ob = new THREE.Mesh(
        new THREE.ConeGeometry(1.0, 6.2, 6),
        new THREE.MeshStandardMaterial({ color: lm.color, roughness: 0.4 }),
      );
      ob.position.set(11, 4.4, -11);
      group.add(ped, ob);
    }

    const accent = new THREE.Color(lm.color);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 2.2, 54, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: discoveredIds.has(lm.id) ? 0.08 : 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = 27;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 4.2, 28),
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: discoveredIds.has(lm.id) ? 0.35 : 0.65,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
    const shortLabel =
      lm.kind === 'school' || lm.kind === 'college'
        ? `${lm.nepaliName} • ${lm.ward ?? 'Birtamod'}`
        : lm.nepaliName;
    const sprite = createNameplateSprite(lm.name, shortLabel, lm.color);
    sprite.position.y = lm.id === 'mukti-chowk' ? 19.5 : lm.kind === 'school' || lm.kind === 'college' ? 20 : 24;
    if (lm.kind === 'school' || lm.kind === 'college') {
      sprite.scale.set(24, 6, 1);
    }
    group.add(beam, ring, sprite);

    landmarkBeacons.set(lm.id, { beam, ring, sprite });
    root.add(group);
  };

  for (const lm of LANDMARKS) buildLandmark(lm);

  // Flush ALL baked/blob contact shadows in ONE super-fast InstancedMesh draw call!
  if (shadowMatrices.length > 0) {
    const shadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, shadowMatrices.length);
    shadowMatrices.forEach((m, i) => shadowInst.setMatrixAt(i, m));
    shadowInst.instanceMatrix.needsUpdate = true;
    root.add(shadowInst);
  }

  // --- Charging Stations ---
  for (const st of CHARGING_STATIONS) {
    const g = new THREE.Group();
    g.position.set(st.position.x, 0, st.position.z);
    const pad = new THREE.Mesh(
      new THREE.CircleGeometry(st.radius, 28),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.24, side: THREE.DoubleSide }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.19;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(st.radius - 0.85, st.radius, 32),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.22;
    const kiosk = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 2.7, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
    );
    kiosk.position.set(0, 1.35, -st.radius - 0.6);
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.9, 0.74),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.95 }),
    );
    screen.position.set(0, 1.75, -st.radius - 0.6);
    const sprite = createNameplateSprite('EV Charge Bay', 'चार्जिङ स्टेशन ⚡', '#22d3ee');
    sprite.scale.set(16, 4, 1);
    sprite.position.set(0, 6.2, -st.radius - 0.6);
    g.add(pad, ring, kiosk, screen, sprite);
    root.add(g);
    chargingPads.push({ def: st, ring, glow: pad });
  }

  // --- Mission Route & Markers ---
  const routeGroup = new THREE.Group();
  root.add(routeGroup);

  const pickupMarker = createTargetRingGroup(0x22c55e);
  pickupMarker.add(createWaitingNpc(0x3b82f6));
  root.add(pickupMarker);

  const dropoffMarker = createTargetRingGroup(0xf97316);
  root.add(dropoffMarker);

  const clearRoute = () => {
    while (routeGroup.children.length > 0) {
      const child = routeGroup.children[0] as THREE.Mesh;
      routeGroup.remove(child);
      child.geometry?.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
  };

  const updateRoute = (points: Point2D[], colorHex: number) => {
    clearRoute();
    if (points.length < 2) return;
    const geoms: THREE.BufferGeometry[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (Math.hypot(b.x - a.x, b.z - a.z) < 0.8) continue;
      geoms.push(makeRibbonSegment(a.x, a.z, b.x, b.z, 2.4, 0.28, 6));
      const disc = new THREE.CircleGeometry(1.2, 10);
      disc.rotateX(-Math.PI / 2);
      disc.translate(b.x, 0.28, b.z);
      geoms.push(disc);
    }
    if (geoms.length === 0) return;
    const merged = mergeGeometries(geoms, false);
    for (const g of geoms) g.dispose();
    if (!merged) return;
    const mesh = new THREE.Mesh(
      merged,
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.82, depthWrite: false }),
    );
    mesh.renderOrder = 4;
    routeGroup.add(mesh);
  };

  const setLandmarkDiscovered = (id: string) => {
    const entry = landmarkBeacons.get(id);
    if (!entry) return;
    (entry.beam.material as THREE.MeshBasicMaterial).opacity = 0.08;
    (entry.ring.material as THREE.MeshBasicMaterial).opacity = 0.32;
  };

  const applyTimeOfDay = (mode: TimeOfDay) => {
    const skyMat = skyDome.material as THREE.ShaderMaterial;
    if (mode === 'morning') {
      skyMat.uniforms.topColor.value.set('#316db5');
      skyMat.uniforms.midColor.value.set('#d5e6f4');
      skyMat.uniforms.bottomColor.value.set('#f4f4ee');
      skyMat.uniforms.cloudColor.value.set('#ffffff');
      skyMat.uniforms.cloudOpacity.value = 0.5;
      streetLightMaterials.forEach((m) => (m.emissiveIntensity = 0.08));
    } else if (mode === 'golden') {
      skyMat.uniforms.topColor.value.set('#2c629c');
      skyMat.uniforms.midColor.value.set('#cfdfe8');
      skyMat.uniforms.bottomColor.value.set('#f7cfa0');
      skyMat.uniforms.cloudColor.value.set('#fff3df');
      skyMat.uniforms.cloudOpacity.value = 0.62;
      streetLightMaterials.forEach((m) => (m.emissiveIntensity = 0.3));
    } else {
      skyMat.uniforms.topColor.value.set('#0f172a');
      skyMat.uniforms.midColor.value.set('#312e81');
      skyMat.uniforms.bottomColor.value.set('#7c2d12');
      skyMat.uniforms.cloudColor.value.set('#475569');
      skyMat.uniforms.cloudOpacity.value = 0.34;
      streetLightMaterials.forEach((m) => (m.emissiveIntensity = 2.0));
    }
  };

  const animate = (timeSec: number) => {
    (skyDome.material as THREE.ShaderMaterial).uniforms.uTime.value = timeSec;
    const pulse = 1 + Math.sin(timeSec * 3.2) * 0.09;
    for (const cp of chargingPads) {
      cp.ring.scale.set(pulse, pulse, 1);
      (cp.glow.material as THREE.MeshBasicMaterial).opacity =
        0.16 + Math.sin(timeSec * 3.2) * 0.08;
    }
    if (pickupMarker.visible) {
      const r = pickupMarker.getObjectByName('ringOuter');
      if (r) r.scale.set(pulse, pulse, 1);
      const npc = pickupMarker.children[3];
      if (npc) npc.position.y = Math.abs(Math.sin(timeSec * 4.5)) * 0.25;
    }
    if (dropoffMarker.visible) {
      const r = dropoffMarker.getObjectByName('ringOuter');
      if (r) r.scale.set(pulse, pulse, 1);
    }
    let idx = 0;
    for (const [, entry] of landmarkBeacons) {
      entry.sprite.position.y = (idx === 0 ? 19.5 : 24) + Math.sin(timeSec * 1.4 + idx) * 0.45;
      idx++;
    }
  };

  return {
    root,
    colliders,
    streetLightMaterials,
    landmarkBeacons,
    chargingPads,
    routeGroup,
    pickupMarker,
    dropoffMarker,
    skyDome,
    updateRoute,
    clearRoute,
    setLandmarkDiscovered,
    applyTimeOfDay,
    animate,
    dispose: clearRoute,
  };
}
