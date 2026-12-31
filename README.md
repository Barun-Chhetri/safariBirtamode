# safariBirtamode

[![Play Live](https://img.shields.io/badge/Play%20Live-safaribirtamode.barunchamlagain.me-0ea5e9?style=for-the-badge)](https://safaribirtamode.barunchamlagain.me)

**Live Demo:** [https://safaribirtamode.barunchamlagain.me](https://safaribirtamode.barunchamlagain.me)

A browser-based 3D driving and exploration game where you drive a **blue City Safari e-rickshaw** through the streets of **Birtamode, Jhapa, Nepal** — built on real OpenStreetMap roads and landmarks.

## Features
- **Custom 3D City Safari E-Rickshaw:** Procedural Three.js model featuring glossy electric-blue body panels, curved windshield with wiper blade, 3 chrome-rimmed multi-LED roof spotlights, twin red front coil springs, rear roof vent, rolled white side curtains, interior cabin fan, spinning alloy wheels, headlights at dusk, and onboard passenger slot.
- **Real Birtamode Map (Offline-Safe):** Anchored at **Mukti Chowk** (`26.6430° N, 87.9910° E`) with real Mahendra Highway, Bhadrapur Road, Shanischare Road, and surrounding streets. Loads instantaneously from cached data or the built-in fallback dataset and seamlessly refreshes from the free OpenStreetMap Overpass API.
- **Authentic Jhapa Town Visuals:** Weathered concrete highway asphalt with black-and-white curbed planted median dividers, faded zebra crossings, parked roadside scooters, corrugated royal-blue / rusty / red / green tin roofs, flat concrete roofs with water tanks and solar panels, rolling-shutter Nepali shopfronts, bilingual Nepali/English signboards, overhead cables, and Terai trees & palms.
- **8 City Landmarks + 15 Educational Institutions (23 Discoverable Spots):** Mukti Chowk, B&C Medical College Teaching Hospital, Sainik Mode, Urbashi Chowk, Kankai Hospital, Birtamode Bus Park, Hanuman Central / City Center, Anarmani / Charpane, the Khanepani elevated water tower — plus walled 3D campuses for **Little Flowers' English School (LFES)**, **Kanchanjunga English Higher Secondary School**, **Birat Jyoti**, **Newton's Education Academy**, **Manakamana College**, **Balmiki Education Foundation**, **St. Xavier's School (Deonia)**, **Amity Secondary School**, **Everest Smart Education Academy**, **Green Field World School**, **Takshashila Progressive English School**, **Devi Secondary School**, **Mahendra Ratna Secondary School**, **Nidi Secondary School & Indreni Campus**, and **Aadarsha School of Management**, complete with an interactive map filter (`M`).
- **Safari Missions & Free Explore:** Accept passenger ride requests, follow the golden road-graph route line, earn NPR fares + speed bonuses, discover landmarks, recharge at 2 cyan EV charging bays, and save progress in `localStorage`.
- **Living Streets & Procedural Audio:** Ambient left-hand traffic (buses, motorbikes, colored e-rickshaws), pedestrians, Morning / Golden Hour / Dusk lighting toggle, and Web Audio API synthesized electric motor hum, double-beep horn, chimes, and fare sounds.
- **Lightweight Performance:** Uses `InstancedMesh`, merged road geometries, soft contact shadows, and capped DPR for smooth browser performance on integrated GPUs.

## Controls
| Key | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / Reverse |
| `A` / `D` or `←` / `→` | Steer |
| `Space` | Handbrake |
| `H` | Honk City Safari horn |
| `C` | Toggle 3rd-person / 1st-person driver camera |
| `M` | Toggle expanded live 2D map |
| `R` | Reset to nearest road center |

On mobile and narrow viewports, on-screen touch controls appear automatically.

## Tech Stack
- [Vite](https://vite.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Three.js](https://threejs.org/)
- [Tailwind CSS v4](https://tailwindcss.com/)
- OpenStreetMap Overpass API (with built-in offline fallback)
- Web Audio API

## Run Locally
```bash
npm install
npm run dev
```

Build for production:
```bash
npm run build
npm run preview
```
