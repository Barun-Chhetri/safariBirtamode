import type { RideMission, TimeOfDay, VehicleTelemetry } from '../types';
import type { InputState } from '../game/input';

export interface HudCallbacks {
  onCycleTimeOfDay: () => void;
  onToggleMute: () => void;
  onAcceptRide: () => void;
  onSkipRide: () => void;
  onNextRide: () => void;
  onOpenStart: () => void;
  onToggleMap: () => void;
  onToggleCam: () => void;
  onReset: () => void;
}

export class GameHud {
  private root: HTMLElement;
  private topBar: HTMLElement;
  private missionBanner: HTMLElement;
  private rideToastWrap: HTMLElement;
  private discoveryToastWrap: HTMLElement;
  private chargeBanner: HTMLElement;
  private speedPill: HTMLElement;
  private keyHints: HTMLElement;
  private mobileControls: HTMLElement;
  private mapSourceBadge: HTMLElement;

  constructor(container: HTMLElement, input: InputState, callbacks: HudCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'hidden';

    // Top compact glassmorphism HUD bar
    this.topBar = document.createElement('div');
    this.topBar.className =
      'pointer-events-auto fixed top-2.5 left-2.5 right-2.5 sm:top-3.5 sm:left-4 sm:right-4 z-20 flex flex-wrap items-center justify-between gap-2';
    this.topBar.innerHTML = `
      <div class="glass-panel rounded-2xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center gap-2.5">
        <button id="hud-home-btn" type="button" title="Trip Menu" class="w-9 h-9 rounded-xl overflow-hidden border border-sky-400/60 shrink-0 cursor-pointer bg-slate-800">
          <img src="/city-safari-blue.png" alt="City Safari" class="w-full h-full object-cover object-center" />
        </button>
        <div class="leading-tight pr-1">
          <div id="hud-driver-name" class="text-xs sm:text-sm font-bold text-white">Sagar</div>
          <div id="hud-map-source" class="text-[10px] font-semibold text-sky-300">Birtamode Map</div>
        </div>
        <div class="h-7 w-px bg-white/15 hidden sm:block"></div>
        <div class="flex items-center gap-2.5 sm:gap-3.5 text-xs">
          <div>
            <div class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">Earnings</div>
            <div id="hud-earnings" class="font-bold text-amber-300">Rs. 0</div>
          </div>
          <div>
            <div class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">Trips</div>
            <div id="hud-trips" class="font-bold text-white">0</div>
          </div>
          <div>
            <div class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">Rating</div>
            <div id="hud-rating" class="font-bold text-yellow-300">4.8 ★</div>
          </div>
        </div>
      </div>

      <div class="glass-panel rounded-2xl px-2.5 py-1.5 sm:px-3 sm:py-2 flex items-center gap-2">
        <div class="flex items-center gap-1.5 pr-1">
          <span class="text-xs">⚡</span>
          <div class="w-16 sm:w-20 h-2.5 rounded-full bg-white/15 overflow-hidden">
            <div id="hud-battery-bar" class="h-full bg-emerald-400 transition-all duration-200" style="width:100%"></div>
          </div>
          <span id="hud-battery-text" class="text-[11px] font-bold text-white w-8 text-right">100%</span>
        </div>

        <button id="hud-time-btn" type="button" class="rounded-xl bg-white/12 hover:bg-white/22 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 transition cursor-pointer">
          🌅 Golden
        </button>

        <button id="hud-mute-btn" type="button" class="rounded-xl bg-white/12 hover:bg-white/22 px-2.5 py-1.5 text-[11px] font-bold text-white transition cursor-pointer" title="Toggle Audio">
          🔊
        </button>
      </div>
    `;

    // Active Mission Guide Banner (top center)
    this.missionBanner = document.createElement('div');
    this.missionBanner.className =
      'pointer-events-none fixed top-[74px] sm:top-[68px] left-1/2 -translate-x-1/2 z-20 hidden max-w-[92vw]';

    // Ride Request / Trip Completed Card Toast
    this.rideToastWrap = document.createElement('div');
    this.rideToastWrap.className =
      'pointer-events-auto fixed bottom-24 left-3 sm:bottom-16 sm:left-4 z-20 max-w-xs w-[calc(100vw-24px)] sm:w-80';

    // Discovery Toast (top right below bar)
    this.discoveryToastWrap = document.createElement('div');
    this.discoveryToastWrap.className =
      'pointer-events-none fixed top-[120px] sm:top-[76px] right-4 z-30 flex flex-col gap-2 items-end';

    // Charging Progress Banner
    this.chargeBanner = document.createElement('div');
    this.chargeBanner.className =
      'pointer-events-none fixed bottom-28 left-1/2 -translate-x-1/2 z-20 hidden';

    // Speedometer pill (bottom-left above hints on desktop)
    this.speedPill = document.createElement('div');
    this.speedPill.className =
      'pointer-events-none fixed bottom-16 left-3 sm:bottom-5 sm:left-5 z-20 glass-panel rounded-2xl px-3.5 py-2 flex items-baseline gap-1.5';
    this.speedPill.innerHTML = `
      <span id="hud-speed" class="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">0</span>
      <span class="text-[11px] font-bold uppercase tracking-wider text-sky-300">km/h</span>
      <span id="hud-gear" class="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/30 text-sky-200">D</span>
    `;

    // Bottom Key Hint Pills (high-contrast light pills with dark text!)
    this.keyHints = document.createElement('div');
    this.keyHints.className =
      'pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 z-20 hidden md:flex items-center gap-2';
    this.keyHints.innerHTML = `
      <span class="key-pill rounded-full px-3 py-1 text-[11px] font-bold">WASD Drive</span>
      <span class="key-pill rounded-full px-3 py-1 text-[11px] font-bold">Space Brake</span>
      <button id="hint-horn" type="button" class="key-pill rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer hover:bg-amber-200">H Horn</button>
      <button id="hint-cam" type="button" class="key-pill rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer hover:bg-sky-200">C Cam</button>
      <button id="hint-map" type="button" class="key-pill rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer hover:bg-emerald-200">M Map</button>
      <button id="hint-reset" type="button" class="key-pill rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer hover:bg-rose-200">R Reset</button>
    `;

    // Mobile Touch Controls
    this.mobileControls = document.createElement('div');
    this.mobileControls.id = 'mobile-controls';
    this.mobileControls.className =
      'pointer-events-none fixed bottom-3 left-3 right-3 z-20 flex items-end justify-between';
    this.mobileControls.innerHTML = `
      <div class="pointer-events-auto flex items-center gap-2">
        <button data-touch="left" type="button" class="w-14 h-14 rounded-2xl glass-light text-slate-900 text-xl font-black active:scale-95">◀</button>
        <button data-touch="right" type="button" class="w-14 h-14 rounded-2xl glass-light text-slate-900 text-xl font-black active:scale-95">▶</button>
      </div>
      <div class="pointer-events-auto flex items-center gap-2">
        <button data-touch="honk" type="button" class="w-12 h-12 rounded-2xl bg-amber-400/95 text-slate-900 text-base font-black shadow-lg active:scale-95">📣</button>
        <button data-touch="backward" type="button" class="w-13 h-14 rounded-2xl bg-rose-500/90 text-white text-xs font-black shadow-lg active:scale-95">REV</button>
        <button data-touch="forward" type="button" class="w-16 h-16 rounded-2xl bg-sky-500/95 text-white text-sm font-black shadow-lg active:scale-95">GO</button>
      </div>
    `;

    this.root.append(
      this.topBar,
      this.missionBanner,
      this.rideToastWrap,
      this.discoveryToastWrap,
      this.chargeBanner,
      this.speedPill,
      this.keyHints,
      this.mobileControls,
    );
    container.appendChild(this.root);

    this.mapSourceBadge = this.topBar.querySelector('#hud-map-source')!;

    // Bind button clicks
    this.topBar.querySelector('#hud-time-btn')!.addEventListener('click', callbacks.onCycleTimeOfDay);
    this.topBar.querySelector('#hud-mute-btn')!.addEventListener('click', callbacks.onToggleMute);
    this.topBar.querySelector('#hud-home-btn')!.addEventListener('click', callbacks.onOpenStart);
    this.keyHints.querySelector('#hint-cam')!.addEventListener('click', callbacks.onToggleCam);
    this.keyHints.querySelector('#hint-map')!.addEventListener('click', callbacks.onToggleMap);
    this.keyHints.querySelector('#hint-reset')!.addEventListener('click', callbacks.onReset);
    this.keyHints.querySelector('#hint-horn')!.addEventListener('click', () => {
      input.setTouch('honk', true);
      window.setTimeout(() => input.setTouch('honk', false), 120);
    });

    // Touch controls binding
    this.mobileControls.querySelectorAll<HTMLButtonElement>('[data-touch]').forEach((btn) => {
      const ctrl = btn.dataset.touch as 'forward' | 'backward' | 'left' | 'right' | 'honk';
      const set = (on: boolean) => input.setTouch(ctrl, on);
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        set(true);
      });
      btn.addEventListener('pointerup', () => set(false));
      btn.addEventListener('pointercancel', () => set(false));
      btn.addEventListener('pointerleave', () => set(false));
    });

    this.callbacks = callbacks;
  }

  private callbacks: HudCallbacks;

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }

  setMapSourceLabel(source: 'overpass' | 'cache' | 'fallback'): void {
    this.mapSourceBadge.textContent =
      source === 'overpass'
        ? 'OSM Live Map'
        : source === 'cache'
          ? 'OSM Cached Map'
          : 'Birtamode Map';
  }

  updateStats(driverName: string, earnings: number, trips: number, rating: number): void {
    this.topBar.querySelector('#hud-driver-name')!.textContent = driverName;
    this.topBar.querySelector('#hud-earnings')!.textContent = `Rs. ${earnings}`;
    this.topBar.querySelector('#hud-trips')!.textContent = `${trips}`;
    this.topBar.querySelector('#hud-rating')!.textContent = `${rating.toFixed(1)} ★`;
  }

  updateTimeOfDay(mode: TimeOfDay): void {
    const btn = this.topBar.querySelector('#hud-time-btn')!;
    btn.textContent =
      mode === 'morning' ? '☀️ Morning' : mode === 'golden' ? '🌅 Golden' : '🌙 Dusk';
  }

  updateMuted(muted: boolean): void {
    this.topBar.querySelector('#hud-mute-btn')!.textContent = muted ? '🔇' : '🔊';
  }

  updateTelemetry(t: VehicleTelemetry): void {
    const spdEl = this.speedPill.querySelector('#hud-speed')!;
    const gearEl = this.speedPill.querySelector('#hud-gear')!;
    spdEl.textContent = `${Math.round(Math.abs(t.speedKmh))}`;
    gearEl.textContent = t.isReversing ? 'R' : Math.abs(t.speedMs) < 0.3 ? 'P' : 'D';

    const pct = Math.round(t.battery);
    const bar = this.topBar.querySelector<HTMLElement>('#hud-battery-bar')!;
    const txt = this.topBar.querySelector<HTMLElement>('#hud-battery-text')!;
    bar.style.width = `${pct}%`;
    bar.className = `h-full transition-all duration-200 ${
      t.isCharging
        ? 'bg-cyan-400'
        : pct > 35
          ? 'bg-emerald-400'
          : pct > 15
            ? 'bg-amber-400'
            : 'bg-rose-500'
    }`;
    txt.textContent = `${pct}%`;

    if (t.isCharging) {
      this.chargeBanner.classList.remove('hidden');
      const cp = Math.round(t.chargeProgress * 100);
      this.chargeBanner.innerHTML = `
        <div class="glass-panel border border-cyan-400/60 rounded-2xl px-4 py-2 text-xs font-bold text-cyan-200 flex items-center gap-2 shadow-lg">
          <span class="animate-pulse">⚡</span>
          Charging City Safari… ${cp}%
        </div>
      `;
    } else {
      this.chargeBanner.classList.add('hidden');
    }
  }

  updateMissionGuide(
    label: string | null,
    sub: string,
    distanceMeters: number,
    kind: 'pickup' | 'dropoff' | null,
  ): void {
    if (!label || !kind) {
      this.missionBanner.classList.add('hidden');
      return;
    }
    const distStr =
      distanceMeters >= 1000
        ? `${(distanceMeters / 1000).toFixed(2)} km`
        : `${Math.round(distanceMeters)} m`;
    const color = kind === 'pickup' ? 'text-emerald-300 border-emerald-400/60' : 'text-orange-300 border-orange-400/60';
    const badge = kind === 'pickup' ? 'PICKUP' : 'DROP-OFF';
    this.missionBanner.classList.remove('hidden');
    this.missionBanner.innerHTML = `
      <div class="glass-panel ${color} rounded-2xl px-4 py-2 flex items-center gap-3 shadow-xl">
        <span class="text-[10px] font-black tracking-wider px-2 py-0.5 rounded-full bg-white/15">${badge}</span>
        <div class="leading-tight">
          <div class="text-xs sm:text-sm font-bold text-white whitespace-nowrap">${label}</div>
          <div class="text-[10px] text-slate-300">${sub}</div>
        </div>
        <div class="text-sm font-black tabular-nums pl-1">${distStr}</div>
      </div>
    `;
  }

  showRideOffer(mission: RideMission): void {
    this.rideToastWrap.innerHTML = `
      <div class="animate-toast-in glass-light rounded-2xl p-3.5 text-slate-900 border border-sky-200 shadow-2xl">
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <span class="text-[10px] font-black uppercase tracking-wider bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full">
            New Ride Request
          </span>
          <span class="text-xs font-black text-emerald-700">Est. Rs. ${mission.estimatedFare}</span>
        </div>
        <div class="text-sm font-bold text-slate-900">
          Passenger: ${mission.passengerName}
        </div>
        <div class="text-xs text-slate-600 mt-0.5 font-medium">
          ${mission.pickup.name.split('/')[0].trim()} → ${mission.dropoff.name.split('/')[0].trim()}
        </div>
        <div class="grid grid-cols-2 gap-2 mt-3">
          <button id="ride-accept-btn" type="button" class="rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs py-2 cursor-pointer shadow">
            Accept Ride
          </button>
          <button id="ride-skip-btn" type="button" class="rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs py-2 cursor-pointer">
            Skip
          </button>
        </div>
      </div>
    `;
    this.rideToastWrap.querySelector('#ride-accept-btn')!.addEventListener('click', () => {
      this.clearRideToast();
      this.callbacks.onAcceptRide();
    });
    this.rideToastWrap.querySelector('#ride-skip-btn')!.addEventListener('click', () => {
      this.clearRideToast();
      this.callbacks.onSkipRide();
    });
  }

  showRideCompleted(mission: RideMission): void {
    const bonus = mission.lastSpeedBonus ?? 0;
    const total = mission.lastTotalFare ?? mission.estimatedFare;
    const rating = mission.lastRating ?? 4.9;
    this.rideToastWrap.innerHTML = `
      <div class="animate-toast-in glass-light rounded-2xl p-4 text-slate-900 border border-amber-300 shadow-2xl">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
            Trip Complete!
          </span>
          <span class="text-xs font-bold text-amber-600">${rating.toFixed(1)} ★</span>
        </div>
        <div class="mt-2 flex items-baseline justify-between">
          <div class="text-sm font-bold">${mission.passengerName} arrived</div>
          <div class="font-display text-2xl font-bold text-emerald-700">+Rs. ${total}</div>
        </div>
        <div class="text-[11px] text-slate-600 mt-1 flex justify-between">
          <span>Base Fare: Rs. ${mission.estimatedFare}</span>
          <span>${bonus > 0 ? `Speed Bonus: +Rs. ${bonus}` : 'Smooth Drive'}</span>
        </div>
        <button id="ride-next-btn" type="button" class="mt-3 w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-2.5 cursor-pointer shadow">
          Next Ride →
        </button>
      </div>
    `;
    this.rideToastWrap.querySelector('#ride-next-btn')!.addEventListener('click', () => {
      this.clearRideToast();
      this.callbacks.onNextRide();
    });
  }

  clearRideToast(): void {
    this.rideToastWrap.innerHTML = '';
  }

  showDiscoveryToast(name: string, nepaliName: string, detail?: string): void {
    const el = document.createElement('div');
    el.className =
      'animate-toast-in glass-panel border border-amber-400/70 rounded-2xl px-4 py-2.5 text-white shadow-xl max-w-xs';
    el.innerHTML = `
      <div class="text-[10px] font-black uppercase tracking-wider text-amber-300">✨ Discovered (+20 XP)</div>
      <div class="text-sm font-bold leading-snug">${name}</div>
      <div class="text-[11px] text-amber-100/85">${nepaliName}</div>
      ${detail ? `<div class="text-[10px] text-sky-200/90 mt-0.5">${detail}</div>` : ''}
    `;
    this.discoveryToastWrap.appendChild(el);
    window.setTimeout(() => {
      el.style.transition = 'opacity 320ms ease';
      el.style.opacity = '0';
      window.setTimeout(() => el.remove(), 350);
    }, 4200);
  }
}
