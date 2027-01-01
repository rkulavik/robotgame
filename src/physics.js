import { CELL_SIZE } from './catalog.js';

// World geometry & build pad constants (shared across environment, main loop & unit tests)
export const DECK_SIZE = 18;
export const BUILD_PAD_CENTER_XZ = { x: 0, z: -2.55 };
export const BUILD_PAD_HALF = 2;
export const WALL_X = 7.2;
export const CEILING_Y = 6.4;
export const CLIMB_Z_MIN = -7.6;
export const CLIMB_Z_MAX = 7.6;

// Balance, anchor & rubber-grommet friction-fit constants
export const UNANCHORED_LIMIT = 210;
export const ANCHOR_MULTIPLIER = 5.2;
export const TOPPLE_ANGLE = 0.62;
export const MU_RUBBER_STEEL = 1.05;
export const NORMAL_CLAMP_FORCE = 1040;
export const MAX_GROMMET_GRIP = MU_RUBBER_STEEL * NORMAL_CLAMP_FORCE; // 1092 N
export const ROBOT_MASS_KG = 75;

export function cellKey(x, y, z) {
  return `${x},${y},${z}`;
}

export function gridToWorldCoords(gx, gy, gz) {
  return {
    x: BUILD_PAD_CENTER_XZ.x + gx * CELL_SIZE,
    y: gy * CELL_SIZE,
    z: BUILD_PAD_CENTER_XZ.z + gz * CELL_SIZE,
  };
}

export function worldToGridXZ(wx, wz) {
  return {
    gx: Math.round((wx - BUILD_PAD_CENTER_XZ.x) / CELL_SIZE),
    gz: Math.round((wz - BUILD_PAD_CENTER_XZ.z) / CELL_SIZE),
  };
}

export function isInsidePad(gx, gz) {
  return Math.abs(gx) <= BUILD_PAD_HALF && Math.abs(gz) <= BUILD_PAD_HALF;
}

export function hitsFloorRack(px, pz) {
  return pz > -7.35 && pz < 3.45 && Math.abs(px) > 3.12 && Math.abs(px) < 5.35;
}

export function isOnCeilingDeck(px, pz) {
  return Math.abs(px) >= WALL_X - 5.4 || Math.abs(pz) <= 2.45;
}

export function getSurfaceLabel(surf) {
  if (surf === 'wall-left') return 'WEST WALL';
  if (surf === 'wall-right') return 'EAST WALL';
  if (surf === 'ceiling') return 'CEILING';
  return 'FLOOR';
}

export function getSurfaceDiagramAngle(surf) {
  if (surf === 'wall-left') return -90;
  if (surf === 'wall-right') return 90;
  if (surf === 'ceiling') return 180;
  return 0;
}

export function getAvailableSurfaceTransition(surface, pos, state = 'playing') {
  if (state !== 'playing') return null;
  if (surface === 'floor') {
    if (pos.z >= CLIMB_Z_MIN + 0.3 && pos.z <= CLIMB_Z_MAX - 0.3) {
      if (pos.x <= -WALL_X + 1.45) return { target: 'wall-left', label: 'West Wall' };
      if (pos.x >= WALL_X - 1.45) return { target: 'wall-right', label: 'East Wall' };
    }
  } else if (surface === 'wall-left' || surface === 'wall-right') {
    if (pos.y <= 1.25) return { target: 'floor', label: 'Floor Deck' };
    if (pos.y >= CEILING_Y - 1.25) return { target: 'ceiling', label: 'Perforated Ceiling' };
  } else if (surface === 'ceiling') {
    if (pos.x <= -WALL_X + 1.45) return { target: 'wall-left', label: 'West Wall' };
    if (pos.x >= WALL_X - 1.45) return { target: 'wall-right', label: 'East Wall' };
  }
  return null;
}

export function computeMoveSpeedMax({ surface, anchored, holding, inputMag }) {
  const isClimbing = surface !== 'floor';
  const base = isClimbing
    ? holding
      ? 1.35
      : 1.95
    : anchored
      ? holding
        ? 1.05
        : 1.35
      : holding
        ? 2.65
        : 3.7;
  return base * Math.min(1, Math.max(0, inputMag));
}

export function computeFrictionForce({
  surface,
  anchored,
  itemMassKg = 0,
  heightOffset = 0,
  moveSpeed = 0,
  yawSpeed = 0,
  totalTorqueX = 0,
  totalTorqueZ = 0,
}) {
  const totalMassKg = ROBOT_MASS_KG + itemMassKg;
  const swingShear = yawSpeed * (totalMassKg / 140) * (32 + Math.max(0, heightOffset) * 14);
  const speedShear =
    moveSpeed * totalMassKg * (surface === 'ceiling' ? 0.52 : surface === 'floor' ? 0.42 : 0.45);

  let surfaceGravityLoad = 0;
  if (surface === 'wall-left' || surface === 'wall-right') {
    surfaceGravityLoad = totalMassKg * 1.05 + speedShear;
  } else if (surface === 'ceiling') {
    surfaceGravityLoad = totalMassKg * 1.22 + speedShear;
  }

  const appliedForce =
    surface === 'floor'
      ? Math.hypot(totalTorqueX, totalTorqueZ) + swingShear + (anchored ? speedShear * 0.65 : 0)
      : surfaceGravityLoad + swingShear * 0.45;

  return { totalMassKg, swingShear, speedShear, surfaceGravityLoad, appliedForce };
}

export function stepSlipProgress(currentSlip, loadRatio, dt) {
  if (loadRatio > 0.88) {
    const slipRate = Math.min(1.6, (loadRatio - 0.84) * 1.35);
    return Math.min(1, currentSlip + slipRate * dt);
  }
  return Math.max(0, currentSlip - dt * 0.55);
}

export function evaluatePlacement({ cells, gx, gz, heightOffset = 0, occupiedCells }) {
  let autoY = 0;
  for (const [cx, cy, cz] of cells) {
    const wx = gx + cx;
    const wz = gz + cz;
    if (cy === 0) {
      for (let ty = 8; ty >= 0; ty--) {
        if (occupiedCells.has(cellKey(wx, ty, wz))) {
          autoY = Math.max(autoY, ty + 1);
          break;
        }
      }
    }
  }
  const gy = Math.max(0, Math.min(8, autoY + heightOffset));

  let inPad = true;
  let collision = false;
  let supported = false;
  const worldCells = [];

  for (const [cx, cy, cz] of cells) {
    const wx = gx + cx;
    const wy = gy + cy;
    const wz = gz + cz;
    worldCells.push([wx, wy, wz]);

    if (!isInsidePad(wx, wz)) inPad = false;
    if (occupiedCells.has(cellKey(wx, wy, wz))) collision = true;
    if (wy === 0 || occupiedCells.has(cellKey(wx, wy - 1, wz))) supported = true;
  }

  return {
    gx,
    gy,
    gz,
    worldCells,
    valid: inPad && !collision && supported,
    inPad,
    collision,
    supported,
  };
}
