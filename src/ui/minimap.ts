import type { LandmarkDef, Point2D, WorldRoad } from '../types';
import { CHARGING_STATIONS, LANDMARKS, SCHOOL_LANDMARKS } from '../map/landmarks';

export interface MinimapState {
  playerPos: Point2D;
  playerHeading: number;
  route: Point2D[];
  activeTarget: LandmarkDef | null;
  targetKind: 'pickup' | 'dropoff' | null;
  discoveredIds: Set<string>;
}

type MapFilter = 'all' | 'city' | 'edu';

export class MinimapController {
  readonly cornerWrap: HTMLElement;
  readonly modalWrap: HTMLElement;
  private cornerCanvas: HTMLCanvasElement;
  private cornerCtx: CanvasRenderingContext2D;
  private modalCanvas: HTMLCanvasElement;
  private modalCtx: CanvasRenderingContext2D;
  private landmarkListEl: HTMLElement;
  private roads: WorldRoad[];
  private isExpanded = false;
  private filter: MapFilter = 'all';
  private lastState: MinimapState | null = null;

  constructor(container: HTMLElement, roads: WorldRoad[], onToggle?: () => void) {
    this.roads = roads;

    this.cornerWrap = document.createElement('div');
    this.cornerWrap.className =
      'pointer-events-auto fixed bottom-16 right-3 sm:bottom-5 sm:right-5 z-20 hidden flex-col items-end gap-1.5';
    this.cornerWrap.innerHTML = `
      <div class="relative rounded-2xl overflow-hidden glass-panel p-1.5 cursor-pointer group" id="minimap-trigger" title="Expand Map (M)">
        <canvas id="minimap-canvas" width="168" height="168" class="w-32 h-32 sm:w-40 sm:h-40 rounded-xl block"></canvas>
        <span class="absolute top-2.5 left-2.5 text-[10px] font-bold tracking-wider uppercase bg-black/60 text-white px-1.5 py-0.5 rounded">N ↑</span>
        <span class="absolute bottom-2.5 right-2.5 text-[10px] font-bold bg-white/90 text-slate-900 px-1.5 py-0.5 rounded shadow group-hover:bg-amber-300 transition">M Map</span>
      </div>
    `;

    const eduCount = SCHOOL_LANDMARKS.length;
    const cityCount = LANDMARKS.length - eduCount;

    this.modalWrap = document.createElement('div');
    this.modalWrap.className =
      'pointer-events-auto fixed inset-0 z-30 hidden items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm';
    this.modalWrap.innerHTML = `
      <div class="glass-panel w-full max-w-5xl rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12 border border-white/20">
        <div class="md:col-span-7 p-3 sm:p-4 bg-slate-950/60 flex flex-col gap-2">
          <div class="flex items-center justify-between px-1">
            <div>
              <h2 class="font-display text-lg font-bold text-white">Birtamode Live Map</h2>
              <p class="text-xs text-slate-300">Mukti Chowk • ${cityCount} Landmarks • ${eduCount} Schools &amp; Colleges</p>
            </div>
            <button id="map-close-btn" type="button" class="rounded-xl bg-white/15 hover:bg-white/25 text-white px-3 py-1.5 text-xs font-bold cursor-pointer">
              Close (M)
            </button>
          </div>
          <canvas id="expanded-map-canvas" width="640" height="520" class="w-full h-[48vh] md:h-[450px] rounded-2xl bg-[#1a222d] block"></canvas>
          <div class="flex flex-wrap items-center gap-3 text-[11px] text-slate-300 px-1">
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block"></span> You</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block"></span> Route</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block"></span> EV Bay</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rotate-45 bg-blue-400 inline-block"></span> School/College</span>
            <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block"></span> Discovered</span>
          </div>
        </div>
        <div class="md:col-span-5 p-4 flex flex-col gap-2.5 border-t md:border-t-0 md:border-l border-white/10 max-h-[42vh] md:max-h-[560px]">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-bold uppercase tracking-wider text-amber-300">Birtamode Directory</h3>
          </div>
          <div class="flex gap-1.5">
            <button data-filter="all" type="button" class="map-filter-btn rounded-lg px-2.5 py-1 text-[11px] font-bold bg-amber-400 text-slate-950 cursor-pointer">All (${LANDMARKS.length})</button>
            <button data-filter="city" type="button" class="map-filter-btn rounded-lg px-2.5 py-1 text-[11px] font-bold bg-white/12 text-slate-200 hover:bg-white/20 cursor-pointer">City (${cityCount})</button>
            <button data-filter="edu" type="button" class="map-filter-btn rounded-lg px-2.5 py-1 text-[11px] font-bold bg-white/12 text-slate-200 hover:bg-white/20 cursor-pointer">🎓 Education (${eduCount})</button>
          </div>
          <div id="map-landmark-list" class="space-y-2 overflow-y-auto pr-1 flex-1"></div>
        </div>
      </div>
    `;

    container.appendChild(this.cornerWrap);
    container.appendChild(this.modalWrap);

    this.cornerCanvas = this.cornerWrap.querySelector('#minimap-canvas')!;
    this.cornerCtx = this.cornerCanvas.getContext('2d')!;
    this.modalCanvas = this.modalWrap.querySelector('#expanded-map-canvas')!;
    this.modalCtx = this.modalCanvas.getContext('2d')!;
    this.landmarkListEl = this.modalWrap.querySelector('#map-landmark-list')!;

    this.modalWrap.querySelectorAll<HTMLButtonElement>('.map-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filter = btn.dataset.filter as MapFilter;
        this.modalWrap.querySelectorAll<HTMLButtonElement>('.map-filter-btn').forEach((b) => {
          const active = b.dataset.filter === this.filter;
          b.className = active
            ? 'map-filter-btn rounded-lg px-2.5 py-1 text-[11px] font-bold bg-amber-400 text-slate-950 cursor-pointer'
            : 'map-filter-btn rounded-lg px-2.5 py-1 text-[11px] font-bold bg-white/12 text-slate-200 hover:bg-white/20 cursor-pointer';
        });
        if (this.lastState) this.renderLandmarkList(this.lastState.discoveredIds, this.lastState.playerPos);
      });
    });

    this.cornerWrap.querySelector('#minimap-trigger')!.addEventListener('click', () => {
      this.toggle();
      onToggle?.();
    });
    this.modalWrap.querySelector('#map-close-btn')!.addEventListener('click', () => {
      this.setExpanded(false);
    });
    this.modalWrap.addEventListener('click', (e) => {
      if (e.target === this.modalWrap) this.setExpanded(false);
    });
  }

  setRoads(roads: WorldRoad[]): void {
    this.roads = roads;
  }

  setVisible(visible: boolean): void {
    this.cornerWrap.classList.toggle('hidden', !visible);
    this.cornerWrap.classList.toggle('flex', visible);
  }

  setExpanded(open: boolean): void {
    this.isExpanded = open;
    this.modalWrap.classList.toggle('hidden', !open);
    this.modalWrap.classList.toggle('flex', open);
  }

  toggle(): boolean {
    this.setExpanded(!this.isExpanded);
    return this.isExpanded;
  }

  render(state: MinimapState): void {
    this.lastState = state;
    this.drawMap(
      this.cornerCtx,
      this.cornerCanvas.width,
      this.cornerCanvas.height,
      state.playerPos,
      0.15,
      state,
      false,
    );

    if (this.isExpanded) {
      // Wide scale centered slightly south-east so all 15 schools fit cleanly
      this.drawMap(
        this.modalCtx,
        this.modalCanvas.width,
        this.modalCanvas.height,
        { x: 40, z: 120 },
        0.16,
        state,
        true,
      );
      this.renderLandmarkList(state.discoveredIds, state.playerPos);
    }
  }

  private renderLandmarkList(discovered: Set<string>, playerPos: Point2D): void {
    const filtered = LANDMARKS.filter((lm) => {
      const isEdu = lm.kind === 'school' || lm.kind === 'college';
      if (this.filter === 'edu') return isEdu;
      if (this.filter === 'city') return !isEdu;
      return true;
    });

    this.landmarkListEl.innerHTML = filtered
      .map((lm) => {
        const done = discovered.has(lm.id);
        const isEdu = lm.kind === 'school' || lm.kind === 'college';
        const dist = Math.round(Math.hypot(lm.position.x - playerPos.x, lm.position.z - playerPos.z));
        const distText = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${dist} m`;
        const sectorBadge =
          lm.sector === 'public'
            ? '<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200">Public</span>'
            : lm.sector === 'higher'
              ? '<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200">College</span>'
              : isEdu
                ? '<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-500/25 text-sky-200">Private</span>'
                : '';

        return `
          <div class="rounded-xl p-2.5 bg-white/8 border border-white/10 flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-bold text-white flex items-center flex-wrap gap-1.5">
                <span class="w-2 h-2 ${isEdu ? 'rotate-45' : 'rounded-full'} inline-block shrink-0" style="background:${lm.color}"></span>
                <span>${lm.name}</span>
                ${sectorBadge}
              </div>
              <div class="text-[11px] text-amber-200/85 mt-0.5">${lm.nepaliName}${lm.ward ? ` • ${lm.ward}` : ''}</div>
              ${lm.roadLabel ? `<div class="text-[10px] text-slate-300 mt-0.5">${lm.roadLabel}${lm.programs ? ` — ${lm.programs}` : ''}</div>` : ''}
            </div>
            <div class="text-right shrink-0">
              <div class="text-[10px] font-bold ${done ? 'text-emerald-300' : 'text-slate-400'}">
                ${done ? '✓ Found' : 'Explore'}
              </div>
              <div class="text-[10px] text-slate-300">${distText}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  private drawMap(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    center: Point2D,
    scale: number,
    state: MinimapState,
    showLabels: boolean,
  ): void {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#18202b';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    const grid = 32;
    for (let x = 0; x < w; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const toScreen = (p: Point2D): [number, number] => [
      w * 0.5 + (p.x - center.x) * scale,
      h * 0.5 + (p.z - center.z) * scale,
    ];

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const road of this.roads) {
      if (road.points.length < 2) continue;
      ctx.beginPath();
      const [sx, sy] = toScreen(road.points[0]);
      ctx.moveTo(sx, sy);
      for (let i = 1; i < road.points.length; i++) {
        const [px, py] = toScreen(road.points[i]);
        ctx.lineTo(px, py);
      }
      if (road.roadClass === 'primary') {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = showLabels ? 4.2 : 3.2;
      } else if (road.roadClass === 'secondary') {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = showLabels ? 2.5 : 2.0;
      } else {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.2;
      }
      ctx.stroke();
    }

    if (state.route.length >= 2) {
      ctx.beginPath();
      const [rx, ry] = toScreen(state.route[0]);
      ctx.moveTo(rx, ry);
      for (let i = 1; i < state.route.length; i++) {
        const [px, py] = toScreen(state.route[i]);
        ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = showLabels ? 4 : 3;
      ctx.stroke();
    }

    for (const st of CHARGING_STATIONS) {
      const [cx, cy] = toScreen(st.position);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(cx, cy, showLabels ? 5 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      if (showLabels) {
        ctx.fillStyle = '#67e8f9';
        ctx.font = 'bold 9px "DM Sans", sans-serif';
        ctx.fillText('EV', cx + 7, cy + 3);
      }
    }

    for (const lm of LANDMARKS) {
      const isEdu = lm.kind === 'school' || lm.kind === 'college';
      if (showLabels) {
        if (this.filter === 'edu' && !isEdu) continue;
        if (this.filter === 'city' && isEdu) continue;
      }
      const [lx, ly] = toScreen(lm.position);
      const isTarget = state.activeTarget?.id === lm.id;
      const found = state.discoveredIds.has(lm.id);
      const r = isTarget ? 6.5 : showLabels ? (isEdu ? 4.4 : 4.8) : isEdu ? 2.7 : 3.1;
      const fill = isTarget
        ? state.targetKind === 'pickup'
          ? '#22c55e'
          : '#f97316'
        : found
          ? '#34d399'
          : lm.color;

      ctx.fillStyle = fill;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      if (isEdu) {
        // Diamond pin for schools & colleges
        ctx.beginPath();
        ctx.moveTo(lx, ly - r - 1);
        ctx.lineTo(lx + r + 1, ly);
        ctx.lineTo(lx, ly + r + 1);
        ctx.lineTo(lx - r - 1, ly);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(lx, ly, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (showLabels) {
        ctx.fillStyle = isEdu ? '#dbeafe' : '#f8fafc';
        ctx.font = isEdu ? '600 9.5px "DM Sans", sans-serif' : 'bold 10.5px "DM Sans", sans-serif';
        const shortLabel = lm.name
          .split('/')[0]
          .replace('Medical College Teaching ', '')
          .replace("Little Flowers' English School (LFES)", 'LFES')
          .replace('Kanchanjunga English Higher Secondary School', 'Kanchanjunga')
          .replace('Birat Jyoti English Boarding Secondary School', 'Birat Jyoti')
          .replace("Newton's Education Academy", "Newton's")
          .replace('Balmiki Education Foundation', 'Balmiki')
          .replace("St. Xavier's School, Deonia", "St. Xavier's")
          .replace('Amity Secondary School', 'Amity')
          .replace('Everest Smart Education Academy', 'Everest Smart')
          .replace('Green Field World School', 'Green Field')
          .replace('Takshashila Progressive English School', 'Takshashila')
          .replace('Devi Secondary School', 'Devi Sec.')
          .replace('Mahendra Ratna Secondary School', 'Mahendra Ratna')
          .replace('Nidi Secondary School & Indreni Campus', 'Nidi & Indreni')
          .replace('Aadarsha School of Management', 'Aadarsha Mgmt')
          .replace('Manakamana College', 'Manakamana')
          .trim();
        ctx.fillText(shortLabel, lx + 7, ly + 3);
      }
    }

    const [px, py] = toScreen(state.playerPos);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI - state.playerHeading);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
