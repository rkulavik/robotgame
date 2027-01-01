import * as THREE from 'three';
import {
  createPerforatedFloorTextures,
  createHazardTexture,
  createGrateTexture,
  createSpaceBackdropTexture,
} from './textures.js';
import { BLOCK_TYPES, TOOL_TYPES, CELL_SIZE, buildBlockMesh, buildToolMesh } from './blocks.js';

export const DECK_SIZE = 18; // Playable perforated metal floor size (18m x 18m)
export const BUILD_PAD_CENTER = new THREE.Vector3(0, 0, -2.55); // Center of the assembly pad
export const BUILD_PAD_HALF = 2; // Build grid spans x,z ∈ [-2..2] (5×5 cells!)
export const WALL_X = 7.2; // Climbable perforated steel side walls at x = ±7.2
export const CEILING_Y = 6.4; // Climbable perforated steel overhead ceiling deck at y = 6.4
export const CLIMB_Z_MIN = -7.6;
export const CLIMB_Z_MAX = 7.6;

/**
 * Builds the orbital space fabrication bay:
 * - Deep space dome with glowing curved planet limb & drifting orbital trusses
 * - Heavy perforated metal floor with uniform 1-inch grid holes + bump/roughness depth
 * - Highlighted build assembly pad with hazard border & grid lines
 * - Overhead steel trusses, catwalk grates, bay railings, and moody industrial lighting
 * - Heavy metal storage racks stocked with selectable polyomino blocks around the deck
 */
export function buildEnvironment(scene) {
  // ---- DEEP SPACE SKYBOX ----
  const skyTex = createSpaceBackdropTexture();
  const skyGeo = new THREE.SphereGeometry(130, 32, 24);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // Curved glowing planet horizon floating outside the back bay windows
  const planetGroup = new THREE.Group();
  planetGroup.position.set(14, -28, -58);
  scene.add(planetGroup);

  const planetGeo = new THREE.SphereGeometry(34, 48, 36);
  const planetMat = new THREE.MeshStandardMaterial({
    color: 0x264e7a,
    emissive: 0x0c2440,
    emissiveIntensity: 0.45,
    roughness: 0.85,
    metalness: 0.1,
  });
  const planet = new THREE.Mesh(planetGeo, planetMat);
  planetGroup.add(planet);

  // Atmospheric rim halo
  const haloGeo = new THREE.SphereGeometry(35.3, 40, 28);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x3ea8ff,
    transparent: true,
    opacity: 0.22,
    side: THREE.BackSide,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  planetGroup.add(halo);

  // Distant rotating orbital ring truss
  const orbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(48, 0.35, 10, 96),
    new THREE.MeshStandardMaterial({ color: 0x627388, metalness: 0.8, roughness: 0.35 })
  );
  orbitalRing.position.set(0, 6, -42);
  orbitalRing.rotation.set(Math.PI * 0.44, 0.25, 0.1);
  scene.add(orbitalRing);

  // ---- LIGHTING (cold solar key + warm industrial fill + planet bounce) ----
  const hemiLight = new THREE.HemisphereLight(0x8ec5ff, 0x1e2530, 0.85);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xeef6ff, 2.25);
  sunLight.position.set(14, 22, 12);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 65;
  const d = 14;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const warmBayLight = new THREE.PointLight(0xffb870, 28, 28, 1.4);
  warmBayLight.position.set(-7, 7, 2);
  scene.add(warmBayLight);

  const coolPadLight = new THREE.PointLight(0x4fd4ff, 22, 24, 1.5);
  coolPadLight.position.set(5, 6.5, -5);
  scene.add(coolPadLight);

  // Subtle uplights so the underside of the climbable ceiling & hanging robot read clearly!
  const uplightW = new THREE.PointLight(0x88ccff, 18, 22, 1.3);
  uplightW.position.set(-4.2, 2.2, 0.5);
  scene.add(uplightW);
  const uplightE = new THREE.PointLight(0xffcf96, 16, 22, 1.3);
  uplightE.position.set(4.2, 2.2, 0.5);
  scene.add(uplightE);

  // ---- PERFORATED METAL FLOOR (1-inch grid holes!) ----
  const floorTex = createPerforatedFloorTextures();
  const repeat = DECK_SIZE * 1.15;
  floorTex.map.repeat.set(repeat, repeat);
  floorTex.bumpMap.repeat.set(repeat, repeat);
  floorTex.roughnessMap.repeat.set(repeat, repeat);

  const floorGeo = new THREE.BoxGeometry(DECK_SIZE, 0.4, DECK_SIZE);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.045,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.62,
    metalness: 0.72,
  });
  const floorDeck = new THREE.Mesh(floorGeo, floorMat);
  floorDeck.position.set(0, -0.2, 0);
  floorDeck.receiveShadow = true;
  scene.add(floorDeck);

  // ---- CLIMBABLE PERFORATED WALLS (West x=-7.2, East x=+7.2) & CEILING (y=6.4) ----
  // Same 1-inch round hole steel decking so the robot's boot-sole rubber grommet pins lock into ANY surface!
  const wallLength = CLIMB_Z_MAX - CLIMB_Z_MIN;
  const wallHeight = CEILING_Y;

  const wallTex = createPerforatedFloorTextures();
  wallTex.map.repeat.set(wallLength * 1.05, wallHeight * 1.05);
  wallTex.bumpMap.repeat.set(wallLength * 1.05, wallHeight * 1.05);
  wallTex.roughnessMap.repeat.set(wallLength * 1.05, wallHeight * 1.05);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.042,
    roughnessMap: wallTex.roughnessMap,
    roughness: 0.58,
    metalness: 0.74,
  });

  const ceilTex = createPerforatedFloorTextures();
  ceilTex.map.repeat.set(WALL_X * 2 * 1.05, wallLength * 1.05);
  ceilTex.bumpMap.repeat.set(WALL_X * 2 * 1.05, wallLength * 1.05);
  ceilTex.roughnessMap.repeat.set(WALL_X * 2 * 1.05, wallLength * 1.05);
  // Slightly brighten ceiling material so underside holes catch light cleanly
  const ceilMat = new THREE.MeshStandardMaterial({
    map: ceilTex.map,
    bumpMap: ceilTex.bumpMap,
    bumpScale: 0.042,
    roughnessMap: ceilTex.roughnessMap,
    roughness: 0.55,
    metalness: 0.62,
    emissive: 0x0c1522,
    emissiveIntensity: 0.45,
    side: THREE.FrontSide,
  });

  const wallGeo = new THREE.BoxGeometry(0.32, wallHeight, wallLength);
  const westWall = new THREE.Mesh(wallGeo, wallMat);
  westWall.position.set(-WALL_X - 0.16, wallHeight / 2, (CLIMB_Z_MIN + CLIMB_Z_MAX) / 2);
  westWall.receiveShadow = true;
  scene.add(westWall);

  const eastWall = new THREE.Mesh(wallGeo, wallMat);
  eastWall.position.set(WALL_X + 0.16, wallHeight / 2, (CLIMB_Z_MIN + CLIMB_Z_MAX) / 2);
  eastWall.receiveShadow = true;
  scene.add(eastWall);

  // Subtle glowing climb-strip markers along floor-wall seams & wall-ceiling seams
  const climbStripMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.55 });
  const seamStripMat = new THREE.MeshBasicMaterial({ color: 0x2ee58d, transparent: true, opacity: 0.65 });
  for (const sx of [-1, 1]) {
    const wallInnerX = sx * WALL_X - sx * 0.015;
    // Bottom floor-to-wall glowing transition rail
    const lowRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, wallLength - 0.8), seamStripMat);
    lowRail.position.set(wallInnerX, 0.08, (CLIMB_Z_MIN + CLIMB_Z_MAX) / 2);
    scene.add(lowRail);
    // Top wall-to-ceiling glowing transition rail
    const highRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, wallLength - 0.8), climbStripMat);
    highRail.position.set(wallInnerX, CEILING_Y - 0.08, (CLIMB_Z_MIN + CLIMB_Z_MAX) / 2);
    scene.add(highRail);
    // Vertical structural ribs across the perforated walls
    for (const rz of [-6.0, -2.0, 2.0, 6.0]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallHeight, 0.18), new THREE.MeshStandardMaterial({ color: 0x2a3442, metalness: 0.78, roughness: 0.42 }));
      rib.position.set(sx * (WALL_X + 0.02), wallHeight / 2, rz);
      scene.add(rib);
    }
  }

  // Overhead Perforated Ceiling Deck — split into left/right perforated runways + rear bridge
  // so there's a sleek central skylight framing the stars while giving a huge climbable ceiling!
  const ceilPanelGeo = new THREE.BoxGeometry(5.6, 0.28, wallLength);
  const ceilLeft = new THREE.Mesh(ceilPanelGeo, ceilMat);
  ceilLeft.position.set(-WALL_X + 2.8, CEILING_Y + 0.14, (CLIMB_Z_MIN + CLIMB_Z_MAX) / 2);
  ceilLeft.receiveShadow = true;
  scene.add(ceilLeft);

  const ceilRight = new THREE.Mesh(ceilPanelGeo, ceilMat);
  ceilRight.position.set(WALL_X - 2.8, CEILING_Y + 0.14, (CLIMB_Z_MIN + CLIMB_Z_MAX) / 2);
  ceilRight.receiveShadow = true;
  scene.add(ceilRight);

  // Center connecting ceiling bridge near the front so you can walk across from Left Wall -> Ceiling -> Right Wall!
  const ceilBridge = new THREE.Mesh(new THREE.BoxGeometry(WALL_X * 2, 0.28, 5.2), ceilMat);
  ceilBridge.position.set(0, CEILING_Y + 0.14, 0.0);
  ceilBridge.receiveShadow = true;
  scene.add(ceilBridge);

  // Bright cyan skylight edge framing bars on the ceiling
  const skyEdgeMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.48 });
  for (const sx of [-1, 1]) {
    const skyBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, wallLength), skyEdgeMat);
    skyBar.position.set(sx * (WALL_X - 5.6), CEILING_Y - 0.02, 0);
    scene.add(skyBar);
  }

  // Heavy steel sub-deck frame & under-hull ribs
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x262e38,
    metalness: 0.78,
    roughness: 0.42,
  });
  const trimSteelMat = new THREE.MeshStandardMaterial({
    color: 0x4c5a6b,
    metalness: 0.8,
    roughness: 0.34,
  });
  const hazardTex = createHazardTexture();
  hazardTex.repeat.set(14, 1);
  const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55, metalness: 0.3 });

  const subFrame = new THREE.Mesh(new THREE.BoxGeometry(DECK_SIZE + 0.9, 0.6, DECK_SIZE + 0.9), beamMat);
  subFrame.position.set(0, -0.68, 0);
  scene.add(subFrame);

  // Hazard perimeter curbs around the deck
  const borderHalf = DECK_SIZE / 2 + 0.16;
  const curbGeoX = new THREE.BoxGeometry(DECK_SIZE + 0.6, 0.14, 0.32);
  const curbGeoZ = new THREE.BoxGeometry(0.32, 0.14, DECK_SIZE + 0.6);
  const curbN = new THREE.Mesh(curbGeoX, hazardMat);
  curbN.position.set(0, 0.04, -borderHalf);
  const curbS = curbN.clone();
  curbS.position.set(0, 0.04, borderHalf);
  const curbW = new THREE.Mesh(curbGeoZ, hazardMat);
  curbW.position.set(-borderHalf, 0.04, 0);
  const curbE = curbW.clone();
  curbE.position.set(borderHalf, 0.04, 0);
  scene.add(curbN, curbS, curbW, curbE);

  // ---- INDUSTRIAL SAFETY RAILINGS (open space view behind!) ----
  const railMat = new THREE.MeshStandardMaterial({ color: 0xe3a829, metalness: 0.4, roughness: 0.4 });
  function addRailingSegment(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const seg = new THREE.Group();
    seg.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    seg.rotation.y = angle;

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, len), railMat);
    topBar.position.y = 1.05;
    seg.add(topBar);

    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, len), trimSteelMat);
    midBar.position.y = 0.56;
    seg.add(midBar);

    const posts = Math.max(2, Math.floor(len / 2.6) + 1);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1) - 0.5;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.08, 0.075), trimSteelMat);
      post.position.set(0, 0.54, t * len);
      post.castShadow = true;
      seg.add(post);
    }
    scene.add(seg);
  }
  const rh = DECK_SIZE / 2 + 0.1;
  addRailingSegment(-rh, -rh, rh, -rh);
  addRailingSegment(-rh, -rh, -rh, rh);
  addRailingSegment(rh, -rh, rh, rh);

  // ---- HEAVY METAL OVERHEAD GANTRY TRUSSES & CATWALK GRATES ----
  const grateTex = createGrateTexture();
  grateTex.repeat.set(8, 2);
  const grateMat = new THREE.MeshStandardMaterial({
    map: grateTex,
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    metalness: 0.85,
    roughness: 0.38,
  });

  const pillarCoords = [
    [-8.6, -8.6],
    [8.6, -8.6],
    [-8.6, 0],
    [8.6, 0],
    [-8.6, 8.6],
    [8.6, 8.6],
  ];
  for (const [px, pz] of pillarCoords) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.2, 0.45), beamMat);
    col.position.set(px, 4.1, pz);
    col.castShadow = true;
    scene.add(col);

    // Base collar plate
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, 0.75), trimSteelMat);
    base.position.set(px, 0.09, pz);
    scene.add(base);

    // Vertical LED work-strip on pillar
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 2.8, 0.06),
      new THREE.MeshBasicMaterial({ color: pz < 0 ? 0x38e8ff : 0xffae34 })
    );
    strip.position.set(px + (px < 0 ? 0.24 : -0.24), 4.0, pz);
    scene.add(strip);
  }

  // Overhead cross I-beams spanning left-right (above the ceiling deck so they never block hanging!)
  for (const bz of [-8.6, 0, 8.6]) {
    const truss = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.42, 0.38), beamMat);
    truss.position.set(0, 8.1, bz);
    truss.castShadow = true;
    scene.add(truss);
  }
  // Exterior side catwalk grates kept behind the climbable walls
  for (const sx of [-8.2, 8.2]) {
    const catwalk = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.4), grateMat);
    catwalk.rotation.x = -Math.PI / 2;
    catwalk.rotation.z = Math.PI / 2;
    catwalk.position.set(sx, 6.65, 0);
    scene.add(catwalk);
  }

  // Exterior space pipes & heavy metal canisters floating/mounted along the deck perimeter
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x6f7e90, metalness: 0.72, roughness: 0.34 });
  for (let i = -1; i <= 1; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.6, 18), tankMat);
    tank.position.set(i * 4.2, -0.2, -10.5);
    tank.rotation.z = Math.PI / 2;
    scene.add(tank);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.25, 18), hazardMat);
    band.position.set(i * 4.2, -0.2, -10.5);
    band.rotation.z = Math.PI / 2;
    scene.add(band);
  }

  // Small decorative grate panels flanking the bay sides
  const sideGrate = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 10), grateMat);
  sideGrate.rotation.x = -Math.PI / 2;
  sideGrate.position.set(-10.8, -0.05, -2);
  scene.add(sideGrate);
  const sideGrateR = sideGrate.clone();
  sideGrateR.position.set(10.8, -0.05, -2);
  scene.add(sideGrateR);

  // ---- BUILD ASSEMBLY PAD (where players build reverse-Tetris structures) ----
  const padSpan = (BUILD_PAD_HALF * 2 + 1) * CELL_SIZE;
  const padGroup = new THREE.Group();
  padGroup.position.copy(BUILD_PAD_CENTER);
  scene.add(padGroup);

  const padBase = new THREE.Mesh(
    new THREE.BoxGeometry(padSpan + 0.35, 0.024, padSpan + 0.35),
    new THREE.MeshStandardMaterial({
      color: 0x1a2634,
      metalness: 0.7,
      roughness: 0.45,
      transparent: true,
      opacity: 0.78,
    })
  );
  padBase.position.y = 0.012;
  padBase.receiveShadow = true;
  padGroup.add(padBase);

  // Crisp glowing assembly grid lines
  const gridHelper = new THREE.GridHelper(padSpan, BUILD_PAD_HALF * 2 + 1, 0x38e8ff, 0x2a6988);
  gridHelper.position.y = 0.028;
  padGroup.add(gridHelper);

  // Corner glowing bracket markers on the build pad
  const cornerMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff });
  const cOff = padSpan / 2 + 0.14;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.08), cornerMat);
      b1.position.set(sx * (cOff - 0.17), 0.03, sz * cOff);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.42), cornerMat);
      b2.position.set(sx * cOff, 0.03, sz * (cOff - 0.17));
      padGroup.add(b1, b2);
    }
  }

  // Subtle floating dust motes / space-bay particles
  const dustCount = 120;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 18;
    dustPos[i * 3 + 1] = 0.6 + Math.random() * 6.5;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0x99d8ff, size: 0.045, transparent: true, opacity: 0.45 });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // ---- METAL STORAGE RACKS STOCKED WITH POLYOMINO BLOCKS ----
  // Placed along Left (-X) and Right (+X) flanks so the robot can easily reach & choose any shape!
  const rackSlots = [];

  function buildRackFrame(x, z, yaw, labelColor) {
    const rack = new THREE.Group();
    rack.position.set(x, 0, z);
    rack.rotation.y = yaw;
    scene.add(rack);

    const w = 10.6;
    const d = 1.65;

    // Metal shelf platform raised slightly off the perforated floor
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), trimSteelMat);
    shelf.position.set(0, 0.12, 0);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    rack.add(shelf);

    // Side safety rail & upper gantry bar (signature industrial rack look!)
    const backRail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.1), beamMat);
    backRail.position.set(0, 2.55, -d / 2 + 0.08);
    rack.add(backRail);

    const accentStrip = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.4, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color: labelColor })
    );
    accentStrip.position.set(0, 0.14, d / 2 + 0.02);
    rack.add(accentStrip);

    // Four vertical heavy steel legs/uprights
    for (const sx of [-w / 2 + 0.18, -w / 6, w / 6, w / 2 - 0.18]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.65, 0.14), beamMat);
      post.position.set(sx, 1.32, -d / 2 + 0.08);
      post.castShadow = true;
      rack.add(post);

      const frontLeg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.12), beamMat);
      frontLeg.position.set(sx, 0.09, d / 2 - 0.12);
      rack.add(frontLeg);
    }

    return rack;
  }

  // Left rack holds lighter & classic stair-step shapes (Mono, Domino, Tri-Step, Bar-3)
  // Positioned tight alongside the build pad so an anchored robot can pivot & place directly!
  const leftRack = buildRackFrame(-4.25, -2.0, Math.PI / 2, 0x38e8ff);
  // Right rack holds heavy 4-cube shapes (T-Clamp, Z-Step, Quad Core, L-Bracket)
  const rightRack = buildRackFrame(4.25, -2.0, -Math.PI / 2, 0xffae34);

  const leftTypes = ['mono', 'domino', 'tristep', 'bar3'];
  const rightTypes = ['t4', 'z4', 'sq4', 'l4'];

  function populateRackSide(rackGroup, typeIds, worldX, facingSign) {
    typeIds.forEach((id, idx) => {
      const type = BLOCK_TYPES.find((b) => b.id === id);
      const localX = -3.75 + idx * 2.5;
      const mesh = buildBlockMesh(type, type.cubes);
      mesh.position.set(localX, 0.2, 0.05);
      mesh.scale.setScalar(0.84);
      rackGroup.add(mesh);

      // Compute world position for pickup proximity checks
      const worldPos = new THREE.Vector3();
      mesh.getWorldPosition(worldPos);

      // Floor pickup pad marker right in front of each rack slot
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.4, 24),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(type.accent),
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
        })
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(localX, 0.014, 1.58);
      rackGroup.add(marker);

      rackSlots.push({
        type,
        surface: 'floor',
        rackGroup,
        localPos: new THREE.Vector3(localX, 0.2, 0.05),
        worldPos,
        facingSign,
        pickupPos: new THREE.Vector3(),
        mesh,
        marker,
        restockTimer: 0,
      });
    });
  }

  populateRackSide(leftRack, leftTypes, -4.25, 1);
  populateRackSide(rightRack, rightTypes, 4.25, -1);

  // ---- WALL-MOUNTED & CEILING-SUSPENDED COLLECTIBLE BLOCKS ----
  // Mounted on heavy steel dock brackets attached directly to the perforated walls & ceiling!
  const bracketMat = new THREE.MeshStandardMaterial({ color: 0x3b4959, metalness: 0.85, roughness: 0.3 });

  function addMountedBlock(typeId, surf, pos, rotEuler, normalOffset) {
    const type = BLOCK_TYPES.find((b) => b.id === typeId);
    const holder = new THREE.Group();
    holder.position.copy(pos);
    holder.rotation.set(rotEuler[0], rotEuler[1], rotEuler[2]);
    scene.add(holder);

    // Compact steel dock plate bolted to the perforated surface
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 1.15), bracketMat);
    plate.position.set(0, 0.04, 0);
    holder.add(plate);

    // Subtle glowing dock indicator ring so players spot wall/ceiling blocks clearly!
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.56, 24),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(surf === 'ceiling' ? '#c894ff' : '#ffbe4d'),
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
      })
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(0, 0.095, 0);
    holder.add(marker);

    const mesh = buildBlockMesh(type, type.cubes);
    mesh.scale.setScalar(0.76);
    mesh.position.set(0, 0.14, 0);
    holder.add(mesh);

    const worldPos = new THREE.Vector3();
    holder.getWorldPosition(worldPos);
    const pickupPos = worldPos.clone().add(normalOffset);

    rackSlots.push({
      type,
      surface: surf,
      rackGroup: holder,
      localPos: new THREE.Vector3(0, 0.14, 0),
      worldPos,
      facingSign: 0,
      pickupPos,
      mesh,
      marker,
      restockTimer: 0,
      restockDuration: 7.5,
    });
  }

  // West Wall mounted blocks (normal = +X)
  addMountedBlock('domino', 'wall-left', new THREE.Vector3(-WALL_X + 0.02, 2.7, 4.6), [0, 0, -Math.PI / 2], new THREE.Vector3(0.4, 0, 0));
  addMountedBlock('tristep', 'wall-left', new THREE.Vector3(-WALL_X + 0.02, 4.1, 0.4), [0, 0, -Math.PI / 2], new THREE.Vector3(0.4, 0, 0));

  // East Wall mounted blocks (normal = -X)
  addMountedBlock('bar3', 'wall-right', new THREE.Vector3(WALL_X - 0.02, 2.7, 4.6), [0, 0, Math.PI / 2], new THREE.Vector3(-0.4, 0, 0));
  addMountedBlock('t4', 'wall-right', new THREE.Vector3(WALL_X - 0.02, 4.1, 0.4), [0, 0, Math.PI / 2], new THREE.Vector3(-0.4, 0, 0));

  // Ceiling suspended blocks (normal = -Y, hanging right off the perforated overhead ceiling!)
  addMountedBlock('mono', 'ceiling', new THREE.Vector3(-3.9, CEILING_Y - 0.02, 0.6), [Math.PI, 0, 0], new THREE.Vector3(0, -0.45, 0));
  addMountedBlock('z4', 'ceiling', new THREE.Vector3(0.0, CEILING_Y - 0.02, 0.2), [Math.PI, 0, 0], new THREE.Vector3(0, -0.45, 0));
  addMountedBlock('sq4', 'ceiling', new THREE.Vector3(3.9, CEILING_Y - 0.02, 0.6), [Math.PI, 0, 0], new THREE.Vector3(0, -0.45, 0));

  // ---- HEAVY TOOLS ATTACHED TO WALLS & HANGING FROM CEILING ----
  function addMountedTool(toolId, surf, pos, rotEuler, normalOffset) {
    const tool = TOOL_TYPES.find((t) => t.id === toolId);
    const holder = new THREE.Group();
    holder.position.copy(pos);
    holder.rotation.set(rotEuler[0], rotEuler[1], rotEuler[2]);
    scene.add(holder);

    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.07, 16), bracketMat);
    plate.position.set(0, 0.035, 0);
    holder.add(plate);

    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.58, 24),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(tool.color),
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(0, 0.085, 0);
    holder.add(marker);

    const mesh = buildToolMesh(tool);
    mesh.position.set(0, 0.14, 0);
    holder.add(mesh);

    const worldPos = new THREE.Vector3();
    holder.getWorldPosition(worldPos);
    const pickupPos = worldPos.clone().add(normalOffset);

    rackSlots.push({
      type: tool,
      isTool: true,
      surface: surf,
      rackGroup: holder,
      localPos: new THREE.Vector3(0, 0.14, 0),
      worldPos,
      facingSign: 0,
      pickupPos,
      mesh,
      marker,
      restockTimer: 0,
      restockDuration: 12.0,
    });
  }

  // West Wall tool: Torque Wrench (45 kg)
  addMountedTool('wrench', 'wall-left', new THREE.Vector3(-WALL_X + 0.02, 2.2, 2.3), [0, 0, -Math.PI / 2], new THREE.Vector3(0.4, 0, 0));
  // East Wall tool: Plasma Welder (65 kg)
  addMountedTool('welder', 'wall-right', new THREE.Vector3(WALL_X - 0.02, 2.2, 2.3), [0, 0, Math.PI / 2], new THREE.Vector3(-0.4, 0, 0));
  // Ceiling hanging tools: Mag-Driver Drill (85 kg) & Hydraulic Spreader (110 kg)
  addMountedTool('drill', 'ceiling', new THREE.Vector3(-2.1, CEILING_Y - 0.02, -1.6), [Math.PI, 0, 0], new THREE.Vector3(0, -0.45, 0));
  addMountedTool('spreader', 'ceiling', new THREE.Vector3(2.1, CEILING_Y - 0.02, -1.6), [Math.PI, 0, 0], new THREE.Vector3(0, -0.45, 0));

  // Sync world positions once added to scene
  scene.updateMatrixWorld(true);
  for (const slot of rackSlots) {
    slot.mesh.getWorldPosition(slot.worldPos);
    if (slot.surface === 'floor') {
      slot.pickupPos.set(slot.worldPos.x + slot.facingSign * 1.52, 0, slot.worldPos.z);
    }
  }

  function updateEnvironment(time, dt) {
    orbitalRing.rotation.z += dt * 0.018;
    planet.rotation.y += dt * 0.008;
    dustPoints.rotation.y += dt * 0.025;
    dustPoints.position.y = Math.sin(time * 0.4) * 0.12;

    // Gentle hover/restock animation for empty rack slots
    for (const slot of rackSlots) {
      if (slot.restockTimer > 0) {
        slot.restockTimer -= dt;
        if (slot.restockTimer <= 0) {
          const fresh = slot.isTool ? buildToolMesh(slot.type) : buildBlockMesh(slot.type, slot.type.cubes);
          fresh.position.copy(slot.localPos);
          fresh.position.y = slot.surface === 'floor' ? 2.6 : 0.85; // Drops smoothly onto dock mount!
          fresh.scale.setScalar(slot.isTool ? 1.0 : slot.surface === 'floor' ? 0.84 : 0.76);
          slot.rackGroup.add(fresh);
          slot.mesh = fresh;
        }
      } else if (slot.mesh && slot.mesh.position.y > slot.localPos.y + 0.005) {
        slot.mesh.position.y = Math.max(slot.localPos.y, slot.mesh.position.y - dt * 4.8);
      }
    }
  }

  return {
    rackSlots,
    updateEnvironment,
    floorDeck,
  };
}
