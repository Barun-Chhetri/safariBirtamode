import * as THREE from 'three';

export interface CitySafariRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  frontFork: THREE.Group;
  frontWheel: THREE.Group;
  rearLeftWheel: THREE.Group;
  rearRightWheel: THREE.Group;
  passengerMesh: THREE.Group;
  passengerShirtMat: THREE.MeshStandardMaterial;
  headlightBeam: THREE.SpotLight;
  headlightMat: THREE.MeshStandardMaterial;
  roofLensMat: THREE.MeshStandardMaterial;
  hornPulseRing: THREE.Mesh;
  driverHeadPos: THREE.Vector3;
  setLightsNightMode: (isDusk: boolean) => void;
  setPassengerVisible: (visible: boolean, shirtHex?: string) => void;
  updateVisuals: (
    speedMs: number,
    steerAngle: number,
    lateralAccel: number,
    longAccel: number,
    honkActive: boolean,
    dt: number,
  ) => void;
}

function createFrontWheel(radius: number, width: number): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9 });
  const blackRimMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    metalness: 0.65,
    roughness: 0.25,
  });
  const brushedHubMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.22,
  });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
  tire.rotation.z = Math.PI / 2;

  // Glossy black alloy front rim (matches new photo!)
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.57, radius * 0.57, width + 0.02, 12),
    blackRimMat,
  );
  rim.rotation.z = Math.PI / 2;

  // Brushed metal center hub cap
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.045, 10),
    brushedHubMat,
  );
  hub.rotation.z = Math.PI / 2;

  g.add(tire, rim, hub);
  return g;
}

function createRearWheel(radius: number, width: number): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9 });
  const silverRimMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    metalness: 0.9,
    roughness: 0.22,
  });
  const darkInnerMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    metalness: 0.5,
    roughness: 0.4,
  });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
  tire.rotation.z = Math.PI / 2;

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.015, 12),
    darkInnerMat,
  );
  barrel.rotation.z = Math.PI / 2;

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.52, 0.022, 6, 16),
    silverRimMat,
  );
  outerRing.rotation.y = Math.PI / 2;

  // Multi-spoke silver alloy rear rims (matches new photo!)
  const spokeGeo = new THREE.BoxGeometry(width + 0.032, radius * 0.98, 0.032);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(spokeGeo, silverRimMat);
    spoke.rotation.x = (i * Math.PI) / 4;
    g.add(spoke);
  }

  g.add(tire, barrel, outerRing);
  return g;
}

function createRedCoilSpring(): THREE.Group {
  const group = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.42,
    roughness: 0.28,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    metalness: 0.85,
    roughness: 0.25,
  });

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.38, 8), innerMat);
  group.add(rod);

  const ringGeo = new THREE.TorusGeometry(0.046, 0.014, 6, 12);
  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(ringGeo, redMat);
    ring.rotation.x = Math.PI / 2 + 0.17;
    ring.position.y = -0.15 + i * 0.06;
    group.add(ring);
  }
  return group;
}

function createDriverFigure(): THREE.Group {
  const g = new THREE.Group();
  const pants = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.26, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 }),
  );
  pants.position.set(0, 0.98, 0.08);
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.56, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.72 }),
  );
  torso.position.set(0, 1.32, 0.02);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xc99672, roughness: 0.65 }),
  );
  head.position.set(0, 1.72, 0.05);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 }),
  );
  hair.position.set(0, 1.75, 0.05);
  const arms = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.11, 0.36),
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.72 }),
  );
  arms.position.set(0, 1.32, 0.25);
  g.add(pants, torso, head, hair, arms);
  return g;
}

/**
 * Procedural 3D City Safari e-rickshaw faithfully modeled after
 * `Polished Blue Electric Tuk-Tuk.png`:
 * - Glossy electric sapphire blue body with embossed side ribs
 * - Matte black tubular frame, curved side entry grab bars & double front bullbar
 * - 3 chrome-rimmed multi-LED roof spotlights on sculpted black pods
 * - White rear roof vent/skylight cowling
 * - Tall curved windshield with bottom-right wiper blade
 * - Interior black ribbed cabin fan behind driver seat
 * - Twin bright red front coil springs flanking vertical oval LED headlight
 * - Chrome fender marker plate, curved chrome fender, orange round turn signals
 * - Black alloy front rim + brushed hub & multi-spoke silver alloy rear rims
 * - White rolled side rain curtains with black straps
 *
 * Forward direction is +Z.
 */
export function createCitySafari(): CitySafariRig {
  const root = new THREE.Group();

  // Lightweight soft contact shadow disc (zero GPU shadow-map overhead!)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 6, 32, 32, 30);
  grad.addColorStop(0, 'rgba(10,14,20,0.52)');
  grad.addColorStop(0.7, 'rgba(10,14,20,0.22)');
  grad.addColorStop(1, 'rgba(10,14,20,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 3.2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadowCanvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0.22, 0.03, -0.22);
  root.add(contactShadow);

  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  // Materials tuned to match `Polished Blue Electric Tuk-Tuk.png`
  const blueMat = new THREE.MeshStandardMaterial({
    color: 0x0d88d8,
    metalness: 0.42,
    roughness: 0.22,
  });
  const deepBlueMat = new THREE.MeshStandardMaterial({
    color: 0x0868a8,
    metalness: 0.38,
    roughness: 0.28,
  });
  const blackSteelMat = new THREE.MeshStandardMaterial({
    color: 0x15171c,
    metalness: 0.5,
    roughness: 0.42,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    roughness: 0.92,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe5e9ee,
    metalness: 0.94,
    roughness: 0.14,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    roughness: 0.52,
    metalness: 0.1,
  });
  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0xeef1f4,
    roughness: 0.62,
  });
  const whiteVentMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f9,
    roughness: 0.35,
    metalness: 0.12,
  });
  const turnSignalMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.62,
    roughness: 0.2,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef9c3,
    emissiveIntensity: 0.85,
    roughness: 0.15,
  });
  const roofLensMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xffffff,
    emissiveIntensity: 0.25,
    roughness: 0.2,
    metalness: 0.5,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.32,
    roughness: 0.06,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });

  // --- Lower Blue Chassis & Textured Black Rubber Footmat ---
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 2.2), blueMat);
  floor.position.set(0, 0.42, -0.28);
  bodyTilt.add(floor);

  const footMat = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.03, 0.92), rubberMat);
  footMat.position.set(0, 0.49, 0.34);
  bodyTilt.add(footMat);

  // Rear cabin molded blue side skirts with embossed horizontal rib trims
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 1.4), blueMat);
    skirt.position.set(side * 0.58, 0.68, -0.68);
    bodyTilt.add(skirt);

    // Embossed molded panel ribs
    for (const ry of [0.58, 0.72, 0.84]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 1.1), deepBlueMat);
      rib.position.set(side * 0.645, ry, -0.68);
      bodyTilt.add(rib);
    }

    // Blue step sill edge along passenger entry
    const stepEdge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.72), deepBlueMat);
    stepEdge.position.set(side * 0.59, 0.43, 0.3);
    bodyTilt.add(stepEdge);

    // Curved black tubular side entry grab-bar/armrest (distinctive in new photo!)
    const grabCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.6, 0.48, -0.1),
      new THREE.Vector3(side * 0.62, 0.98, -0.1),
      new THREE.Vector3(side * 0.62, 1.02, 0.08),
      new THREE.Vector3(side * 0.6, 0.48, 0.08),
    ]);
    bodyTilt.add(new THREE.Mesh(new THREE.TubeGeometry(grabCurve, 10, 0.022, 6, false), blackSteelMat));
  }

  // Rear blue panel & chrome bumper
  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.64, 0.14), blueMat);
  rearPanel.position.set(0, 0.72, -1.36);
  bodyTilt.add(rearPanel);

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.7,
  });
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.05), tailMat);
    tail.position.set(side * 0.42, 0.7, -1.44);
    bodyTilt.add(tail);
  }
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.075, 0.08), chromeMat);
  rearBumper.position.set(0, 0.42, -1.44);
  bodyTilt.add(rearBumper);

  // --- Front Cowl, Matte Black Wings, Orange Signals & Double Tubular Bullbar ---
  const frontCowl = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.48), blueMat);
  frontCowl.position.set(0, 0.76, 0.78);
  bodyTilt.add(frontCowl);

  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.64, 0.36), blackSteelMat);
    cheek.position.set(side * 0.41, 0.78, 0.88);
    cheek.rotation.y = side * -0.18;
    bodyTilt.add(cheek);

    // Big bright amber/orange round turn signals flanking front panel
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.086, 0.075, 0.06, 12),
      blackSteelMat,
    );
    housing.rotation.x = Math.PI / 2;
    housing.position.set(side * 0.41, 0.9, 1.05);
    bodyTilt.add(housing);

    const signalLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.072, 0.036, 12),
      turnSignalMat,
    );
    signalLens.rotation.x = Math.PI / 2;
    signalLens.position.set(side * 0.41, 0.9, 1.08);
    bodyTilt.add(signalLens);
  }

  // Double horizontal front tubular bar
  for (const [by, bz] of [
    [1.1, 1.1],
    [1.02, 1.12],
    [0.54, 1.03],
  ]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.08, 8), blackSteelMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, by, bz);
    bodyTilt.add(bar);
  }
  for (const side of [-1, 1]) {
    const bullPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.6, 8),
      blackSteelMat,
    );
    bullPost.position.set(side * 0.51, 0.82, 1.07);
    bullPost.rotation.x = 0.08;
    bodyTilt.add(bullPost);
  }

  // --- Interior: Handlebar, Leather Seats, Cabin Fan ---
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.56, 8), blackSteelMat);
  stem.position.set(0, 1.05, 0.56);
  stem.rotation.x = -0.25;
  bodyTilt.add(stem);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 8), blackSteelMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 1.24, 0.48);
  bodyTilt.add(handlebar);

  const dashPod = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.14), blackSteelMat);
  dashPod.position.set(0, 1.24, 0.62);
  bodyTilt.add(dashPod);

  // Driver seat with embossed blue base & black leather cushion
  const driverSeatBase = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.3, 0.48), blueMat);
  driverSeatBase.position.set(0, 0.62, 0.06);
  const driverCushion = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.48), leatherMat);
  driverCushion.position.set(0, 0.82, 0.06);
  const driverBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.38, 0.11), leatherMat);
  driverBack.position.set(0, 1.13, -0.18);
  bodyTilt.add(driverSeatBase, driverCushion, driverBack);

  // Ribbed circular black cabin fan behind driver seat (from the new photo!)
  const fanGroup = new THREE.Group();
  fanGroup.position.set(-0.24, 1.56, -0.18);
  const fanRim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 6, 16), blackSteelMat);
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 10), blackSteelMat);
  fanHub.rotation.x = Math.PI / 2;
  const fanMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.025, 12), rubberMat);
  fanMesh.rotation.x = Math.PI / 2;
  fanGroup.add(fanRim, fanMesh, fanHub);
  bodyTilt.add(fanGroup);

  // Driver figure
  bodyTilt.add(createDriverFigure());

  // Rear passenger facing benches in black leather
  const rearBenchBase = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.28, 0.44), deepBlueMat);
  rearBenchBase.position.set(0, 0.64, -1.04);
  const rearBenchCushion = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 0.44), leatherMat);
  rearBenchCushion.position.set(0, 0.84, -1.04);
  const rearBenchBack = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.44, 0.1), leatherMat);
  rearBenchBack.position.set(0, 1.12, -1.26);
  const frontFacingBench = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.38), leatherMat);
  frontFacingBench.position.set(0, 0.82, -0.44);
  bodyTilt.add(rearBenchBase, rearBenchCushion, rearBenchBack, frontFacingBench);

  // --- Black Tubular Frame Pillars ---
  for (const [px, pz] of [
    [-0.58, -1.3],
    [0.58, -1.3],
    [-0.58, -0.2],
    [0.58, -0.2],
    [-0.58, -0.75],
    [0.58, -0.75],
  ] as Array<[number, number]>) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.32, 8), blackSteelMat);
    p.position.set(px, 1.48, pz);
    bodyTilt.add(p);
  }
  for (const zPos of [-1.3, -0.2]) {
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.18, 8), blackSteelMat);
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, 2.08, zPos);
    bodyTilt.add(cross);
  }

  // --- Tall Curved Windshield + Bottom-Right Wiper Blade ---
  const wsCurvePoints = [
    new THREE.Vector3(0, 1.08, 1.11),
    new THREE.Vector3(0, 1.42, 1.09),
    new THREE.Vector3(0, 1.78, 0.92),
    new THREE.Vector3(0, 2.08, 0.6),
  ];
  for (const side of [-1, 1]) {
    const pts = wsCurvePoints.map((v) => new THREE.Vector3(side * 0.56, v.y, v.z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 14, 0.028, 8, false);
    bodyTilt.add(new THREE.Mesh(tube, blackSteelMat));
  }
  const wsBot = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.14, 8), blackSteelMat);
  wsBot.rotation.z = Math.PI / 2;
  wsBot.position.set(0, 1.1, 1.11);
  bodyTilt.add(wsBot);

  const glassShape = new THREE.BufferGeometry();
  const segs = 12;
  const gPositions: number[] = [];
  const gIndices: number[] = [];
  const centerCurve = new THREE.CatmullRomCurve3(wsCurvePoints);
  for (let i = 0; i <= segs; i++) {
    const p = centerCurve.getPoint(i / segs);
    gPositions.push(-0.54, p.y, p.z, 0.54, p.y, p.z);
    if (i < segs) {
      const idx = i * 2;
      gIndices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
    }
  }
  glassShape.setAttribute('position', new THREE.Float32BufferAttribute(gPositions, 3));
  glassShape.setIndex(gIndices);
  glassShape.computeVertexNormals();
  bodyTilt.add(new THREE.Mesh(glassShape, glassMat));

  // Windshield wiper blade (matching new photo!)
  const wiperArm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.022, 0.025), blackSteelMat);
  wiperArm.position.set(0.14, 1.38, 1.12);
  wiperArm.rotation.z = -0.22;
  wiperArm.rotation.x = -0.15;
  bodyTilt.add(wiperArm);

  // --- Glossy Blue Roof Canopy + White Rear Roof Vent + Rolled Side Curtains ---
  const canopyBase = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.075, 2.38), blackSteelMat);
  canopyBase.position.set(0, 2.1, -0.22);
  bodyTilt.add(canopyBase);

  const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.1, 2.32), blueMat);
  canopyTop.position.set(0, 2.175, -0.24);
  bodyTilt.add(canopyTop);

  // Sleek white roof vent/skylight cowling near rear top (new photo!)
  const roofVent = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.11, 0.72), whiteVentMat);
  roofVent.position.set(0, 2.27, -0.78);
  bodyTilt.add(roofVent);
  const ventTrim = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.76), blackSteelMat);
  ventTrim.position.set(0, 2.23, -0.78);
  bodyTilt.add(ventTrim);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.06, 0.25), blueMat);
  visor.position.set(0, 2.12, 0.96);
  visor.rotation.x = 0.2;
  bodyTilt.add(visor);

  // Rolled white rain curtains strapped along the eaves
  for (const side of [-1, 1]) {
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 1.56, 10),
      curtainMat,
    );
    roll.rotation.x = Math.PI / 2;
    roll.position.set(side * 0.65, 2.04, -0.5);
    bodyTilt.add(roll);
    for (const sz of [-1.05, -0.5, 0.05]) {
      const strap = new THREE.Mesh(
        new THREE.TorusGeometry(0.068, 0.011, 6, 12),
        blackSteelMat,
      );
      strap.position.set(side * 0.65, 2.04, sz);
      bodyTilt.add(strap);
    }
  }

  // --- Signature 3 Round Chrome-Rimmed MULTI-LED Roof Spotlights ---
  const roofBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.14), blackSteelMat);
  roofBar.position.set(0, 2.24, 0.72);
  bodyTilt.add(roofBar);

  const ledDotGeo = new THREE.CircleGeometry(0.014, 6);
  for (const sx of [-0.32, 0, 0.32]) {
    const pod = new THREE.Group();
    pod.position.set(sx, 2.34, 0.78);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.112, 0.105, 0.19, 16),
      blackSteelMat,
    );
    barrel.rotation.x = Math.PI / 2;

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 18), chromeMat);
    bezel.position.z = 0.095;

    const darkFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.095, 14),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.6 }),
    );
    darkFace.position.z = 0.096;

    // Multi-LED diode cluster inside each pod (matches new photo!)
    const centerLed = new THREE.Mesh(ledDotGeo, roofLensMat);
    centerLed.position.set(0, 0, 0.099);
    pod.add(barrel, bezel, darkFace, centerLed);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      const led = new THREE.Mesh(ledDotGeo, roofLensMat);
      led.position.set(Math.cos(a) * 0.052, Math.sin(a) * 0.052, 0.099);
      pod.add(led);
    }
    bodyTilt.add(pod);
  }

  // --- Front Fork (pivots when steering!) with Twin Red Coil Springs, Oval LED Headlight & Chrome Plate ---
  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.42, 0.96);
  root.add(frontFork);

  const springL = createRedCoilSpring();
  springL.position.set(-0.14, 0.28, 0.03);
  springL.rotation.x = -0.18;
  const springR = createRedCoilSpring();
  springR.position.set(0.14, 0.28, 0.03);
  springR.rotation.x = -0.18;
  frontFork.add(springL, springR);

  // Shiny curved chrome front fender
  const fender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.18, 14, 1, true, -0.75, 1.5),
    chromeMat,
  );
  fender.rotation.z = Math.PI / 2;
  fender.position.set(0, -0.05, 0.02);
  (fender.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  frontFork.add(fender);

  // Small rectangular chrome fender-top marker/horn plate (visible right above chrome fender!)
  const chromePlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.11), chromeMat);
  chromePlate.position.set(0, 0.17, 0.13);
  frontFork.add(chromePlate);

  // Vertical oval black-bodied LED headlight tucked between the red springs
  const hlBody = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.21, 0.13), blackSteelMat);
  hlBody.position.set(0, 0.33, 0.08);
  frontFork.add(hlBody);

  const hlLens = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.035, 12), headlightMat);
  hlLens.rotation.x = Math.PI / 2;
  hlLens.scale.set(0.88, 1, 1.25);
  hlLens.position.set(0, 0.33, 0.145);
  frontFork.add(hlLens);

  // Wheels matching the new photo (black front alloy, silver multi-spoke rear alloys!)
  const frontWheel = createFrontWheel(0.28, 0.15);
  frontWheel.position.set(0, -0.14, 0.02);
  frontFork.add(frontWheel);

  const rearLeftWheel = createRearWheel(0.28, 0.15);
  rearLeftWheel.position.set(-0.62, 0.28, -0.92);
  root.add(rearLeftWheel);

  const rearRightWheel = createRearWheel(0.28, 0.15);
  rearRightWheel.position.set(0.62, 0.28, -0.92);
  root.add(rearRightWheel);

  // --- Passenger Slot ---
  const passengerMesh = new THREE.Group();
  const passengerShirtMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.72,
  });
  const pLegs = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.26, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 }),
  );
  pLegs.position.set(0.14, 0.99, -0.92);
  const pTorso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.26), passengerShirtMat);
  pTorso.position.set(0.14, 1.33, -1.04);
  const pHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xc89570, roughness: 0.65 }),
  );
  pHead.position.set(0.14, 1.73, -1.03);
  const pHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 }),
  );
  pHair.position.set(0.14, 1.76, -1.03);
  passengerMesh.add(pLegs, pTorso, pHead, pHair);
  passengerMesh.visible = false;
  bodyTilt.add(passengerMesh);

  // --- Headlight SpotLight (active at Dusk) ---
  const headlightBeam = new THREE.SpotLight(0xfff4c2, 0, 54, Math.PI / 5.2, 0.55, 1.4);
  headlightBeam.position.set(0, 1.15, 1.2);
  const hlTarget = new THREE.Object3D();
  hlTarget.position.set(0, 0, 18);
  bodyTilt.add(hlTarget);
  headlightBeam.target = hlTarget;
  bodyTilt.add(headlightBeam);

  // --- Horn Pulse Ring ---
  const hornPulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.25, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  hornPulseRing.rotation.x = -Math.PI / 2;
  hornPulseRing.position.y = 0.3;
  root.add(hornPulseRing);

  let rollCurrent = 0;
  let pitchCurrent = 0;
  let hornTimer = 0;

  return {
    root,
    bodyTilt,
    frontFork,
    frontWheel,
    rearLeftWheel,
    rearRightWheel,
    passengerMesh,
    passengerShirtMat,
    headlightBeam,
    headlightMat,
    roofLensMat,
    hornPulseRing,
    driverHeadPos: new THREE.Vector3(0, 1.76, 0.08),
    setLightsNightMode(isDusk: boolean) {
      headlightBeam.intensity = isDusk ? 46 : 0;
      headlightMat.emissiveIntensity = isDusk ? 2.9 : 0.85;
      roofLensMat.emissiveIntensity = isDusk ? 2.2 : 0.25;
    },
    setPassengerVisible(visible: boolean, shirtHex?: string) {
      passengerMesh.visible = visible;
      if (shirtHex) passengerShirtMat.color.set(shirtHex);
    },
    updateVisuals(speedMs, steerAngle, lateralAccel, longAccel, honkActive, dt) {
      const wheelRot = (speedMs / 0.28) * dt;
      frontWheel.rotation.x += wheelRot;
      rearLeftWheel.rotation.x += wheelRot;
      rearRightWheel.rotation.x += wheelRot;

      frontFork.rotation.y = steerAngle;

      const targetRoll = THREE.MathUtils.clamp(-lateralAccel * 0.016, -0.095, 0.095);
      const targetPitch = THREE.MathUtils.clamp(-longAccel * 0.008, -0.045, 0.045);
      rollCurrent += (targetRoll - rollCurrent) * Math.min(1, dt * 8);
      pitchCurrent += (targetPitch - pitchCurrent) * Math.min(1, dt * 7);
      bodyTilt.rotation.z = rollCurrent;
      bodyTilt.rotation.x = pitchCurrent;

      if (honkActive) hornTimer = 0.42;
      if (hornTimer > 0) {
        hornTimer = Math.max(0, hornTimer - dt);
        const p = 1 - hornTimer / 0.42;
        const s = 1 + p * 5.2;
        hornPulseRing.scale.set(s, s, 1);
        (hornPulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.65;
      } else {
        (hornPulseRing.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    },
  };
}
