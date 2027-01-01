import * as THREE from 'three';
import {
  CELL_SIZE,
  BLUEPRINTS,
  buildBlockMesh,
  buildToolMesh,
  rotateCellsY,
  rotateCellsX,
  computeCellsCOM,
} from './blocks.js';
import { createTeslaRobot } from './robot.js';
import {
  buildEnvironment,
  DECK_SIZE,
  BUILD_PAD_CENTER,
  BUILD_PAD_HALF,
  WALL_X,
  CEILING_Y,
  CLIMB_Z_MIN,
  CLIMB_Z_MAX,
} from './environment.js';
import { sound } from './audio.js';

// ---- RENDERER & SCENE ----
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030710);
scene.fog = new THREE.FogExp2(0x050b16, 0.0125);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 220);

// ---- BUILD WORLD & ROBOT ----
const env = buildEnvironment(scene);
const robot = createTeslaRobot();
scene.add(robot.root);

// ---- PARTICLE SYSTEM (pneumatic puffs & metallic sparks) ----
const particles = [];
const puffGeo = new THREE.SphereGeometry(0.055, 6, 6);
function spawnBurst(origin, count, color, speed = 2.0, upward = 1.2, life = 0.55) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(puffGeo, mat);
    mesh.position.copy(origin);
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.random() * speed;
    mesh.userData = {
      vel: new THREE.Vector3(Math.cos(angle) * rad, Math.random() * upward + 0.3, Math.sin(angle) * rad),
      life,
      maxLife: life,
      scale: 0.6 + Math.random() * 1.1,
    };
    scene.add(mesh);
    particles.push(mesh);
  }
}

// ---- GAME STATE ----
const CAM_MODES = ['Follow', 'Pin Close-Up', 'Build View'];
const UNANCHORED_LIMIT = 210; // N·m equivalent: mono safe, domino risky, 3-4 cube blocks demand anchoring!
const ANCHOR_MULTIPLIER = 5.2; // Expanding rubber pin massively boosts stability limit
const TOPPLE_ANGLE = 0.62; // ~35.5 degrees -> topple over!

// Surface climbing & Rubber Insert Coefficient of Friction (μ) constants
const MU_RUBBER_STEEL = 1.05; // Static coefficient of friction of expanded elastomer grommet inside 1" steel hole
const NORMAL_CLAMP_FORCE = 1040; // Radial clamping force (N) produced by expanding rubber grommet
const MAX_GROMMET_GRIP = MU_RUBBER_STEEL * NORMAL_CLAMP_FORCE; // 1092 N static friction capacity!
const ROBOT_MASS_KG = 75; // Tesla Optimus-style humanoid robot body mass (kg)
const collectedTools = new Set(); // Wall & ceiling tool IDs safely brought back & secured!

let surface = 'floor'; // 'floor' | 'wall-left' | 'wall-right' | 'ceiling'
let surfaceNormal = new THREE.Vector3(0, 1, 0);
let fallVelY = 0;
let fallRotSpeed = 0;
let fallOriginSurface = 'floor';

let state = 'menu'; // 'menu' | 'playing' | 'falling' | 'gameover' | 'win'
let gameMode = 'blueprint'; // 'blueprint' | 'free'
let blueprintIndex = 0;
let camModeIndex = 0;

// Camera orbit offsets controlled by user drag + scroll
let camOrbitYaw = 0;
let camOrbitPitch = 0;
let camZoom = 1.0;
let isDragging = false;
let lastMouseX = 0;
let lastMouseY = 0;
let shakeAmount = 0;

// Robot physics & locomotion
const robotPos = new THREE.Vector3(0, 0, 2.2);
let robotYaw = Math.PI; // Facing toward the build pad (-Z)
let walkPhase = 0;
let prevVel = new THREE.Vector3();
let curVel = new THREE.Vector3();

// Anchor state (`L` key) + Friction-Fit Slip mechanics
let anchored = false;
let anchorProgress = 0; // animated 0..1
let prevRobotYaw = Math.PI;
let frictionSlip = 0; // 0 = seated tight, 1 = friction fit blown & pin ripped out!
let pinDiagramTimer = 0; // auto-hide countdown after locking
let pinDiagramDismissed = false;
let pinAnimElapsed = 0; // 0..1.4s animation progress each time lock engages
let lastSlipScreech = 0;
let toppleCause = 'torque'; // 'torque' | 'slip'

// Balance / inverted-pendulum tilt state
let tiltX = 0;
let tiltZ = 0;
let tiltVelX = 0;
let tiltVelZ = 0;
let topplePhase = 0;
let toppleDirX = 1;
let toppleDirZ = 0;
let currentTorque = 0;
let currentLimit = UNANCHORED_LIMIT;
let peakLoadPct = 0;

// Held block state (`P` pick/place, `R` rotate Y, `T` flip X, `Q`/`E` height)
let heldBlock = null; // { type, cells, mesh, heightOffset, worldVel... }
let ghostGroup = null;
let ghostTarget = null; // { gridX, gridY, gridZ, worldPos, valid, supportType }
let lastRackPromptSlot = null;

// Placed blocks on the Build Pad & Blueprint hologram
const occupiedCells = new Map(); // "x,y,z" -> placedBlockEntry
const placedBlocks = [];
let blueprintGroup = new THREE.Group();
scene.add(blueprintGroup);
let droppedBlock = null; // Tumbling block when robot topples

// Input keys + virtual mobile joystick
const keys = new Set();
let joyX = 0;
let joyZ = 0;
let joyPointerId = null;
let joyCenter = { x: 0, y: 0 };
const isTouchDevice =
  window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(hover: hover)').matches;
if (isTouchDevice) {
  document.body.classList.add('is-touch');
}

// ---- DOM REFERENCES ----
const $ = (id) => document.getElementById(id);
const hud = $('hud');
const startOverlay = $('start-overlay');
const gameoverOverlay = $('gameover-overlay');
const winOverlay = $('win-overlay');
const warningBanner = $('warning-banner');
const toastBanner = $('toast-banner');
const contextPill = $('context-pill');
const heldCard = $('held-card');
const heldSwatch = $('held-swatch');
const heldName = $('held-name');
const heldMeta = $('held-meta');
const anchorStatus = $('anchor-status');
const anchorStateEl = $('anchor-state');
const anchorSubEl = $('anchor-sub');
const bubbleDot = $('bubble-dot');
const torquePctEl = $('torque-pct');
const torqueFillEl = $('torque-fill');
const torqueValEl = $('torque-value');
const tiltAngleEl = $('tilt-angle');
const keyLegend = $('key-legend');
const pinDiagram = $('pin-diagram');
const pdTitle = $('pd-title');
const pdSurfaceBadge = $('pd-surface-badge');
const pdSceneRot = $('pd-scene-rot');
const pdMuText = $('pd-mu-text');
const pdMassRow = $('pd-mass-row');
const pdForceLabel = $('pd-force-label');
const surfaceChip = $('surface-chip');
const pdPinAssembly = $('pd-pin-assembly');
const pdGrommet = $('pd-grommet');
const pdWallLeft = $('pd-wall-left');
const pdWallRight = $('pd-wall-right');
const pdGripArrows = $('pd-grip-arrows');
const pdPullArrows = $('pd-pull-arrows');
const pdPullLabel = $('pd-pull-label');
const pdForceVal = $('pd-force-val');
const pdBarFill = $('pd-bar-fill');
const pdStatusText = $('pd-status-text');
const pdGripPct = $('pd-grip-pct');

function openPinDiagram(holdSeconds = 4.2) {
  pinDiagramDismissed = false;
  pinDiagramTimer = holdSeconds;
  pinAnimElapsed = 0;
  pinDiagram.classList.remove('hidden', 'pd-warn', 'pd-slip');
  // Force CSS entrance animation replay cleanly every time lock engages
  pinDiagram.style.animation = 'none';
  void pinDiagram.offsetWidth;
  pinDiagram.style.animation = '';
}

function updatePinDiagramVisual(forceVal, maxGrip, loadRatio, dt, time) {
  if (!pinDiagram || pinDiagram.classList.contains('hidden')) return;

  if (anchored && pinAnimElapsed < 1.3) {
    pinAnimElapsed = Math.min(1.3, pinAnimElapsed + dt);
  }

  // Phase 1 (0 -> 0.35s): boot sole + steel pin drops down into the 1" round hole
  // Phase 2 (0.35 -> 0.85s): orange ribbed rubber grommet expands radially against steel walls!
  // Plus live SLIP displacement upward if force exceeds friction grip!
  const dropT = THREE.MathUtils.clamp(pinAnimElapsed / 0.38, 0, 1);
  const dropEase = 1 - Math.pow(1 - dropT, 3);
  const expandT = THREE.MathUtils.clamp((pinAnimElapsed - 0.32) / 0.45, 0, 1);
  const expandEase = 1 - Math.pow(1 - expandT, 3);

  const slipLiftPx = anchored ? frictionSlip * 26 : (1 - anchorProgress) * 36;
  const baseY = -30 * (1 - dropEase) - slipLiftPx;
  const jitterX = anchored && loadRatio > 0.78 ? Math.sin(time * 55) * Math.min(2.2, (loadRatio - 0.75) * 6) : 0;
  pdPinAssembly.setAttribute('transform', `translate(${jitterX.toFixed(2)}, ${baseY.toFixed(2)})`);

  // Exact SVG geometry expansion: relaxed ribs (12px wide, clear gap in 1" hole)
  // swell radially to 23px wide pressing flush against left wall x=96 and right wall x=164!
  const expandAmt = expandEase * (anchored ? 1 : anchorProgress);
  const ribW = 12 + expandAmt * 11;
  const ribH = 9 - expandAmt * 1.1;
  const ribYBase = [75, 86, 97];
  const ribs = pdGrommet.querySelectorAll('.pd-rib');
  ribs.forEach((rib, idx) => {
    const isLeft = idx < 3;
    const row = idx % 3;
    const rx = isLeft ? 119 - ribW : 141;
    const ry = ribYBase[row] + (9 - ribH) * 0.5;
    rib.setAttribute('x', rx.toFixed(2));
    rib.setAttribute('y', ry.toFixed(2));
    rib.setAttribute('width', ribW.toFixed(2));
    rib.setAttribute('height', ribH.toFixed(2));
  });

  const pct = Math.min(140, Math.round(loadRatio * 100));
  const isSlipping = frictionSlip > 0.08 || loadRatio >= 0.94;
  const isWarn = !isSlipping && loadRatio >= 0.65;

  // Inner hole wall glow & radial compression arrows
  const contactColor = isSlipping ? '#ff4c61' : isWarn ? '#ffae34' : '#2ee58d';
  const contactOpacity = expandT * (anchored ? 0.9 : 0.2);
  pdWallLeft.setAttribute('fill', contactColor);
  pdWallRight.setAttribute('fill', contactColor);
  pdWallLeft.setAttribute('opacity', `${contactOpacity.toFixed(2)}`);
  pdWallRight.setAttribute('opacity', `${contactOpacity.toFixed(2)}`);
  pdGripArrows.setAttribute('opacity', `${(expandT * (anchored ? 1 : 0.15)).toFixed(2)}`);
  pdGripArrows.querySelectorAll('path').forEach((p) => p.setAttribute('stroke', contactColor));

  // Upward shear / pull-out arrows scale with real-time applied force!
  const pullOpacity = anchored ? THREE.MathUtils.clamp((loadRatio - 0.18) * 1.4, 0, 1) : 0;
  pdPullArrows.setAttribute('opacity', `${pullOpacity.toFixed(2)}`);
  const pullShift = -Math.sin(time * (6 + loadRatio * 10)) * 2.5 - loadRatio * 4;
  pdPullArrows.setAttribute('transform', `translate(0, ${pullShift.toFixed(2)})`);
  pdPullArrows.querySelectorAll('path').forEach((p) => p.setAttribute('stroke', isSlipping ? '#ff4c61' : '#ffae34'));
  pdPullLabel.setAttribute('fill', isSlipping ? '#ff6b7e' : '#ffae34');
  pdPullLabel.textContent = isSlipping ? 'SLIP!' : `${Math.round(forceVal)} N`;

  // Panel theme & live metrics
  pinDiagram.classList.toggle('pd-warn', isWarn);
  pinDiagram.classList.toggle('pd-slip', isSlipping);

  pdForceVal.textContent = `${Math.round(forceVal)} / ${Math.round(maxGrip)} N`;
  const itemMass = heldBlock ? heldBlock.type.mass : 0;
  const totalMass = ROBOT_MASS_KG + itemMass;
  if (pdMassRow) {
    pdMassRow.innerHTML = `TOTAL MASS: <strong>${totalMass} kg</strong> (Robot ${ROBOT_MASS_KG} + Item ${itemMass})`;
  }
  pdGripPct.textContent = `${pct}%`;
  pdBarFill.style.width = `${Math.min(100, pct)}%`;

  // Rotate the inner mechanical SVG schematic to match Floor (0°), West Wall (-90°), East Wall (90°), or Ceiling (180°)!
  pdSceneRot.setAttribute('transform', `rotate(${getSurfaceDiagramAngle(surface)} 130 78)`);

  if (toppleCause === 'slip' && (state === 'gameover' || state === 'falling')) {
    pdTitle.textContent = 'FRICTION LOST!';
    pdStatusText.textContent = 'Grommet slipped out of hole!';
    pdBarFill.style.background = 'linear-gradient(90deg, #ff5f40, #ff2040)';
  } else if (toppleCause === 'unlock' && (state === 'gameover' || state === 'falling')) {
    pdTitle.textContent = 'PIN RELEASED!';
    pdStatusText.textContent = 'Unlocked in mid-air — falling!';
    pdBarFill.style.background = 'linear-gradient(90deg, #ff5f40, #ff2040)';
  } else if (isSlipping) {
    pdTitle.textContent = 'GROMMET SLIPPING!';
    pdStatusText.textContent = `Slip ${Math.round(frictionSlip * 100)}% — lower/slow!`;
    pdBarFill.style.background = 'linear-gradient(90deg, #ff7a34, #ff2b4a)';
  } else if (pinAnimElapsed < 0.36) {
    pdTitle.textContent = 'ANCHOR ENGAGING';
    pdStatusText.textContent = 'Driving pin into 1" hole…';
    pdBarFill.style.background = 'linear-gradient(90deg, #38e8ff, #2ee58d)';
  } else if (pinAnimElapsed < 0.78) {
    pdTitle.textContent = 'EXPANDING GROMMET';
    pdStatusText.textContent = 'Creating friction fit…';
    pdBarFill.style.background = 'linear-gradient(90deg, #ffae34, #2ee58d)';
  } else if (isWarn) {
    pdTitle.textContent = 'HIGH SHEAR FORCE';
    pdStatusText.textContent = 'Careful — near slip limit';
    pdBarFill.style.background = 'linear-gradient(90deg, #2ee58d, #ffae34)';
  } else {
    pdTitle.textContent = 'FRICTION FIT LOCKED';
    pdStatusText.textContent = 'Grip solid (×5.2 limit)';
    pdBarFill.style.background = 'linear-gradient(90deg, #2ee58d, #38e8ff)';
  }
}

let toastTimer = 0;
function showToast(msg, duration = 2.4) {
  toastBanner.textContent = msg;
  toastBanner.classList.remove('hidden');
  toastTimer = duration;
}

// ---- GRID / BUILD HELPERS ----
function cellKey(x, y, z) {
  return `${x},${y},${z}`;
}

function gridToWorld(gx, gy, gz) {
  return new THREE.Vector3(
    BUILD_PAD_CENTER.x + gx * CELL_SIZE,
    gy * CELL_SIZE,
    BUILD_PAD_CENTER.z + gz * CELL_SIZE
  );
}

function worldToGridXZ(wx, wz) {
  return {
    gx: Math.round((wx - BUILD_PAD_CENTER.x) / CELL_SIZE),
    gz: Math.round((wz - BUILD_PAD_CENTER.z) / CELL_SIZE),
  };
}

function isInsidePad(gx, gz) {
  return Math.abs(gx) <= BUILD_PAD_HALF && Math.abs(gz) <= BUILD_PAD_HALF;
}

function rebuildBlueprintHologram() {
  while (blueprintGroup.children.length > 0) {
    blueprintGroup.remove(blueprintGroup.children[0]);
  }
  if (gameMode !== 'blueprint') return;

  const bp = BLUEPRINTS[blueprintIndex];
  const mat = new THREE.MeshBasicMaterial({
    color: 0x38e8ff,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x56f0ff,
    transparent: true,
    opacity: 0.65,
  });
  const geo = new THREE.BoxGeometry(CELL_SIZE * 0.94, CELL_SIZE * 0.94, CELL_SIZE * 0.94);
  const edgeGeo = new THREE.EdgesGeometry(geo);

  for (const [x, y, z] of bp.cells) {
    if (occupiedCells.has(cellKey(x, y, z))) continue;
    const wp = gridToWorld(x, y, z);
    const box = new THREE.Mesh(geo, mat);
    box.position.set(wp.x, wp.y + CELL_SIZE * 0.5, wp.z);
    blueprintGroup.add(box);
    const wire = new THREE.LineSegments(edgeGeo, wireMat);
    wire.position.copy(box.position);
    blueprintGroup.add(wire);
  }
}

function updateStatsHUD() {
  let totalMass = 0;
  let maxY = 0;
  for (const pb of placedBlocks) {
    totalMass += pb.type.mass;
    for (const [, cy] of pb.worldCells) {
      if (cy + 1 > maxY) maxY = cy + 1;
    }
  }
  $('stat-blocks').textContent = `${placedBlocks.length}`;
  $('stat-mass').textContent = `${totalMass} kg`;
  const toolsEl = $('stat-tools');
  if (toolsEl) toolsEl.textContent = `${collectedTools.size} / 4`;

  if (gameMode === 'blueprint') {
    const bp = BLUEPRINTS[blueprintIndex];
    let filled = 0;
    for (const [x, y, z] of bp.cells) {
      if (occupiedCells.has(cellKey(x, y, z))) filled++;
    }
    const pct = Math.round((filled / bp.cells.length) * 100);
    $('hud-mode-label').textContent = 'BLUEPRINT CHALLENGE';
    $('hud-title').textContent = bp.name;
    $('hud-progress-wrap').classList.remove('hidden');
    $('hud-progress-text').textContent = `${filled} / ${bp.cells.length} target cubes filled`;
    $('hud-progress-pct').textContent = `${pct}%`;
    $('hud-progress-fill').style.width = `${pct}%`;
    $('bp-index-label').textContent = `${blueprintIndex + 1} / ${BLUEPRINTS.length}`;
    $('blueprint-picker').classList.remove('hidden');
    $('mode-btn-label').textContent = 'Free Build';

    if (filled === bp.cells.length && state === 'playing') {
      triggerBlueprintComplete(bp, totalMass);
    }
  } else {
    $('hud-mode-label').textContent = 'FREE BUILD SANDBOX';
    $('hud-title').textContent = 'Custom Assembly';
    $('hud-progress-wrap').classList.add('hidden');
    $('blueprint-picker').classList.add('hidden');
    $('mode-btn-label').textContent = 'Blueprints';
  }
}

function clearBuildPad() {
  for (const pb of placedBlocks) {
    scene.remove(pb.mesh);
  }
  placedBlocks.length = 0;
  occupiedCells.clear();
  rebuildBlueprintHologram();
  updateStatsHUD();
  showToast('Build pad cleared');
}

function rebuildGhost() {
  if (ghostGroup) {
    scene.remove(ghostGroup);
    ghostGroup = null;
  }
  if (!heldBlock) return;
  ghostGroup = buildBlockMesh(heldBlock.type, heldBlock.cells, {
    ghost: true,
    ghostColor: 0x2ee58d,
    opacity: 0.36,
  });
  scene.add(ghostGroup);
}

function setGhostTint(colorHex) {
  if (!ghostGroup) return;
  ghostGroup.traverse((obj) => {
    if (obj.material && obj.material.color) {
      obj.material.color.setHex(colorHex);
      if (obj.material.emissive) obj.material.emissive.setHex(colorHex);
    }
  });
}

/**
 * Evaluates where the held block will snap in front of the robot on the Build Pad.
 */
function updateGhostPlacement() {
  if (!heldBlock || heldBlock.isTool || !ghostGroup || state !== 'playing' || surface !== 'floor') {
    ghostTarget = null;
    if (ghostGroup) ghostGroup.visible = false;
    return;
  }

  // Project forward reach point directly in front of the robot
  const forward = new THREE.Vector3(Math.sin(robotYaw), 0, Math.cos(robotYaw));
  const reachDist = anchored ? 2.35 : 1.75; // Anchored bracing lets you reach cleanly onto the build pad!
  const targetWorld = robotPos.clone().addScaledVector(forward, reachDist);
  const { gx, gz } = worldToGridXZ(targetWorld.x, targetWorld.z);

  // Determine vertical layer: smart-snap onto highest occupied cell under the footprint,
  // plus any manual height offset the player chose with Q / E.
  let autoY = 0;
  for (const [cx, cy, cz] of heldBlock.cells) {
    const wx = gx + cx;
    const wz = gz + cz;
    if (cy === 0) {
      // Find tallest existing cell at (wx, wz)
      for (let ty = 8; ty >= 0; ty--) {
        if (occupiedCells.has(cellKey(wx, ty, wz))) {
          autoY = Math.max(autoY, ty + 1);
          break;
        }
      }
    }
  }
  const gy = Math.max(0, Math.min(8, autoY + heldBlock.heightOffset));

  // Check pad bounds, collisions, and physical support
  let inPad = true;
  let collision = false;
  let supported = false;
  const worldCells = [];

  for (const [cx, cy, cz] of heldBlock.cells) {
    const wx = gx + cx;
    const wy = gy + cy;
    const wz = gz + cz;
    worldCells.push([wx, wy, wz]);

    if (!isInsidePad(wx, wz)) inPad = false;
    if (occupiedCells.has(cellKey(wx, wy, wz))) collision = true;
    if (wy === 0 || occupiedCells.has(cellKey(wx, wy - 1, wz))) supported = true;
  }

  const valid = inPad && !collision && supported;
  const wp = gridToWorld(gx, gy, gz);
  ghostGroup.visible = true;
  ghostGroup.position.set(wp.x, wp.y, wp.z);

  if (valid) {
    setGhostTint(gy >= 2 ? 0xffae34 : 0x2ee58d);
  } else {
    setGhostTint(0xff4c61);
  }

  ghostTarget = { gx, gy, gz, worldPos: wp, worldCells, valid, inPad, collision, supported };
}

// ---- PICKUP / PLACE / ANCHOR / ROTATE ----
function findNearestRackSlot(maxDist = 2.6) {
  let best = null;
  let bestDist = maxDist;
  for (const slot of env.rackSlots) {
    if (!slot.mesh) continue;
    // Match surface so you climb the wall / hang from the ceiling to collect blocks mounted there!
    if (slot.surface !== surface) continue;
    const d1 = robotPos.distanceTo(slot.worldPos);
    const d2 = robotPos.distanceTo(slot.pickupPos);
    const d = Math.min(d1, d2);
    if (d < bestDist) {
      bestDist = d;
      best = slot;
    }
  }
  return best;
}

function findNearestPlacedBlock(maxDist = 2.55) {
  const forward = new THREE.Vector3(Math.sin(robotYaw), 0, Math.cos(robotYaw));
  const probe = robotPos.clone().addScaledVector(forward, 1.55);
  let best = null;
  let bestDist = maxDist;
  for (const pb of placedBlocks) {
    const d = Math.hypot(probe.x - pb.mesh.position.x, probe.z - pb.mesh.position.z);
    if (d < bestDist) {
      bestDist = d;
      best = pb;
    }
  }
  return best;
}

function getSurfaceLabel(surf = surface) {
  if (surf === 'wall-left') return 'WEST WALL';
  if (surf === 'wall-right') return 'EAST WALL';
  if (surf === 'ceiling') return 'CEILING';
  return 'FLOOR';
}

function getSurfaceDiagramAngle(surf = surface) {
  if (surf === 'wall-left') return -90; // Pin points LEFT (-X) into West Wall
  if (surf === 'wall-right') return 90; // Pin points RIGHT (+X) into East Wall
  if (surf === 'ceiling') return 180; // Upside-down hanging from Ceiling (+Y)!
  return 0;
}

function updateSurfaceHUD() {
  const lbl = getSurfaceLabel(surface);
  surfaceChip.textContent = lbl;
  surfaceChip.classList.toggle('wall', surface === 'wall-left' || surface === 'wall-right');
  surfaceChip.classList.toggle('ceiling', surface === 'ceiling');
  pdSurfaceBadge.textContent = lbl;
  pdMuText.textContent = `μ = ${MU_RUBBER_STEEL.toFixed(2)}`;
  pdForceLabel.textContent =
    surface === 'ceiling'
      ? 'AXIAL PULL (μ·N)'
      : surface === 'floor'
        ? 'FRICTION FORCE (μ·N)'
        : 'WALL SHEAR (μ·N)';
}

function orientRobotToSurface() {
  // Rotate robot root so its local +Y points along the surface normal and local +Z points along yaw
  const up = surfaceNormal.clone().normalize();
  const baseForward = new THREE.Vector3();
  if (surface === 'floor') {
    baseForward.set(Math.sin(robotYaw), 0, Math.cos(robotYaw));
  } else if (surface === 'ceiling') {
    // Walking upside-down on ceiling deck!
    baseForward.set(Math.sin(robotYaw), 0, -Math.cos(robotYaw));
  } else if (surface === 'wall-left') {
    // Standing horizontally out from West Wall (local +Y = +X)
    baseForward.set(0, Math.cos(robotYaw), Math.sin(robotYaw));
  } else {
    // Standing horizontally out from East Wall (local +Y = -X)
    baseForward.set(0, Math.cos(robotYaw), -Math.sin(robotYaw));
  }
  const right = new THREE.Vector3().crossVectors(up, baseForward).normalize();
  const fwd = new THREE.Vector3().crossVectors(right, up).normalize();
  const m = new THREE.Matrix4().makeBasis(right, up, fwd);
  robot.root.quaternion.setFromRotationMatrix(m);
}

/**
 * Returns the nearest valid surface transition when the player stands near a seam!
 */
function getAvailableTransition() {
  if (state !== 'playing') return null;
  if (surface === 'floor') {
    if (robotPos.z >= CLIMB_Z_MIN + 0.3 && robotPos.z <= CLIMB_Z_MAX - 0.3) {
      if (robotPos.x <= -WALL_X + 1.45) {
        return { target: 'wall-left', label: 'West Wall' };
      }
      if (robotPos.x >= WALL_X - 1.45) {
        return { target: 'wall-right', label: 'East Wall' };
      }
    }
  } else if (surface === 'wall-left' || surface === 'wall-right') {
    if (robotPos.y <= 1.25) return { target: 'floor', label: 'Floor Deck' };
    if (robotPos.y >= CEILING_Y - 1.25) return { target: 'ceiling', label: 'Perforated Ceiling' };
  } else if (surface === 'ceiling') {
    if (robotPos.x <= -WALL_X + 1.45) return { target: 'wall-left', label: 'West Wall' };
    if (robotPos.x >= WALL_X - 1.45) return { target: 'wall-right', label: 'East Wall' };
  }
  return null;
}

function handleSurfaceTransition() {
  if (state !== 'playing') return;
  const trans = getAvailableTransition();
  if (!trans) {
    sound.playError();
    showToast('Move next to a glowing wall or ceiling seam to climb (F)');
    return;
  }
  const next = trans.target;
  surface = next;
  frictionSlip = 0;

  // Transitioning onto a wall or ceiling ALWAYS locks rubber grommet pins first (alternate-foot transfer!)
  if (next === 'wall-left') {
    surfaceNormal.set(1, 0, 0);
    robotPos.x = -WALL_X + 0.02;
    robotPos.y = Math.max(1.0, Math.min(CEILING_Y - 1.0, robotPos.y === 0 ? 1.15 : CEILING_Y - 1.15));
    robotYaw = 0; // face UP the wall (+Y)
    anchored = true;
    anchorProgress = 0.85;
  } else if (next === 'wall-right') {
    surfaceNormal.set(-1, 0, 0);
    robotPos.x = WALL_X - 0.02;
    robotPos.y = Math.max(1.0, Math.min(CEILING_Y - 1.0, robotPos.y === 0 ? 1.15 : CEILING_Y - 1.15));
    robotYaw = 0;
    anchored = true;
    anchorProgress = 0.85;
  } else if (next === 'ceiling') {
    surfaceNormal.set(0, -1, 0);
    robotPos.x = THREE.MathUtils.clamp(robotPos.x, -WALL_X + 1.1, WALL_X - 1.1);
    robotPos.y = CEILING_Y - 0.02;
    robotYaw = 0;
    anchored = true;
    anchorProgress = 0.9;
  } else {
    // Stepping safely back down onto the perforated steel floor!
    surfaceNormal.set(0, 1, 0);
    robotPos.x = robotPos.x < 0 ? -WALL_X + 1.15 : WALL_X - 1.15;
    robotPos.y = 0;
    robotYaw = Math.PI * 0.5 * (robotPos.x < 0 ? 1 : -1);
    anchored = false;
    anchorProgress = 0;
  }

  sound.playAnchorLock();
  spawnBurst(robotPos.clone(), 16, next === 'ceiling' ? 0xc088ff : 0x2ee58d, 1.8, 0.9, 0.55);
  shakeAmount = Math.max(shakeAmount, 0.1);
  updateSurfaceHUD();
  updateAnchorHUD();
  if (next !== 'floor') {
    openPinDiagram(99); // Keep visible while climbing/hanging so player monitors μ friction live!
    showToast(`Anchored onto ${trans.label} — μ=${MU_RUBBER_STEEL.toFixed(2)} friction fit active!`);
  } else {
    pinDiagram.classList.add('hidden');
    showToast('Returned to the Floor Deck');
  }
}

function triggerFallFromSurface(cause = 'slip') {
  if (state !== 'playing') return;
  fallOriginSurface = surface;
  toppleCause = cause;
  anchored = false;
  updateAnchorHUD();
  sound.playPinPopOut();
  spawnBurst(robotPos.clone(), 24, cause === 'slip' ? 0xff7a1a : 0xff4c61, 3.2, 1.4, 0.75);
  updatePinDiagramVisual(currentTorque, MAX_GROMMET_GRIP, Math.max(1.05, currentTorque / MAX_GROMMET_GRIP), 0.016, performance.now() * 0.001);

  if (heldBlock) {
    const wp = new THREE.Vector3();
    heldBlock.mesh.getWorldPosition(wp);
    robot.holdAnchor.remove(heldBlock.mesh);
    heldBlock.mesh.position.copy(wp);
    scene.add(heldBlock.mesh);
    droppedBlock = {
      mesh: heldBlock.mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 2.0, -0.5, (Math.random() - 0.5) * 2.0),
      rotVel: new THREE.Vector3(3.1, 1.8, -2.6),
    };
    heldBlock = null;
    updateHeldCard();
  }
  if (ghostGroup) {
    scene.remove(ghostGroup);
    ghostGroup = null;
  }

  // Push robot slightly away from the wall/ceiling as it drops!
  robotPos.x += surfaceNormal.x * 0.45;
  surface = 'floor';
  surfaceNormal.set(0, 1, 0);
  fallVelY = -1.2;
  fallRotSpeed = 4.2 * (Math.random() > 0.5 ? 1 : -1);
  state = 'falling';
  showToast(cause === 'slip' ? '⚠ FRICTION FIT SLIPPED — FALLING!' : '⚠ UNLOCKED IN MID-AIR — FALLING!');
}

function handleToggleAnchor() {
  if (state !== 'playing') return;
  // If unlocking while hanging from the ceiling or high on a wall -> gravity drops you!
  if (anchored && (surface === 'ceiling' || ((surface === 'wall-left' || surface === 'wall-right') && robotPos.y >= 2.2))) {
    triggerFallFromSurface('unlock');
    return;
  }
  if (anchored && (surface === 'wall-left' || surface === 'wall-right') && robotPos.y < 2.2) {
    // Low on wall: safe hop down onto the perforated steel floor!
    surface = 'floor';
    surfaceNormal.set(0, 1, 0);
    robotPos.x = robotPos.x < 0 ? -WALL_X + 1.1 : WALL_X - 1.1;
    robotPos.y = 0;
    anchored = false;
    anchorProgress = 0;
    sound.playAnchorUnlock();
    updateSurfaceHUD();
    updateAnchorHUD();
    pinDiagram.classList.add('hidden');
    showToast('Dropped safely from low wall to floor deck');
    return;
  }
  if (state !== 'playing') return;
  anchored = !anchored;
  if (anchored) {
    frictionSlip = 0;
    sound.playAnchorLock();
    // Pneumatic air burst around both boot holes!
    const leftPos = robotPos.clone().add(new THREE.Vector3(-0.15, 0.08, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), robotYaw));
    const rightPos = robotPos.clone().add(new THREE.Vector3(0.15, 0.08, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), robotYaw));
    spawnBurst(leftPos, 10, 0xbfefff, 1.3, 0.45, 0.42);
    spawnBurst(rightPos, 10, 0xbfefff, 1.3, 0.45, 0.42);
    spawnBurst(leftPos, 5, 0x2ee58d, 0.9, 0.25, 0.35);
    spawnBurst(rightPos, 5, 0x2ee58d, 0.9, 0.25, 0.35);
    shakeAmount = Math.max(shakeAmount, 0.08);
    openPinDiagram(4.5);
    showToast('Floor pins LOCKED — rubber grommet expanded (×5.2 friction fit)');
  } else {
    frictionSlip = 0;
    pinDiagram.classList.add('hidden');
    sound.playAnchorUnlock();
    showToast('Floor pins unlocked — free to move');
  }
  updateAnchorHUD();
}

function handlePickupOrPlace() {
  if (state !== 'playing') return;

  if (!heldBlock) {
    // 1. Try nearest metal rack slot or wall/ceiling mounted block/tool
    const slot = findNearestRackSlot(2.6);
    if (slot) {
      const cells = slot.type.cubes.map(([x, y, z]) => [x, y, z]);
      const mesh = slot.isTool ? buildToolMesh(slot.type) : buildBlockMesh(slot.type, cells);
      mesh.scale.setScalar(slot.isTool ? 0.92 : 0.92);
      robot.holdAnchor.add(mesh);

      heldBlock = {
        type: slot.type,
        isTool: Boolean(slot.isTool),
        cells,
        mesh,
        heightOffset: 0,
        pickedAt: performance.now(),
      };

      // Remove from rack/mount & trigger restock shortly
      slot.rackGroup.remove(slot.mesh);
      slot.mesh = null;
      slot.restockTimer = slot.restockDuration || 1.8;

      sound.playPickup();
      if (!slot.isTool) rebuildGhost();

      // Immediate warning kick if unanchored & heavy!
      if (slot.isTool) {
        showToast(`Tool grabbed! ${slot.type.name} (${slot.type.mass} kg) — bring to floor & press P to secure!`, 3.4);
      } else if (slot.surface === 'ceiling') {
        showToast(`Overhead collect! ${slot.type.name} (${slot.type.mass} kg) — move slowly!`, 3.2);
      } else if (slot.surface !== 'floor') {
        showToast(`Wall collect! ${slot.type.name} (${slot.type.mass} kg) — watch wall shear!`, 3.2);
      } else if (!anchored && slot.type.mass >= 350) {
        showToast(`⚠ ${slot.type.mass} kg is VERY heavy — press L to anchor NOW!`, 3.0);
        tiltVelX += 0.85;
      } else {
        showToast(`Picked up ${slot.type.name} (${slot.type.mass} kg)`);
      }
      updateHeldCard();
      return;
    }

    // 2. Otherwise allow re-picking a placed block from the Build Pad!
    const pb = findNearestPlacedBlock(2.4);
    if (pb) {
      for (const [cx, cy, cz] of pb.worldCells) {
        occupiedCells.delete(cellKey(cx, cy, cz));
      }
      const idx = placedBlocks.indexOf(pb);
      if (idx !== -1) placedBlocks.splice(idx, 1);
      scene.remove(pb.mesh);

      const mesh = buildBlockMesh(pb.type, pb.cells);
      mesh.scale.setScalar(0.92);
      robot.holdAnchor.add(mesh);
      heldBlock = {
        type: pb.type,
        cells: pb.cells,
        mesh,
        heightOffset: 0,
        pickedAt: performance.now(),
      };
      sound.playPickup();
      rebuildGhost();
      rebuildBlueprintHologram();
      updateStatsHUD();
      updateHeldCard();
      showToast(`Retrieved ${pb.type.name} from build`);
      return;
    }

    sound.playError();
    showToast('Move closer to a rack block to pick it up');
  } else if (heldBlock.isTool) {
    // Banking a wall/ceiling tool back down on the Floor Deck!
    if (surface === 'floor') {
      const isNew = !collectedTools.has(heldBlock.type.id);
      collectedTools.add(heldBlock.type.id);
      robot.holdAnchor.remove(heldBlock.mesh);
      spawnBurst(robotPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 18, 0x2ee58d, 2.4, 1.8, 0.65);
      sound.playVictory();
      showToast(
        isNew
          ? `Tool secured! ${heldBlock.type.name} (${collectedTools.size} / 4)`
          : `Returned ${heldBlock.type.name} to deck bay`,
        3.0
      );
      heldBlock = null;
      updateStatsHUD();
      updateHeldCard();
    } else {
      sound.playError();
      showToast(`Bring ${heldBlock.type.name} down to the FLOOR deck to secure it!`);
    }
  } else {
    // Trying to place the held block onto the Build Pad!
    updateGhostPlacement();
    if (ghostTarget && ghostTarget.valid) {
      robot.holdAnchor.remove(heldBlock.mesh);
      const placedMesh = buildBlockMesh(heldBlock.type, heldBlock.cells);
      placedMesh.position.copy(ghostTarget.worldPos);
      scene.add(placedMesh);

      const entry = {
        type: heldBlock.type,
        cells: heldBlock.cells,
        worldCells: ghostTarget.worldCells,
        mesh: placedMesh,
      };
      placedBlocks.push(entry);
      for (const [cx, cy, cz] of ghostTarget.worldCells) {
        occupiedCells.set(cellKey(cx, cy, cz), entry);
      }

      spawnBurst(
        ghostTarget.worldPos.clone().add(new THREE.Vector3(0, 0.25, 0)),
        12,
        0xffd27a,
        2.2,
        1.1,
        0.48
      );
      shakeAmount = Math.max(shakeAmount, 0.14);
      sound.playPlace(heldBlock.type.mass);

      // Clean up held block
      heldBlock = null;
      if (ghostGroup) {
        scene.remove(ghostGroup);
        ghostGroup = null;
      }
      ghostTarget = null;

      rebuildBlueprintHologram();
      updateStatsHUD();
      updateHeldCard();
      showToast(`Placed ${entry.type.name} (${entry.type.mass} kg)`);
    } else if (ghostTarget && !ghostTarget.inPad) {
      // Allow emergency drop onto the floor safely (prevents getting stuck while tipping!)
      robot.holdAnchor.remove(heldBlock.mesh);
      const dropPos = robotPos
        .clone()
        .addScaledVector(new THREE.Vector3(Math.sin(robotYaw), 0, Math.cos(robotYaw)), 1.5);
      spawnBurst(dropPos.clone().add(new THREE.Vector3(0, 0.2, 0)), 10, 0x8cc4ff, 1.8, 0.8, 0.45);
      sound.playPlace(heldBlock.type.mass * 0.6);
      showToast(`Dropped ${heldBlock.type.name} safely to recover balance`);
      heldBlock = null;
      if (ghostGroup) {
        scene.remove(ghostGroup);
        ghostGroup = null;
      }
      ghostTarget = null;
      updateHeldCard();
    } else {
      sound.playError();
      if (ghostTarget && ghostTarget.collision) showToast('Cannot place — space is already occupied');
      else if (ghostTarget && !ghostTarget.supported) showToast('Needs support beneath — lower with Q');
      else showToast('Move closer to the glowing build pad');
    }
  }
}

function handleRotate(axis) {
  if (!heldBlock || heldBlock.isTool || state !== 'playing') return;
  heldBlock.cells = axis === 'y' ? rotateCellsY(heldBlock.cells) : rotateCellsX(heldBlock.cells);
  robot.holdAnchor.remove(heldBlock.mesh);
  heldBlock.mesh = buildBlockMesh(heldBlock.type, heldBlock.cells);
  heldBlock.mesh.scale.setScalar(0.92);
  robot.holdAnchor.add(heldBlock.mesh);
  rebuildGhost();
  sound.playRotate();
}

function handleHeight(delta) {
  if (!heldBlock || state !== 'playing') return;
  heldBlock.heightOffset = Math.max(-1, Math.min(4, heldBlock.heightOffset + delta));
  sound.playRotate();
  updateHeldCard();
}

function cycleCamera() {
  camModeIndex = (camModeIndex + 1) % CAM_MODES.length;
  $('cam-label').textContent = CAM_MODES[camModeIndex];
  camOrbitYaw = 0;
  camOrbitPitch = 0;
  camZoom = 1.0;
  showToast(`Camera: ${CAM_MODES[camModeIndex]}`);
}

function updateHeldCard() {
  const subRow = document.querySelector('.touch-sub-row');
  const pickBtn = $('tc-pick');
  const pickTxt = $('tc-pick-txt');
  if (!heldBlock) {
    heldCard.classList.add('hidden');
    if (subRow) subRow.classList.add('dimmed');
    if (pickBtn) pickBtn.classList.remove('ready-place');
    if (pickTxt) pickTxt.textContent = 'PICK';
    return;
  }
  heldCard.classList.remove('hidden');
  if (subRow) subRow.classList.remove('dimmed');
  if (pickTxt) pickTxt.textContent = 'PLACE';
  heldSwatch.style.background = heldBlock.type.color;
  heldName.textContent = heldBlock.type.name;
  if (heldBlock.isTool) {
    heldMeta.textContent = `TOOL • ${heldBlock.type.mass} kg • Total ${ROBOT_MASS_KG + heldBlock.type.mass} kg • Return to Floor`;
  } else {
    const n = heldBlock.type.cubes.length;
    heldMeta.textContent = `${n} ${n === 1 ? 'cube' : 'cubes'} • ${heldBlock.type.mass} kg • Total ${ROBOT_MASS_KG + heldBlock.type.mass} kg`;
  }
}

function updateAnchorHUD() {
  if (anchored) {
    anchorStatus.classList.add('anchored');
    anchorStateEl.textContent = 'LOCKED & ANCHORED';
    anchorSubEl.textContent = `${getSurfaceLabel(surface)} • μ=${MU_RUBBER_STEEL.toFixed(2)} • Slow walk OK`;
    $('tc-anchor').classList.add('active');
    $('tc-anchor-txt').textContent = 'LOCKED';
  } else {
    anchorStatus.classList.remove('anchored');
    anchorStateEl.textContent = 'UNANCHORED';
    anchorSubEl.textContent = `Press L to lock pins • ${getSurfaceLabel(surface)} (μ=${MU_RUBBER_STEEL.toFixed(2)})`;
    $('tc-anchor').classList.remove('active');
    $('tc-anchor-txt').textContent = 'ANCHOR';
  }
}

// ---- TOPPLE / WIN / RESET ----
function triggerTopple() {
  if (state !== 'playing') return;
  state = 'gameover';
  topplePhase = 0;
  toppleDirX = Math.abs(tiltX) > 0.05 ? Math.sign(tiltX) : 1;
  toppleDirZ = Math.abs(tiltZ) > 0.05 ? Math.sign(tiltZ) : 0;
  shakeAmount = 0.45;
  sound.playTopple();

  // Detach & tumble held block away dynamically!
  if (heldBlock) {
    const wp = new THREE.Vector3();
    heldBlock.mesh.getWorldPosition(wp);
    robot.holdAnchor.remove(heldBlock.mesh);
    heldBlock.mesh.position.copy(wp);
    scene.add(heldBlock.mesh);
    droppedBlock = {
      mesh: heldBlock.mesh,
      vel: new THREE.Vector3(Math.sin(robotYaw) * 1.4, 2.2, Math.cos(robotYaw) * 1.4),
      rotVel: new THREE.Vector3(2.8, 1.5, -2.1),
    };
    heldBlock = null;
  }
  if (ghostGroup) {
    scene.remove(ghostGroup);
    ghostGroup = null;
  }

  spawnBurst(robotPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 24, 0xff9b42, 3.6, 2.2, 0.8);
  warningBanner.classList.add('hidden');
  updateHeldCard();

  let totalMass = 0;
  for (const pb of placedBlocks) totalMass += pb.type.mass;
  $('go-blocks').textContent = `${placedBlocks.length}`;
  $('go-mass').textContent = `${totalMass} kg`;
  $('go-peak').textContent = `${Math.round(peakLoadPct)}%`;
  $('gameover-reason').textContent =
    toppleCause === 'unlock'
      ? `You unlocked the rubber grommet while on the ${getSurfaceLabel(fallOriginSurface)} — gravity dropped you onto the deck!`
      : toppleCause === 'slip'
        ? fallOriginSurface === 'floor'
          ? 'Friction fit FAILED! Heavy load + fast movement caused the rubber grommet to slip out of the floor hole — you fell!'
          : `Friction fit FAILED on the ${getSurfaceLabel(fallOriginSurface)} (μ=${MU_RUBBER_STEEL.toFixed(2)})! Load + speed exceeded static grip — you fell!`
        : anchored
          ? 'Even with floor pins locked, extreme cantilevered load exceeded maximum rubber grommet grip!'
          : 'Excessive torque pulled the center of mass outside the unanchored boot footprint. Lock your pins with L first!';

  setTimeout(() => {
    if (state === 'gameover') gameoverOverlay.classList.remove('hidden');
  }, 850);
}

function triggerBlueprintComplete(bp, totalMass) {
  state = 'win';
  sound.playVictory();
  spawnBurst(BUILD_PAD_CENTER.clone().add(new THREE.Vector3(0, 1.8, 0)), 36, 0x2ee58d, 4.2, 3.0, 1.15);
  spawnBurst(BUILD_PAD_CENTER.clone().add(new THREE.Vector3(0, 2.0, 0)), 22, 0x38e8ff, 3.8, 3.4, 1.1);
  $('win-subtitle').textContent = `Completed "${bp.name}"! Great anchor control and reverse-Tetris stacking.`;
  $('win-blocks').textContent = `${placedBlocks.length}`;
  $('win-mass').textContent = `${totalMass} kg`;
  $('win-peak').textContent = `${Math.round(peakLoadPct)}%`;
  setTimeout(() => {
    if (state === 'win') winOverlay.classList.remove('hidden');
  }, 600);
}

function resetRobot(keepBuild = false) {
  if (droppedBlock) {
    scene.remove(droppedBlock.mesh);
    droppedBlock = null;
  }
  if (heldBlock) {
    robot.holdAnchor.remove(heldBlock.mesh);
    heldBlock = null;
  }
  if (ghostGroup) {
    scene.remove(ghostGroup);
    ghostGroup = null;
  }
  if (!keepBuild) {
    for (const pb of placedBlocks) scene.remove(pb.mesh);
    placedBlocks.length = 0;
    occupiedCells.clear();
  }

  robotPos.set(0, 0, 2.2);
  robotYaw = Math.PI;
  prevRobotYaw = Math.PI;
  surface = 'floor';
  surfaceNormal.set(0, 1, 0);
  fallVelY = 0;
  fallRotSpeed = 0;
  fallOriginSurface = 'floor';
  robot.root.quaternion.identity();
  prevVel.set(0, 0, 0);
  curVel.set(0, 0, 0);
  anchored = false;
  anchorProgress = 0;
  frictionSlip = 0;
  toppleCause = 'torque';
  pinDiagram.classList.add('hidden');
  updateSurfaceHUD();
  tiltX = 0;
  tiltZ = 0;
  tiltVelX = 0;
  tiltVelZ = 0;
  peakLoadPct = 0;
  currentTorque = 0;
  walkPhase = 0;
  resetJoystick();

  gameoverOverlay.classList.add('hidden');
  winOverlay.classList.add('hidden');
  warningBanner.classList.add('hidden');
  updateAnchorHUD();
  updateHeldCard();
  rebuildBlueprintHologram();
  updateStatsHUD();
  state = 'playing';
}

// ---- INPUT EVENTS ----
window.addEventListener('keydown', (e) => {
  sound.unlock();
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
    e.preventDefault();
  }

  if (e.repeat) return;
  keys.add(code);

  if (state === 'playing') {
    if (code === 'KeyL') handleToggleAnchor();
    else if (code === 'KeyP') handlePickupOrPlace();
    else if (code === 'KeyF') handleSurfaceTransition();
    else if (code === 'KeyR') handleRotate('y');
    else if (code === 'KeyT') handleRotate('x');
    else if (code === 'KeyQ') handleHeight(-1);
    else if (code === 'KeyE') handleHeight(1);
    else if (code === 'KeyC') cycleCamera();
    else if (code === 'KeyH') keyLegend.classList.toggle('hidden');
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

// Pointer-based camera orbit (mouse + 1-finger touch) & 2-finger pinch zoom
const activeCanvasPointers = new Map();
let lastPinchDist = null;

function pointerDist(p1, p2) {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  canvas.setPointerCapture?.(e.pointerId);
  activeCanvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activeCanvasPointers.size === 1) {
    isDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    lastPinchDist = null;
  } else if (activeCanvasPointers.size === 2) {
    const pts = [...activeCanvasPointers.values()];
    lastPinchDist = pointerDist(pts[0], pts[1]);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!activeCanvasPointers.has(e.pointerId)) return;
  activeCanvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activeCanvasPointers.size === 2) {
    const pts = [...activeCanvasPointers.values()];
    const d = pointerDist(pts[0], pts[1]);
    if (lastPinchDist !== null) {
      const delta = (lastPinchDist - d) * 0.0045;
      camZoom = THREE.MathUtils.clamp(camZoom + delta, 0.48, 2.0);
    }
    lastPinchDist = d;
    return;
  }

  if (activeCanvasPointers.size === 1 && isDragging) {
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    camOrbitYaw -= dx * 0.0065;
    camOrbitPitch = THREE.MathUtils.clamp(camOrbitPitch + dy * 0.005, -0.55, 0.72);
  }
});

function releaseCanvasPointer(e) {
  activeCanvasPointers.delete(e.pointerId);
  if (activeCanvasPointers.size < 2) lastPinchDist = null;
  if (activeCanvasPointers.size === 0) isDragging = false;
  else if (activeCanvasPointers.size === 1) {
    const [remaining] = activeCanvasPointers.values();
    lastMouseX = remaining.x;
    lastMouseY = remaining.y;
  }
}
canvas.addEventListener('pointerup', releaseCanvasPointer);
canvas.addEventListener('pointercancel', releaseCanvasPointer);
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camZoom = THREE.MathUtils.clamp(camZoom + e.deltaY * 0.0008, 0.48, 2.0);
  },
  { passive: false }
);

// Virtual Joystick (smooth multi-touch analog movement!)
const joyZone = $('joy-zone');
const joyKnob = $('joy-knob');
const JOY_MAX = 36;

function updateJoystickFromPoint(clientX, clientY) {
  let dx = clientX - joyCenter.x;
  let dy = clientY - joyCenter.y;
  const dist = Math.hypot(dx, dy);
  if (dist > JOY_MAX) {
    dx = (dx / dist) * JOY_MAX;
    dy = (dy / dist) * JOY_MAX;
  }
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  const dead = 5;
  joyX = Math.abs(dx) < dead ? 0 : dx / JOY_MAX;
  joyZ = Math.abs(dy) < dead ? 0 : dy / JOY_MAX;
}

function resetJoystick() {
  joyPointerId = null;
  joyX = 0;
  joyZ = 0;
  joyKnob.style.transform = 'translate(0px, 0px)';
}

joyZone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  sound.unlock();
  joyZone.setPointerCapture?.(e.pointerId);
  joyPointerId = e.pointerId;
  const rect = joyZone.getBoundingClientRect();
  joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  updateJoystickFromPoint(e.clientX, e.clientY);
});
joyZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId) return;
  e.preventDefault();
  updateJoystickFromPoint(e.clientX, e.clientY);
});
joyZone.addEventListener('pointerup', (e) => {
  if (e.pointerId === joyPointerId) resetJoystick();
});
joyZone.addEventListener('pointercancel', (e) => {
  if (e.pointerId === joyPointerId) resetJoystick();
});

// Wire touch action buttons with crisp immediate pointerdown response
function bindTouchBtn(id, handler) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sound.unlock();
    handler();
  });
}
bindTouchBtn('tc-anchor', handleToggleAnchor);
bindTouchBtn('tc-pick', handlePickupOrPlace);
bindTouchBtn('tc-rot', () => handleRotate('y'));
bindTouchBtn('tc-flip', () => handleRotate('x'));
bindTouchBtn('tc-down', () => handleHeight(-1));
bindTouchBtn('tc-up', () => handleHeight(1));
bindTouchBtn('tc-climb', handleSurfaceTransition);

// Optional toggle button to preview/hide touch controls on any device
$('btn-touch-toggle').addEventListener('click', () => {
  if (document.body.classList.contains('is-touch')) {
    document.body.classList.remove('is-touch');
    document.body.classList.remove('force-touch');
  } else {
    document.body.classList.toggle('force-touch');
  }
});

// UI buttons
$('select-blueprint').addEventListener('click', () => {
  gameMode = 'blueprint';
  $('select-blueprint').classList.add('active');
  $('select-free').classList.remove('active');
  rebuildBlueprintHologram();
});
$('select-free').addEventListener('click', () => {
  gameMode = 'free';
  $('select-free').classList.add('active');
  $('select-blueprint').classList.remove('active');
  rebuildBlueprintHologram();
});
$('btn-deploy').addEventListener('click', () => {
  sound.unlock();
  startOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  resetRobot(false);
  showToast(
    isTouchDevice
      ? 'Use the left joystick to walk • tap ANCHOR to lock pins!'
      : 'Walk to a rack with WASD / Arrows • Press L to anchor!'
  );
});
$('btn-retry').addEventListener('click', () => resetRobot(false));
$('btn-retry-keep').addEventListener('click', () => resetRobot(true));
$('btn-next-level').addEventListener('click', () => {
  blueprintIndex = (blueprintIndex + 1) % BLUEPRINTS.length;
  resetRobot(false);
});
$('btn-continue-free').addEventListener('click', () => {
  gameMode = 'free';
  winOverlay.classList.add('hidden');
  state = 'playing';
  rebuildBlueprintHologram();
  updateStatsHUD();
});
$('btn-prev-bp').addEventListener('click', () => {
  blueprintIndex = (blueprintIndex - 1 + BLUEPRINTS.length) % BLUEPRINTS.length;
  clearBuildPad();
});
$('btn-next-bp').addEventListener('click', () => {
  blueprintIndex = (blueprintIndex + 1) % BLUEPRINTS.length;
  clearBuildPad();
});
$('btn-clear-pad').addEventListener('click', clearBuildPad);
$('btn-cam').addEventListener('click', cycleCamera);
$('btn-mode-toggle').addEventListener('click', () => {
  gameMode = gameMode === 'blueprint' ? 'free' : 'blueprint';
  rebuildBlueprintHologram();
  updateStatsHUD();
});
$('btn-help').addEventListener('click', () => keyLegend.classList.toggle('hidden'));
$('btn-mute').addEventListener('click', () => {
  const m = sound.toggleMute();
  $('btn-mute').textContent = m ? '🔇' : '🔊';
});
$('pd-close').addEventListener('click', (e) => {
  e.stopPropagation();
  pinDiagramDismissed = true;
  pinDiagram.classList.add('hidden');
});
pinDiagram.addEventListener('click', () => {
  pinDiagramDismissed = true;
  pinDiagram.classList.add('hidden');
});

$('btn-restart-hud').addEventListener('click', () => resetRobot(true));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- MAIN SIMULATION LOOP ----
let lastTime = performance.now();
rebuildBlueprintHologram();
updateStatsHUD();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now * 0.001;

  env.updateEnvironment(time, dt);

  // Toast fade timer
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastBanner.classList.add('hidden');
  }

  // Update particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.userData.life -= dt;
    if (p.userData.life <= 0) {
      scene.remove(p);
      p.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.position.addScaledVector(p.userData.vel, dt);
    p.userData.vel.y -= 2.4 * dt;
    const t = p.userData.life / p.userData.maxLife;
    p.material.opacity = t * 0.85;
    p.scale.setScalar(p.userData.scale * (1.2 - t * 0.5));
  }

  // Update dropped tumbling block on topple
  if (droppedBlock) {
    droppedBlock.vel.y -= 9.8 * dt;
    droppedBlock.mesh.position.addScaledVector(droppedBlock.vel, dt);
    droppedBlock.mesh.rotation.x += droppedBlock.rotVel.x * dt;
    droppedBlock.mesh.rotation.y += droppedBlock.rotVel.y * dt;
    droppedBlock.mesh.rotation.z += droppedBlock.rotVel.z * dt;
    if (droppedBlock.mesh.position.y < 0.35) {
      droppedBlock.mesh.position.y = 0.35;
      droppedBlock.vel.y *= -0.32;
      droppedBlock.vel.x *= 0.72;
      droppedBlock.vel.z *= 0.72;
      droppedBlock.rotVel.multiplyScalar(0.75);
    }
  }

  // Animate anchor pin deployment / retraction smoothly
  const targetAnchor = anchored ? 1 : 0;
  anchorProgress += (targetAnchor - anchorProgress) * Math.min(1, dt * 8.5);

  if (state === 'playing') {
    // ---- 1. LOCOMOTION (keyboard + analog virtual joystick; blocked while anchored!) ----
    let inputX = joyX;
    let inputZ = joyZ;
    if (keys.has('KeyW') || keys.has('ArrowUp')) inputZ -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) inputZ += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;

    const inputLen = Math.hypot(inputX, inputZ);
    const inputMag = Math.min(1, inputLen);
    const isClimbing = surface !== 'floor';
    // Moving while LOCKED (L) is now allowed on ALL surfaces — you MUST move slowly to avoid slipping!
    const moveSpeedMax = (
      isClimbing
        ? (heldBlock ? 1.35 : 1.95)
        : anchored
          ? (heldBlock ? 1.05 : 1.35)
          : (heldBlock ? 2.65 : 3.7)
    ) * inputMag;
    let desiredVx = 0;
    let desiredVz = 0;
    let desiredVy = 0;

    if (inputLen > 0.04) {
      inputX /= inputLen;
      inputZ /= inputLen;

      if (surface === 'floor') {
        desiredVx = inputX * moveSpeedMax;
        desiredVz = inputZ * moveSpeedMax;
        const targetYaw = Math.atan2(inputX, inputZ);
        let diff = targetYaw - robotYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        robotYaw += diff * Math.min(1, dt * (anchored ? 5.2 : 9.5));
      } else if (surface === 'wall-left' || surface === 'wall-right') {
        // Crawling vertically on the perforated wall (W = climb UP, S = climb DOWN, A/D = sidestep Z)
        desiredVy = -inputZ * moveSpeedMax;
        desiredVz = inputX * moveSpeedMax * (surface === 'wall-left' ? -1 : 1);
        const targetYaw = Math.atan2(desiredVz * (surface === 'wall-left' ? 1 : -1), desiredVy);
        let diff = targetYaw - robotYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        robotYaw += diff * Math.min(1, dt * 7.5);
      } else if (surface === 'ceiling') {
        // Crawling upside-down on the perforated overhead ceiling deck!
        desiredVx = inputX * moveSpeedMax;
        desiredVz = inputZ * moveSpeedMax;
        const targetYaw = Math.atan2(inputX, -inputZ);
        let diff = targetYaw - robotYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        robotYaw += diff * Math.min(1, dt * 7.5);
      }
    }

    prevVel.copy(curVel);
    const accelRate = anchored && surface === 'floor' ? 14 : 8.5;
    curVel.x += (desiredVx - curVel.x) * Math.min(1, dt * accelRate);
    curVel.y += (desiredVy - curVel.y) * Math.min(1, dt * accelRate);
    curVel.z += (desiredVz - curVel.z) * Math.min(1, dt * accelRate);

    if (surface === 'floor') {
      const nextX = THREE.MathUtils.clamp(robotPos.x + curVel.x * dt, -WALL_X + 0.55, WALL_X - 0.55);
      const nextZ = THREE.MathUtils.clamp(robotPos.z + curVel.z * dt, CLIMB_Z_MIN + 0.4, CLIMB_Z_MAX - 0.4);

      // Clean AABB check around the left & right metal racks so you can walk past them onto the walls!
      const hitsRack = (px, pz) => pz > -7.35 && pz < 3.45 && Math.abs(px) > 3.12 && Math.abs(px) < 5.35;
      if (!hitsRack(nextX, robotPos.z)) robotPos.x = nextX;
      if (!hitsRack(robotPos.x, nextZ)) robotPos.z = nextZ;

      const speed = Math.hypot(curVel.x, curVel.z);
      if (speed > 0.2) {
        walkPhase += dt * (4.0 + speed * 1.45);
        if (Math.abs(Math.sin(walkPhase)) > 0.96) {
          sound.playStep(Boolean(heldBlock) || anchored);
        }
      }
    } else if (surface === 'wall-left' || surface === 'wall-right') {
      robotPos.y = THREE.MathUtils.clamp(robotPos.y + curVel.y * dt, 0.55, CEILING_Y - 0.55);
      robotPos.z = THREE.MathUtils.clamp(robotPos.z + curVel.z * dt, CLIMB_Z_MIN + 0.7, CLIMB_Z_MAX - 0.7);
      const cSpeed = Math.hypot(curVel.y, curVel.z);
      if (cSpeed > 0.18) {
        walkPhase += dt * (3.8 + cSpeed * 1.6);
        if (Math.abs(Math.sin(walkPhase)) > 0.96) sound.playStep(true);
      }
    } else if (surface === 'ceiling') {
      const nextX = THREE.MathUtils.clamp(robotPos.x + curVel.x * dt, -WALL_X + 0.85, WALL_X - 0.85);
      const nextZ = THREE.MathUtils.clamp(robotPos.z + curVel.z * dt, CLIMB_Z_MIN + 0.85, CLIMB_Z_MAX - 0.85);
      // Stay on the solid perforated ceiling panels (left/right runways OR central bridge!)
      const onCeilingDeck = (px, pz) => Math.abs(px) >= WALL_X - 5.4 || Math.abs(pz) <= 2.45;
      if (onCeilingDeck(nextX, robotPos.z)) robotPos.x = nextX;
      if (onCeilingDeck(robotPos.x, nextZ)) robotPos.z = nextZ;
      const cSpeed = Math.hypot(curVel.x, curVel.z);
      if (cSpeed > 0.18) {
        walkPhase += dt * (3.8 + cSpeed * 1.6);
        if (Math.abs(Math.sin(walkPhase)) > 0.96) sound.playStep(true);
      }
    }

    // ---- 2. BALANCE, TORQUE & FRICTION-FIT SLIP PHYSICS ----
    const accX = (curVel.x - prevVel.x) / Math.max(0.016, dt);
    const accZ = (curVel.z - prevVel.z) / Math.max(0.016, dt);

    // Track angular swing speed (fast turning/whipping a heavy load adds huge shear force on the floor grommet!)
    let dYaw = robotYaw - prevRobotYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const yawSpeed = Math.abs(dYaw) / Math.max(0.016, dt);
    prevRobotYaw = robotYaw;

    currentLimit = UNANCHORED_LIMIT * (1 + anchorProgress * (ANCHOR_MULTIPLIER - 1));

    let staticTorqueLocalX = 0; // Forward lean from holding heavy load out in front
    let staticTorqueLocalZ = 0; // Side lean from asymmetric polyomino shape (like L-step!)
    let blockMass = 0;

    if (heldBlock) {
      blockMass = heldBlock.type.mass;
      const com = computeCellsCOM(heldBlock.cells);
      const reachLever = (anchored ? 0.8 : 0.72) + Math.max(-0.25, heldBlock.heightOffset) * 0.14;
      const heightFactor = 1.0 + Math.max(-0.18, heldBlock.heightOffset) * 0.22;
      // Torque = weight × effective lever arm
      staticTorqueLocalX = blockMass * reachLever * heightFactor * 0.78;
      staticTorqueLocalZ = blockMass * com.x * 1.15;
    }

    // Add inertial sloshing torque from accelerating/stopping/turning while carrying
    const inertiaFactor = heldBlock ? 0.12 * (blockMass / 120) : 0.04;
    const localAccForward = accX * Math.sin(robotYaw) + accZ * Math.cos(robotYaw);
    const localAccSide = accX * Math.cos(robotYaw) - accZ * Math.sin(robotYaw);
    const dynTorqueX = -localAccForward * inertiaFactor * 28;
    const dynTorqueZ = localAccSide * inertiaFactor * 28;

    // Total system weight = Robot body mass (75 kg) + carried item/tool mass!
    const totalMassKg = ROBOT_MASS_KG + blockMass;
    const moveSpeed = curVel.length();

    // Dynamic inertia & swing shear force when moving or turning fast with total mass!
    const swingShear = yawSpeed * (totalMassKg / 140) * (32 + Math.max(0, heldBlock ? heldBlock.heightOffset : 0) * 14);
    const speedShear = moveSpeed * totalMassKg * (surface === 'ceiling' ? 0.52 : surface === 'floor' ? 0.42 : 0.45);

    // Surface-specific static gravity load on the rubber grommet's μ = 1.05 friction fit (F_max = μ × N = 1092 N)!
    let surfaceGravityLoad = 0;
    if (surface === 'wall-left' || surface === 'wall-right') {
      // Gravity acts as constant downward SHEAR parallel to the wall!
      surfaceGravityLoad = totalMassKg * 1.05 + speedShear;
    } else if (surface === 'ceiling') {
      // Gravity pulls STRAIGHT OUT of the ceiling hole (axial pull-out — toughest grip test!)
      surfaceGravityLoad = totalMassKg * 1.22 + speedShear;
    }

    const totalTorqueX = staticTorqueLocalX + dynTorqueX;
    const totalTorqueZ = staticTorqueLocalZ + dynTorqueZ;
    // On floor: tipping torque + dynamic locked-crawl shear; on walls/ceiling: total weight gravity + crawl/swing shear!
    currentTorque =
      surface === 'floor'
        ? Math.hypot(totalTorqueX, totalTorqueZ) + swingShear + (anchored ? speedShear * 0.65 : 0)
        : surfaceGravityLoad + swingShear * 0.45;

    const loadRatio = currentTorque / Math.max(1, currentLimit);
    peakLoadPct = Math.max(peakLoadPct, loadRatio * 100);

    // Friction-fit grommet slip check when anchored!
    if (anchored) {
      if (loadRatio > 0.88) {
        const slipRate = Math.min(1.6, (loadRatio - 0.84) * 1.35);
        frictionSlip = Math.min(1, frictionSlip + slipRate * dt);
        if (time - lastSlipScreech > 0.24) {
          lastSlipScreech = time;
          sound.playSlipScreech();
        }
        // Automatically pop the cross-section diagram back up so the player sees the grommet slipping!
        if (pinDiagram.classList.contains('hidden')) {
          pinDiagramDismissed = false;
          pinDiagram.classList.remove('hidden');
          pinAnimElapsed = 1.3;
        }
        pinDiagramTimer = Math.max(pinDiagramTimer, 2.4);
      } else {
        frictionSlip = Math.max(0, frictionSlip - dt * 0.55);
      }

      // If friction fit fails completely -> pin rips out of the hole & robot crashes/falls!
      if (frictionSlip >= 1.0) {
        if (surface !== 'floor') {
          triggerFallFromSurface('slip');
        } else {
          toppleCause = 'slip';
          updatePinDiagramVisual(currentTorque, currentLimit, loadRatio, dt, time);
          anchored = false;
          updateAnchorHUD();
          sound.playPinPopOut();
          spawnBurst(robotPos.clone().add(new THREE.Vector3(0, 0.14, 0)), 20, 0xff7a1a, 3.0, 2.4, 0.7);
          triggerTopple();
        }
      } else if (loadRatio >= 0.65 && !pinDiagramDismissed) {
        if (pinDiagram.classList.contains('hidden')) {
          pinDiagram.classList.remove('hidden');
          pinAnimElapsed = 1.3;
        }
        pinDiagramTimer = Math.max(pinDiagramTimer, 1.8);
      }
    }

    // Auto-hide diagram smoothly after engage timer expires (keep visible on walls/ceiling or high shear!)
    if (!pinDiagram.classList.contains('hidden') && !pinDiagramDismissed) {
      if (surface === 'floor' && anchored && loadRatio < 0.65 && frictionSlip < 0.05) {
        pinDiagramTimer -= dt;
        if (pinDiagramTimer <= 0) {
          pinDiagram.classList.add('hidden');
        }
      }
    }
    updatePinDiagramVisual(currentTorque, currentLimit, loadRatio, dt, time);

    // Target lean angle based on torque relative to current stability limit
    const restLeanX = THREE.MathUtils.clamp((totalTorqueX / currentLimit) * 0.36, -0.5, 0.52);
    const restLeanZ = THREE.MathUtils.clamp((totalTorqueZ / currentLimit) * 0.36, -0.45, 0.45);

    const stiffness = anchored ? 28 : 13;
    const damping = anchored ? 6.8 : 4.2;

    tiltVelX += ((restLeanX - tiltX) * stiffness - tiltVelX * damping) * dt;
    tiltVelZ += ((restLeanZ - tiltZ) * stiffness - tiltVelZ * damping) * dt;

    // When dangerously overloaded (loadRatio > 1.0), gravity relentlessly pulls you over the tipping point!
    if (loadRatio > 0.98) {
      const excess = Math.min(2.2, loadRatio - 0.96);
      const dirX = Math.abs(totalTorqueX) > 0.01 ? Math.sign(totalTorqueX) : 1;
      const dirZ = Math.abs(totalTorqueZ) > 0.01 ? Math.sign(totalTorqueZ) : 0;
      tiltVelX += dirX * excess * 0.92 * dt;
      tiltVelZ += dirZ * excess * 0.42 * dt;
      // Visible strain tremor
      tiltX += (Math.random() - 0.5) * 0.018 * excess;
      tiltZ += (Math.random() - 0.5) * 0.018 * excess;
      sound.playWarning(loadRatio);
      warningBanner.classList.remove('hidden');
      warningBanner.innerHTML = anchored
        ? '⚠ RUBBER PIN OVERLOAD — LOWER WITH <kbd>Q</kbd> OR PLACE WITH <kbd>P</kbd>!'
        : '⚠ UNSTABLE! PRESS <kbd>L</kbd> TO ANCHOR OR <kbd>P</kbd> TO DROP!';
    } else if (loadRatio > 0.72) {
      warningBanner.classList.remove('hidden');
      warningBanner.innerHTML = anchored
        ? '⚠ HIGH LOAD — WATCH YOUR REACH HEIGHT (<kbd>Q</kbd>)'
        : '⚠ HEAVY LOAD — PRESS <kbd>L</kbd> TO ANCHOR PINS!';
      if (loadRatio > 0.82) sound.playWarning(loadRatio);
    } else {
      warningBanner.classList.add('hidden');
    }

    tiltX += tiltVelX * dt;
    tiltZ += tiltVelZ * dt;

    const tiltMag = Math.hypot(tiltX, tiltZ);
    if (tiltMag >= TOPPLE_ANGLE) {
      triggerTopple();
    }

    // When locked and STOPPED on the floor, gently seat pins right over the nearest hole center
    if (anchored && surface === 'floor' && Math.hypot(curVel.x, curVel.z) < 0.08) {
      const holeStep = 1 / 9.2;
      const snapX = Math.round(robotPos.x / holeStep) * holeStep;
      const snapZ = Math.round(robotPos.z / holeStep) * holeStep;
      robotPos.x += (snapX - robotPos.x) * Math.min(1, dt * 8);
      robotPos.z += (snapZ - robotPos.z) * Math.min(1, dt * 8);
    }
    updateGhostPlacement();

    const trans = getAvailableTransition();
    const climbBtn = $('tc-climb');
    if (climbBtn) climbBtn.classList.toggle('ready', Boolean(trans));

    const nearRack = !heldBlock ? findNearestRackSlot(2.9) : null;
    if (nearRack !== lastRackPromptSlot) {
      lastRackPromptSlot = nearRack;
      for (const s of env.rackSlots) {
        s.marker.material.opacity = s === nearRack ? 0.95 : 0.42;
        s.marker.scale.setScalar(s === nearRack ? 1.18 : 1.0);
      }
    }

    const touchUI =
      document.body.classList.contains('is-touch') || document.body.classList.contains('force-touch');
    const pickBtn = $('tc-pick');
    const pickTxt = $('tc-pick-txt');
    if (heldBlock && heldBlock.isTool) {
      pickBtn.classList.toggle('ready-place', surface === 'floor');
      pickTxt.textContent = surface === 'floor' ? 'SECURE' : 'HOLD';
      contextPill.innerHTML =
        surface === 'floor'
          ? touchUI
            ? `Tap <strong>SECURE</strong> to bank <strong>${heldBlock.type.name}</strong>!`
            : `Press <kbd>P</kbd> to secure <strong>${heldBlock.type.name}</strong> (${heldBlock.type.mass} kg) on deck!`
          : `Carrying <strong>${heldBlock.type.name}</strong> — move slowly to Floor deck to secure!`;
    } else if (heldBlock) {
      if (ghostTarget && ghostTarget.valid) {
        pickBtn.classList.add('ready-place');
        pickTxt.textContent = 'PLACE';
        contextPill.innerHTML = touchUI
          ? `Valid spot! Tap <strong>PLACE</strong> • use <strong>ROT / FLIP</strong>`
          : `Valid spot! Press <kbd>P</kbd> to place • <kbd>R</kbd> Rotate • <kbd>T</kbd> Flip • <kbd>Q/E</kbd> Height`;
      } else {
        pickBtn.classList.remove('ready-place');
        pickTxt.textContent = ghostTarget && !ghostTarget.inPad ? 'DROP' : 'PLACE';
        contextPill.innerHTML = anchored
          ? touchUI
            ? `Aim with joystick or tap <strong>LOCKED</strong> to unlock`
            : `Turn with <kbd>WASD</kbd> toward the glowing pad or press <kbd>L</kbd> to unlock & walk`
          : touchUI
            ? `Move to build pad • tap <strong>ANCHOR</strong> if heavy`
            : `Carry to the glowing build pad • <kbd>L</kbd> Anchor if heavy • <kbd>P</kbd> Drop/Place`;
      }
    } else if (trans) {
      contextPill.innerHTML = touchUI
        ? `Tap <strong>CLIMB</strong> to transition onto <strong>${trans.label}</strong> (μ=${MU_RUBBER_STEEL.toFixed(2)})`
        : `Press <kbd>F</kbd> to climb onto <strong>${trans.label}</strong> (μ=${MU_RUBBER_STEEL.toFixed(2)} friction fit)`;
    } else if (nearRack) {
      pickBtn.classList.add('ready-place');
      pickTxt.textContent = 'PICK';
      const heavyTag = nearRack.type.mass >= 350 && !anchored ? ' — <strong>anchor first!</strong>' : '';
      contextPill.innerHTML = touchUI
        ? `Tap <strong>PICK</strong>: <strong>${nearRack.type.name}</strong> (${nearRack.type.mass} kg)${heavyTag}`
        : `Press <kbd>P</kbd> to pick up <strong>${nearRack.type.name}</strong> (${nearRack.type.mass} kg)${heavyTag}`;
    } else {
      pickBtn.classList.remove('ready-place');
      pickTxt.textContent = 'PICK';
      contextPill.innerHTML = anchored
        ? touchUI
          ? `Anchored! Tap <strong>LOCKED</strong> to unlock & walk`
          : `Anchored in floor holes! Press <kbd>L</kbd> to unlock & walk to a rack`
        : touchUI
          ? `Use left joystick to walk to either metal rack`
          : `Walk to either metal rack to choose a block (<kbd>WASD</kbd> / <kbd>Arrows</kbd>)`;
    }

    // ---- 4. UPDATE TELEMETRY HUD ----
    const pct = Math.min(130, Math.round(loadRatio * 100));
    torquePctEl.textContent = `${pct}%`;
    torqueFillEl.style.width = `${Math.min(100, pct)}%`;
    torqueValEl.textContent = `${Math.round(currentTorque)} / ${Math.round(currentLimit)} N·m`;
    tiltAngleEl.textContent = `${(tiltMag * (180 / Math.PI)).toFixed(1)}°`;

    if (loadRatio > 0.88) {
      torqueFillEl.style.background = 'linear-gradient(90deg, #ff7a34, #ff3450)';
      bubbleDot.style.background = '#ff4c61';
      bubbleDot.style.boxShadow = '0 0 12px #ff4c61';
    } else if (loadRatio > 0.62) {
      torqueFillEl.style.background = 'linear-gradient(90deg, #2ee58d, #ffae34)';
      bubbleDot.style.background = '#ffae34';
      bubbleDot.style.boxShadow = '0 0 10px #ffae34';
    } else {
      torqueFillEl.style.background = anchored
        ? 'linear-gradient(90deg, #2ee58d, #38e8ff)'
        : 'linear-gradient(90deg, #38e8ff, #2ee58d)';
      bubbleDot.style.background = anchored ? '#2ee58d' : '#38e8ff';
      bubbleDot.style.boxShadow = anchored ? '0 0 10px #2ee58d' : '0 0 10px #38e8ff';
    }

    // Move bubble dot inside 68x68 dial
    const maxPx = 24;
    const bx = THREE.MathUtils.clamp((tiltZ / TOPPLE_ANGLE) * maxPx, -maxPx, maxPx);
    const by = THREE.MathUtils.clamp((tiltX / TOPPLE_ANGLE) * maxPx, -maxPx, maxPx);
    bubbleDot.style.transform = `translate(calc(-50% + ${bx}px), calc(-50% + ${by}px))`;

    // Update articulated Tesla robot rig aligned cleanly to floor, wall, or upside-down ceiling!
    robot.root.position.copy(robotPos);
    orientRobotToSurface();
    robot.updatePose({
      time,
      moveSpeed: curVel.length(),
      walkPhase,
      holding: Boolean(heldBlock),
      holdHeightOffset: heldBlock ? heldBlock.heightOffset : 0,
      anchorProgress,
      tiltX,
      tiltZ,
      loadRatio,
      toppled: false,
    });
  } else if (state === 'falling') {
    // Dramatic mid-air fall after unlocking or slipping off the wall / ceiling!
    fallVelY -= 9.8 * dt;
    robotPos.y = Math.max(0, robotPos.y + fallVelY * dt);
    robot.root.position.copy(robotPos);
    robot.root.rotation.x += fallRotSpeed * dt;
    robot.root.rotation.z += fallRotSpeed * 0.45 * dt;
    if (robotPos.y <= 0.02) {
      robotPos.y = 0;
      robot.root.quaternion.identity();
      shakeAmount = 0.55;
      state = 'playing';
      triggerTopple();
    }
  } else if (state === 'gameover') {
    // Dramatic slow topple crash onto the perforated floor!
    topplePhase = Math.min(1, topplePhase + dt * 2.1);
    const eased = 1 - Math.pow(1 - topplePhase, 2);
    robot.root.position.copy(robotPos);
    orientRobotToSurface();
    robot.updatePose({
      time,
      moveSpeed: 0,
      walkPhase,
      holding: false,
      holdHeightOffset: 0,
      anchorProgress,
      tiltX: toppleDirX * eased * 1.48,
      tiltZ: toppleDirZ * eased * 0.45,
      loadRatio: 1.2,
      toppled: true,
    });
  } else {
    // Menu / Win idle heroic breathing stance
    robot.root.position.copy(robotPos);
    robot.root.rotation.y = Math.PI + Math.sin(time * 0.35) * 0.14;
    robot.updatePose({
      time,
      moveSpeed: 0,
      walkPhase: 0,
      holding: false,
      holdHeightOffset: 0,
      anchorProgress: state === 'menu' ? 0.5 + 0.5 * Math.sin(time * 0.9) : 1,
      tiltX: 0,
      tiltZ: 0,
      loadRatio: 0,
      toppled: false,
    });
  }

  // ---- CAMERA RIG ----
  let camTargetPos = new THREE.Vector3();
  let lookAtPos = new THREE.Vector3();

  if (state === 'menu') {
    // Showcase orbit highlighting the Tesla robot, perforated 1-inch hole floor, racks, and space bay!
    const angle = Math.sin(time * 0.18) * 0.65 + 0.52;
    camTargetPos.set(Math.sin(angle) * 6.8, 3.05, Math.cos(angle) * 6.4 + 0.6);
    lookAtPos.set(0, 1.15, 0.2);
  } else {
    const mode = CAM_MODES[camModeIndex];
    if (mode === 'Follow') {
      const dist = 6.9 * camZoom;
      const yaw = camOrbitYaw;
      if (surface === 'ceiling') {
        // Dramatic upward angle showing the Tesla robot hanging upside-down from the perforated ceiling!
        camTargetPos.set(
          robotPos.x * 0.55 + Math.sin(yaw) * dist * 0.55,
          Math.max(1.2, 2.2 - camOrbitPitch * 2.2),
          robotPos.z + Math.cos(yaw) * dist * 0.72
        );
        lookAtPos.set(robotPos.x, CEILING_Y - 0.65, robotPos.z);
      } else if (surface === 'wall-left' || surface === 'wall-right') {
        // Pull camera toward bay center looking squarely at the robot climbing the perforated wall!
        const inward = surface === 'wall-left' ? 1 : -1;
        camTargetPos.set(
          robotPos.x + inward * 6.2 * camZoom,
          Math.max(1.4, robotPos.y + 0.6 + camOrbitPitch * 2.0),
          robotPos.z + Math.sin(yaw) * 4.5 + 2.8
        );
        lookAtPos.set(robotPos.x, robotPos.y, robotPos.z);
      } else {
        const pitch = 0.42 + camOrbitPitch;
        camTargetPos.set(
          robotPos.x + Math.sin(yaw) * Math.cos(pitch) * dist,
          robotPos.y + Math.sin(pitch) * dist + 1.0,
          robotPos.z + Math.cos(yaw) * Math.cos(pitch) * dist
        );
        lookAtPos.set(robotPos.x, 1.25, robotPos.z - 0.6);
      }
    } else if (mode === 'Pin Close-Up') {
      // Close-up right at the robot's boots, holes, and rubber inserts — adapts to Floor, Wall, or Ceiling!
      const dist = 2.15 * camZoom;
      if (surface === 'wall-left' || surface === 'wall-right') {
        const inward = surface === 'wall-left' ? 1 : -1;
        camTargetPos.set(robotPos.x + inward * dist, robotPos.y + 0.25, robotPos.z + 1.2);
        lookAtPos.set(robotPos.x, robotPos.y, robotPos.z);
      } else if (surface === 'ceiling') {
        camTargetPos.set(robotPos.x + 1.4, CEILING_Y - 1.35, robotPos.z + 1.4);
        lookAtPos.set(robotPos.x, CEILING_Y - 0.12, robotPos.z);
      } else {
        const yaw = robotYaw + 0.72 + camOrbitYaw;
        camTargetPos.set(
          robotPos.x + Math.sin(yaw) * dist,
          Math.max(0.28, 0.52 + camOrbitPitch * 1.1),
          robotPos.z + Math.cos(yaw) * dist
        );
        lookAtPos.set(robotPos.x, 0.18, robotPos.z);
      }
    } else {
      // Build Overhead view for crisp reverse-Tetris alignment
      const dist = 9.8 * camZoom;
      const yaw = camOrbitYaw;
      camTargetPos.set(
        BUILD_PAD_CENTER.x + Math.sin(yaw) * dist * 0.55,
        7.8 * camZoom,
        BUILD_PAD_CENTER.z + Math.cos(yaw) * dist * 0.8
      );
      lookAtPos.set(BUILD_PAD_CENTER.x, 0.6, BUILD_PAD_CENTER.z + 0.8);
    }
  }

  // Apply gentle camera smoothing + micro shake on heavy impacts
  camera.position.lerp(camTargetPos, Math.min(1, dt * 6.5));
  if (shakeAmount > 0.002) {
    camera.position.x += (Math.random() - 0.5) * shakeAmount;
    camera.position.y += (Math.random() - 0.5) * shakeAmount;
    shakeAmount = Math.max(0, shakeAmount - dt * 1.4);
  }
  camera.lookAt(lookAtPos);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
