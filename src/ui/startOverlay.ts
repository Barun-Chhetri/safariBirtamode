import type { GameMode } from '../types';

export interface StartOverlayCallbacks {
  onStart: (driverName: string, mode: GameMode) => void;
}

export function createStartOverlay(
  container: HTMLElement,
  initialDriverName: string,
  stats: { trips: number; earnings: number; discovered: number; totalLandmarks: number },
  callbacks: StartOverlayCallbacks,
): {
  el: HTMLElement;
  hide: () => void;
  show: () => void;
  updateStats: (trips: number, earnings: number, discovered: number) => void;
} {
  let selectedMode: GameMode = 'missions';

  const el = document.createElement('div');
  el.className =
    'pointer-events-auto fixed inset-0 z-40 flex items-center justify-center p-4 bg-gradient-to-b from-black/35 via-black/15 to-black/45 transition-opacity duration-500';

  el.innerHTML = `
    <div class="glass-light w-full max-w-2xl rounded-3xl overflow-hidden text-slate-900 grid grid-cols-1 md:grid-cols-12 border border-white/60 shadow-2xl">
      <!-- Left: City Safari Photo Card -->
      <div class="relative md:col-span-5 h-56 md:h-auto bg-gradient-to-b from-slate-200 to-slate-400 overflow-hidden">
        <img
          src="/city-safari-blue.png"
          alt="Polished Blue City Safari E-Rickshaw in Birtamode"
          class="w-full h-full object-cover object-center"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/15 to-transparent"></div>
        <div class="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-sky-500/95 text-white px-3 py-1 text-[11px] font-bold tracking-wide uppercase shadow">
          <span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
          City Safari (Electric)
        </div>
        <div class="absolute bottom-3 left-3 right-3 text-white">
          <p class="text-[11px] uppercase tracking-wider text-sky-200 font-semibold">Mukti Chowk • Jhapa</p>
          <p class="text-sm font-semibold leading-snug">3D Blue E-Rickshaw modeled from your photo</p>
        </div>
      </div>

      <!-- Right: Trip Config -->
      <div class="md:col-span-7 p-6 md:p-7 flex flex-col justify-between gap-5">
        <div>
          <div class="flex items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[11px] font-bold">
              <span>🇳🇵</span> Birtamode, Nepal
            </span>
            <span id="start-saved-badge" class="text-[11px] font-semibold text-slate-500">
              ${stats.discovered}/${stats.totalLandmarks} spots • Rs. ${stats.earnings}
            </span>
          </div>

          <h1 class="font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900 mt-2">
            safariBirtamode
          </h1>
          <p class="text-sm text-slate-600 font-medium mt-0.5">
            3D City Safari Explorer — Jhapa, Nepal
          </p>
        </div>

        <div class="space-y-3.5">
          <div>
            <label for="driver-name-input" class="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Driver Name <span class="font-normal normal-case text-slate-400">(optional)</span>
            </label>
            <input
              id="driver-name-input"
              type="text"
              maxlength="24"
              value="${initialDriverName.replace(/"/g, '&quot;')}"
              placeholder="Enter your name"
              class="w-full rounded-xl border border-slate-300 bg-white/90 px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <span class="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Choose Mode
            </span>
            <div class="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-mode="missions"
                class="mode-btn rounded-xl border-2 p-2.5 text-left transition cursor-pointer border-sky-500 bg-sky-50 text-sky-950"
              >
                <div class="text-sm font-bold flex items-center gap-1.5">🚕 Safari Missions</div>
                <div class="text-[11px] text-slate-600 mt-0.5">Pickup &amp; drop-off for Rs.</div>
              </button>
              <button
                type="button"
                data-mode="free"
                class="mode-btn rounded-xl border-2 p-2.5 text-left transition cursor-pointer border-slate-200 bg-white/80 text-slate-700 hover:border-slate-300"
              >
                <div class="text-sm font-bold flex items-center gap-1.5">🧭 Free Explore</div>
                <div class="text-[11px] text-slate-600 mt-0.5">Roam real OSM streets</div>
              </button>
            </div>
          </div>
        </div>

        <div class="space-y-2">
          <button
            id="start-trip-btn"
            type="button"
            class="w-full rounded-2xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 active:scale-[0.99] text-white font-bold text-base py-3.5 shadow-lg shadow-sky-600/25 transition cursor-pointer"
          >
            Start Your Trip →
          </button>
          <p class="text-[11px] text-center text-slate-500 font-medium">
            Drive with <span class="font-bold text-slate-700">WASD / Arrows</span> • Horn <span class="font-bold text-slate-700">H</span> • Camera <span class="font-bold text-slate-700">C</span> • Map <span class="font-bold text-slate-700">M</span>
          </p>
        </div>
      </div>
    </div>
  `;

  const modeBtns = el.querySelectorAll<HTMLButtonElement>('.mode-btn');
  const setModeStyles = () => {
    modeBtns.forEach((btn) => {
      const m = btn.dataset.mode as GameMode;
      if (m === selectedMode) {
        btn.className =
          'mode-btn rounded-xl border-2 p-2.5 text-left transition cursor-pointer border-sky-500 bg-sky-50 text-sky-950 shadow-sm';
      } else {
        btn.className =
          'mode-btn rounded-xl border-2 p-2.5 text-left transition cursor-pointer border-slate-200 bg-white/80 text-slate-700 hover:border-slate-300';
      }
    });
  };
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMode = btn.dataset.mode as GameMode;
      setModeStyles();
    });
  });

  const nameInput = el.querySelector<HTMLInputElement>('#driver-name-input')!;
  const startBtn = el.querySelector<HTMLButtonElement>('#start-trip-btn')!;
  const savedBadge = el.querySelector<HTMLElement>('#start-saved-badge')!;

  const triggerStart = () => {
    const clean = nameInput.value.trim() || 'Sagar';
    callbacks.onStart(clean, selectedMode);
  };

  startBtn.addEventListener('click', triggerStart);
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') triggerStart();
  });

  container.appendChild(el);

  return {
    el,
    hide() {
      el.classList.add('opacity-0', 'pointer-events-none');
      window.setTimeout(() => {
        el.style.display = 'none';
      }, 380);
    },
    show() {
      el.style.display = 'flex';
      requestAnimationFrame(() => {
        el.classList.remove('opacity-0', 'pointer-events-none');
      });
    },
    updateStats(trips, earnings, discovered) {
      savedBadge.textContent = `${discovered}/${stats.totalLandmarks} spots • ${trips} trips • Rs. ${earnings}`;
    },
  };
}
