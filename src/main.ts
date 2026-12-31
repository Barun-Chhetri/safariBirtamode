import './style.css';
import * as THREE from 'three';
import type { BuildingCollider, GameMode, TimeOfDay, WorldRoad } from './types';
import {
  fetchOverpassBirtamode,
  loadInitialMapData,
  projectMapData,
  shouldRefreshFromOverpass,
} from './map/osmLoader';
import { CHARGING_STATIONS, LANDMARKS } from './map/landmarks';
import { WORLD_RADIUS, clamp } from './map/projection';
import { RoadGraph } from './map/roadGraph';
import { buildBirtamodeWorld, type WorldHandles } from './map/worldBuilder';
import { createCitySafari } from './entities/citySafari';
import { TrafficSystem } from './entities/traffic';
import { PedestrianSystem } from './entities/pedestrians';
import { createInputController } from './game/input';
import { SafariAudio } from './game/audio';
import { MissionManager } from './game/missionManager';
import { getAverageRating, loadSaveData, saveGameData } from './game/storage';
import { createStartOverlay } from './ui/startOverlay';
import { MinimapController } from './ui/minimap';
import { GameHud } from './ui/hud';

const TIME_ORDER: TimeOfDay[] = ['morning', 'golden', 'dusk'];

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

// --- Renderer ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false; // Lightweight for smooth 60 FPS on Intel MacBook Pro
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// --- Scene & Lighting (Warm Golden-Hour Sun + Cool Sky Fill + Soft Exponential Haze) ---
const scene = new THREE.Scene();
const fog = new THREE.FogExp2(0xe6ccb0, 0.00095);
scene.fog = fog;
scene.background = new THREE.Color(0xe6ccb0);

const hemiLight = new THREE.HemisphereLight(0xc2dcf7, 0x8b7358, 1.05);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffd79c, 2.15);
sunLight.position.set(-140, 95, 130);
scene.add(sunLight);
scene.add(sunLight.target);

// --- Camera ---
const camera = new THREE.PerspectiveCamera(
  56,
  window.innerWidth / window.innerHeight,
  0.2,
  3000,
);
camera.position.set(22, 11, 24);

// --- Persistent Save & Audio & Input ---
const save = loadSaveData();
const discoveredSet = new Set<string>(save.discoveredLandmarks);
const audio = new SafariAudio(save.muted);
const input = createInputController();

// --- Initial Map & World Build ---
let mapData = loadInitialMapData();
let projected = projectMapData(mapData);
let roadGraph = new RoadGraph(projected.roads);
let world: WorldHandles = buildBirtamodeWorld(projected.roads, projected.buildings, discoveredSet);
scene.add(world.root);

let traffic = new TrafficSystem(projected.roads);
scene.add(traffic.group);

let pedestrians = new PedestrianSystem(projected.roads);
scene.add(pedestrians.group);

// --- Player City Safari E-Rickshaw ---
const safari = createCitySafari();
scene.add(safari.root);

// Spawn cleanly on Mahendra Highway just east of Mukti Chowk roundabout
const playerState = {
  x: 15.5,
  z: 2.5,
  heading: -Math.PI * 0.54, // facing west toward Mukti Chowk monument initially
  speed: 0,
  steer: 0,
  battery: 100,
  isCharging: false,
  chargeProgress: 0,
  cameraMode: 'third' as 'third' | 'first',
  started: false,
  mode: 'missions' as GameMode,
};
safari.root.position.set(playerState.x, 0.145, playerState.z);
safari.root.rotation.y = playerState.heading;

// --- Time-of-Day Preset Applicator ---
function applyTimeOfDay(mode: TimeOfDay): void {
  save.timeOfDay = mode;
  world.applyTimeOfDay(mode);
  const isDusk = mode === 'dusk';
  safari.setLightsNightMode(isDusk);

  if (mode === 'morning') {
    fog.color.setHex(0xd4e4f0);
    fog.density = 0.00088;
    scene.background = new THREE.Color(0xd4e4f0);
    hemiLight.color.setHex(0xd9ecff);
    hemiLight.groundColor.setHex(0x888072);
    hemiLight.intensity = 1.15;
    sunLight.color.setHex(0xfff6e5);
    sunLight.intensity = 1.75;
    renderer.toneMappingExposure = 1.05;
  } else if (mode === 'golden') {
    fog.color.setHex(0xe6ccb0);
    fog.density = 0.00095;
    scene.background = new THREE.Color(0xe6ccb0);
    hemiLight.color.setHex(0xc2dcf7);
    hemiLight.groundColor.setHex(0x8b7358);
    hemiLight.intensity = 1.05;
    sunLight.color.setHex(0xffd79c);
    sunLight.intensity = 2.15;
    renderer.toneMappingExposure = 1.08;
  } else {
    fog.color.setHex(0x1f2440);
    fog.density = 0.00155;
    scene.background = new THREE.Color(0x1f2440);
    hemiLight.color.setHex(0x818cf8);
    hemiLight.groundColor.setHex(0x1e293b);
    hemiLight.intensity = 0.65;
    sunLight.color.setHex(0xfb923c);
    sunLight.intensity = 0.85;
    renderer.toneMappingExposure = 1.1;
  }
  hud.updateTimeOfDay(mode);
  saveGameData(save);
}

// --- Mission Manager ---
const missions = new MissionManager(roadGraph);

function syncMissionVisuals(): void {
  const m = missions.active;
  if (!m || missions.phase === 'idle' || missions.phase === 'offered' || missions.phase === 'completed') {
    world.pickupMarker.visible = false;
    world.dropoffMarker.visible = false;
    world.clearRoute();
    safari.setPassengerVisible(false);
    hud.updateMissionGuide(null, '', 0, null);
    return;
  }

  if (missions.phase === 'to_pickup') {
    world.pickupMarker.visible = true;
    world.pickupMarker.position.set(m.pickup.position.x, 0, m.pickup.position.z);
    world.dropoffMarker.visible = false;
    safari.setPassengerVisible(false);
    world.updateRoute(m.routeToPickup, 0xfbbf24);
  } else if (missions.phase === 'to_dropoff') {
    world.pickupMarker.visible = false;
    world.dropoffMarker.visible = true;
    world.dropoffMarker.position.set(m.dropoff.position.x, 0, m.dropoff.position.z);
    safari.setPassengerVisible(true, m.passengerShirtColor);
    world.updateRoute(m.routeToDropoff, 0xfbbf24);
  }
}

// --- Reset Vehicle to Nearest Road Center ---
function resetToNearestRoad(): void {
  const nearest = roadGraph.nearestPointOnRoad({ x: playerState.x, z: playerState.z });
  if (nearest) {
    // Avoid spawning right inside Mukti Chowk monument island
    let nx = nearest.point.x;
    let nz = nearest.point.z;
    const distOrigin = Math.hypot(nx, nz);
    if (distOrigin < 12) {
      nx = 15.5;
      nz = 2.5;
    }
    playerState.x = nx;
    playerState.z = nz;
    playerState.heading = nearest.heading;
  } else {
    playerState.x = 15.5;
    playerState.z = 2.5;
    playerState.heading = -Math.PI * 0.54;
  }
  playerState.speed = 0;
  playerState.steer = 0;
  safari.root.position.set(playerState.x, 0.145, playerState.z);
  safari.root.rotation.y = playerState.heading;
}

// --- UI Components ---
const minimap = new MinimapController(uiRoot, projected.roads);

const hud = new GameHud(uiRoot, input, {
  onCycleTimeOfDay() {
    const idx = TIME_ORDER.indexOf(save.timeOfDay);
    applyTimeOfDay(TIME_ORDER[(idx + 1) % TIME_ORDER.length]);
  },
  onToggleMute() {
    save.muted = !save.muted;
    audio.setMuted(save.muted);
    hud.updateMuted(save.muted);
    saveGameData(save);
  },
  onAcceptRide() {
    const accepted = missions.acceptOffer({ x: playerState.x, z: playerState.z });
    if (accepted) {
      audio.playPickup();
      syncMissionVisuals();
    }
  },
  onSkipRide() {
    missions.skipOffer();
    syncMissionVisuals();
  },
  onNextRide() {
    missions.queueNextOffer(0.4);
    syncMissionVisuals();
  },
  onOpenStart() {
    playerState.started = false;
    playerState.speed = 0;
    hud.setVisible(false);
    minimap.setVisible(false);
    minimap.setExpanded(false);
    startOverlay.updateStats(save.tripsCompleted, save.totalEarnings, discoveredSet.size);
    startOverlay.show();
  },
  onToggleMap() {
    minimap.toggle();
  },
  onToggleCam() {
    playerState.cameraMode = playerState.cameraMode === 'third' ? 'first' : 'third';
  },
  onReset() {
    resetToNearestRoad();
  },
});

const startOverlay = createStartOverlay(
  uiRoot,
  save.driverName,
  {
    trips: save.tripsCompleted,
    earnings: save.totalEarnings,
    discovered: discoveredSet.size,
    totalLandmarks: LANDMARKS.length,
  },
  {
    onStart(driverName, mode) {
      save.driverName = driverName;
      saveGameData(save);
      audio.unlock();
      playerState.mode = mode;
      playerState.started = true;
      hud.updateStats(save.driverName, save.totalEarnings, save.tripsCompleted, getAverageRating(save));
      hud.setVisible(true);
      minimap.setVisible(true);
      startOverlay.hide();

      missions.reset();
      hud.clearRideToast();
      syncMissionVisuals();
      if (mode === 'missions') {
        const offer = missions.createOffer({ x: playerState.x, z: playerState.z });
        hud.showRideOffer(offer);
        audio.playRideRequest();
      }
    },
  },
);

hud.setMapSourceLabel(mapData.source);
hud.updateStats(save.driverName, save.totalEarnings, save.tripsCompleted, getAverageRating(save));
hud.updateMuted(save.muted);
applyTimeOfDay(save.timeOfDay);

// --- Non-blocking Background Overpass API Refresh ---
function hotSwapWorld(newRoads: WorldRoad[], newBuildings: ReturnType<typeof projectMapData>['buildings'], source: 'overpass' | 'cache' | 'fallback'): void {
  scene.remove(world.root);
  world.dispose();
  scene.remove(traffic.group);
  scene.remove(pedestrians.group);

  projected = { roads: newRoads, buildings: newBuildings };
  roadGraph = new RoadGraph(newRoads);
  world = buildBirtamodeWorld(newRoads, newBuildings, discoveredSet);
  world.applyTimeOfDay(save.timeOfDay);
  scene.add(world.root);

  traffic = new TrafficSystem(newRoads);
  scene.add(traffic.group);
  pedestrians = new PedestrianSystem(newRoads);
  scene.add(pedestrians.group);

  minimap.setRoads(newRoads);
  missions.setGraph(roadGraph);
  if (missions.active) {
    missions.active.routeToPickup = roadGraph.findRoute(
      { x: playerState.x, z: playerState.z },
      missions.active.pickup.position,
    );
    missions.active.routeToDropoff = roadGraph.findRoute(
      missions.active.pickup.position,
      missions.active.dropoff.position,
    );
  }
  syncMissionVisuals();
  hud.setMapSourceLabel(source);
}

if (shouldRefreshFromOverpass(mapData)) {
  fetchOverpassBirtamode(7500).then((fresh) => {
    if (!fresh) return;
    mapData = fresh;
    const nextProj = projectMapData(fresh);
    if (nextProj.roads.length >= 12) {
      hotSwapWorld(nextProj.roads, nextProj.buildings, fresh.source);
    }
  });
}

// --- Soft Sliding Collision against Oriented Building Boxes ---
function resolveCollisions(colliders: BuildingCollider[]): void {
  const playerR = 1.05;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      playerState.x + playerR < c.minX ||
      playerState.x - playerR > c.maxX ||
      playerState.z + playerR < c.minZ ||
      playerState.z - playerR > c.maxZ
    ) {
      continue;
    }

    // Transform player position into box local coordinates
    const dx = playerState.x - c.cx;
    const dz = playerState.z - c.cz;
    const cos = Math.cos(-c.angle);
    const sin = Math.sin(-c.angle);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;

    const clampedX = clamp(lx, -c.rx, c.rx);
    const clampedZ = clamp(lz, -c.rz, c.rz);
    const ox = lx - clampedX;
    const oz = lz - clampedZ;
    const distSq = ox * ox + oz * oz;

    if (distSq < playerR * playerR) {
      let pushX = ox;
      let pushZ = oz;
      if (distSq < 1e-5) {
        // Inside box center — push out along shallowest axis
        const penX = c.rx - Math.abs(lx);
        const penZ = c.rz - Math.abs(lz);
        if (penX < penZ) {
          pushX = lx >= 0 ? penX + playerR : -(penX + playerR);
          pushZ = 0;
        } else {
          pushX = 0;
          pushZ = lz >= 0 ? penZ + playerR : -(penZ + playerR);
        }
      } else {
        const d = Math.sqrt(distSq);
        const pushMag = playerR - d;
        pushX = (ox / d) * pushMag;
        pushZ = (oz / d) * pushMag;
      }

      // Rotate push vector back to world space
      const wCos = Math.cos(c.angle);
      const wSin = Math.sin(c.angle);
      playerState.x += pushX * wCos - pushZ * wSin;
      playerState.z += pushX * wSin + pushZ * wCos;

      // Gentle speed damping so player slides along smoothly without getting stuck
      playerState.speed *= 0.86;
    }
  }

  // Keep player inside playable Birtamode radius
  const radial = Math.hypot(playerState.x, playerState.z);
  const maxR = WORLD_RADIUS - 35;
  if (radial > maxR) {
    const s = maxR / radial;
    playerState.x *= s;
    playerState.z *= s;
    playerState.speed *= 0.82;
  }
}

// --- Smooth Camera State ---
const camTargetPos = new THREE.Vector3();
const camTargetLook = new THREE.Vector3();
const currentLook = new THREE.Vector3(0, 1.5, 0);

// --- Resize Handler ---
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
});

// --- Main Loop ---
const clock = new THREE.Clock();
let elapsedTime = 0;
let lastChargeFullPlayed = false;

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  elapsedTime += dt;

  // World & ambient updates
  world.animate(elapsedTime);

  const honkTriggered = playerState.started && input.consumeHonkPress();
  if (honkTriggered) audio.playHorn();

  if (playerState.started) {
    if (input.consumeCameraToggle()) {
      playerState.cameraMode = playerState.cameraMode === 'third' ? 'first' : 'third';
    }
    if (input.consumeMapToggle()) {
      minimap.toggle();
    }
    if (input.consumeReset()) {
      resetToNearestRoad();
    }
  }

  // --- Arcade E-Rickshaw Physics ---
  let longAccel = 0;
  let lateralAccel = 0;

  if (playerState.started) {
    const isLowBattery = playerState.battery <= 0.2;
    const maxForward = isLowBattery ? 3.2 : 10.6; // ~38 km/h normal feel
    const maxReverse = -4.2;
    const accelRate = isLowBattery ? 3.0 : 7.4;

    const prevSpeed = playerState.speed;

    if (input.brake) {
      playerState.speed += (0 - playerState.speed) * Math.min(1, dt * 8.5);
      if (Math.abs(playerState.speed) < 0.1) playerState.speed = 0;
    } else if (input.forward) {
      playerState.speed = Math.min(maxForward, playerState.speed + accelRate * dt);
      if (playerState.battery > 0 && !playerState.isCharging) {
        playerState.battery = Math.max(0, playerState.battery - 0.42 * dt);
      }
    } else if (input.backward) {
      playerState.speed = Math.max(maxReverse, playerState.speed - (playerState.speed > 0 ? 11.5 : 4.8) * dt);
      if (playerState.speed < 0 && playerState.battery > 0 && !playerState.isCharging) {
        playerState.battery = Math.max(0, playerState.battery - 0.25 * dt);
      }
    } else {
      // Gentle rolling friction
      const drag = Math.exp(-dt * 2.2);
      playerState.speed *= drag;
      if (Math.abs(playerState.speed) < 0.08) playerState.speed = 0;
    }

    longAccel = (playerState.speed - prevSpeed) / Math.max(dt, 0.001);

    // Gentle 3-wheeler steering
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const maxSteer = 0.56;
    playerState.steer += (steerInput * maxSteer - playerState.steer) * Math.min(1, dt * 9);

    if (Math.abs(playerState.speed) > 0.12) {
      const speedFactor = clamp(Math.abs(playerState.speed) / 4.2, 0.22, 1.0);
      const turnDir = playerState.speed >= 0 ? 1 : -1;
      const yawRate = playerState.steer * 2.35 * speedFactor * turnDir;
      playerState.heading += yawRate * dt;
      lateralAccel = yawRate * playerState.speed;
    }

    playerState.x += Math.sin(playerState.heading) * playerState.speed * dt;
    playerState.z += Math.cos(playerState.heading) * playerState.speed * dt;

    resolveCollisions(world.colliders);

    safari.root.position.set(playerState.x, 0.145, playerState.z);
    safari.root.rotation.y = playerState.heading;

    audio.updateMotor(Math.abs(playerState.speed), true);

    // --- EV Charging Stations ---
    let onPad = false;
    for (const st of CHARGING_STATIONS) {
      const d = Math.hypot(playerState.x - st.position.x, playerState.z - st.position.z);
      if (d <= st.radius + 1.0 && Math.abs(playerState.speed) < 2.2) {
        onPad = true;
        break;
      }
    }

    if (onPad && playerState.battery < 99.6) {
      playerState.isCharging = true;
      playerState.battery = Math.min(100, playerState.battery + 33.4 * dt);
      playerState.chargeProgress = playerState.battery / 100;
      audio.playChargeHum(playerState.chargeProgress);
      lastChargeFullPlayed = false;
    } else if (onPad && playerState.battery >= 99.6) {
      playerState.isCharging = false;
      playerState.chargeProgress = 1;
      if (!lastChargeFullPlayed) {
        lastChargeFullPlayed = true;
        audio.playChargeComplete();
      }
    } else {
      playerState.isCharging = false;
      playerState.chargeProgress = playerState.battery / 100;
    }

    // --- Landmark & School Campus Discovery (~38 m radius) ---
    for (const lm of LANDMARKS) {
      if (discoveredSet.has(lm.id)) continue;
      const d = Math.hypot(playerState.x - lm.position.x, playerState.z - lm.position.z);
      if (d <= 38) {
        discoveredSet.add(lm.id);
        save.discoveredLandmarks = Array.from(discoveredSet);
        saveGameData(save);
        world.setLandmarkDiscovered(lm.id);
        const detail =
          lm.ward || lm.programs
            ? [lm.ward, lm.roadLabel, lm.programs].filter(Boolean).join(' • ')
            : undefined;
        hud.showDiscoveryToast(lm.name, lm.nepaliName, detail);
        audio.playDiscovery();
      }
    }

    // --- Mission Flow ---
    if (playerState.mode === 'missions') {
      const newOffer = missions.tickIdleOffer(dt, { x: playerState.x, z: playerState.z }, true);
      if (newOffer) {
        hud.showRideOffer(newOffer);
        audio.playRideRequest();
      }

      const progress = missions.checkProgress(dt, { x: playerState.x, z: playerState.z }, playerState.speed);
      if (progress.event === 'picked_up' && progress.mission) {
        audio.playPickup();
        syncMissionVisuals();
      } else if (progress.event === 'completed' && progress.mission) {
        const fare = progress.mission.lastTotalFare ?? progress.mission.estimatedFare;
        const rating = progress.mission.lastRating ?? 4.9;
        save.totalEarnings += fare;
        save.tripsCompleted += 1;
        save.ratingSum += rating;
        save.ratingCount += 1;
        saveGameData(save);
        hud.updateStats(save.driverName, save.totalEarnings, save.tripsCompleted, getAverageRating(save));
        audio.playFareComplete();
        syncMissionVisuals();
        hud.showRideCompleted(progress.mission);
      }

      const target = missions.getActiveTarget();
      if (target && (missions.phase === 'to_pickup' || missions.phase === 'to_dropoff')) {
        const dTarget = Math.hypot(target.position.x - playerState.x, target.position.z - playerState.z);
        const sub =
          missions.phase === 'to_pickup'
            ? `Pick up ${missions.active?.passengerName ?? 'passenger'} • slow down in ring`
            : `Drop off ${missions.active?.passengerName ?? 'passenger'} • slow down in ring`;
        hud.updateMissionGuide(
          target.name.split('/')[0].trim(),
          sub,
          dTarget,
          missions.phase === 'to_pickup' ? 'pickup' : 'dropoff',
        );
      }
    }

    // HUD telemetry & Minimap
    hud.updateTelemetry({
      x: playerState.x,
      z: playerState.z,
      heading: playerState.heading,
      speedMs: playerState.speed,
      speedKmh: playerState.speed * 3.6,
      battery: playerState.battery,
      isCharging: playerState.isCharging,
      chargeProgress: playerState.chargeProgress,
      isReversing: playerState.speed < -0.15,
      isHonking: input.honkHeld || honkTriggered,
      cameraMode: playerState.cameraMode,
    });

    minimap.render({
      playerPos: { x: playerState.x, z: playerState.z },
      playerHeading: playerState.heading,
      route: missions.getActiveRoute(),
      activeTarget: missions.getActiveTarget(),
      targetKind:
        missions.phase === 'to_pickup'
          ? 'pickup'
          : missions.phase === 'to_dropoff'
            ? 'dropoff'
            : null,
      discoveredIds: discoveredSet,
    });
  } else {
    audio.updateMotor(0, false);
  }

  safari.updateVisuals(
    playerState.speed,
    playerState.steer,
    lateralAccel,
    longAccel,
    honkTriggered,
    dt,
  );

  // Update AI traffic & pedestrians
  traffic.update(dt, { x: playerState.x, z: playerState.z }, input.honkHeld || honkTriggered);
  pedestrians.update(dt, elapsedTime, { x: playerState.x, z: playerState.z }, input.honkHeld || honkTriggered);

  // Keep golden sun angled smoothly relative to player
  sunLight.position.set(playerState.x - 140, 95, playerState.z + 130);
  sunLight.target.position.set(playerState.x, 0, playerState.z);
  world.skyDome.position.set(playerState.x, 0, playerState.z);

  // --- Camera Choreography ---
  if (!playerState.started) {
    // Gentle scenic orbit around Mukti Chowk showcasing the blue City Safari
    const angle = elapsedTime * 0.19 + 0.6;
    const radius = 26;
    camTargetPos.set(Math.sin(angle) * radius + 4, 9.2 + Math.sin(elapsedTime * 0.35) * 1.4, Math.cos(angle) * radius + 2);
    camTargetLook.set(6, 2.2, 1.5);
    camera.position.lerp(camTargetPos, Math.min(1, dt * 2.5));
    currentLook.lerp(camTargetLook, Math.min(1, dt * 3));
    camera.lookAt(currentLook);
  } else if (playerState.cameraMode === 'first') {
    // First-person driver view looking cleanly through the curved windshield
    const cos = Math.cos(playerState.heading);
    const sin = Math.sin(playerState.heading);
    const eyeX = playerState.x + sin * 0.36;
    const eyeZ = playerState.z + cos * 0.36;
    camTargetPos.set(eyeX, 1.62, eyeZ);
    camTargetLook.set(
      eyeX + sin * 20,
      1.48,
      eyeZ + cos * 20,
    );
    camera.position.lerp(camTargetPos, Math.min(1, dt * 18));
    currentLook.lerp(camTargetLook, Math.min(1, dt * 18));
    camera.lookAt(currentLook);
  } else {
    // Smooth third-person chase camera
    const followDist = 9.2 + Math.abs(playerState.speed) * 0.22;
    const followHeight = 4.65;
    const sin = Math.sin(playerState.heading);
    const cos = Math.cos(playerState.heading);
    camTargetPos.set(
      playerState.x - sin * followDist,
      followHeight,
      playerState.z - cos * followDist,
    );
    camTargetLook.set(
      playerState.x + sin * 5.2,
      1.65,
      playerState.z + cos * 5.2,
    );
    camera.position.lerp(camTargetPos, Math.min(1, dt * 6.5));
    currentLook.lerp(camTargetLook, Math.min(1, dt * 8.5));
    camera.lookAt(currentLook);
  }

  renderer.render(scene, camera);
}

animate();
