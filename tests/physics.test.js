import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WALL_X,
  CEILING_Y,
  MU_RUBBER_STEEL,
  NORMAL_CLAMP_FORCE,
  MAX_GROMMET_GRIP,
  ROBOT_MASS_KG,
  BUILD_PAD_HALF,
  cellKey,
  gridToWorldCoords,
  worldToGridXZ,
  isInsidePad,
  hitsFloorRack,
  isOnCeilingDeck,
  getSurfaceLabel,
  getSurfaceDiagramAngle,
  getAvailableSurfaceTransition,
  computeMoveSpeedMax,
  computeFrictionForce,
  stepSlipProgress,
  evaluatePlacement,
} from '../src/physics.js';
import { BLOCK_MAP } from '../src/catalog.js';

describe('physics: constants and coordinate mapping', () => {
  it('computes max rubber grommet grip directly from mu * N', () => {
    assert.equal(MAX_GROMMET_GRIP, MU_RUBBER_STEEL * NORMAL_CLAMP_FORCE);
    assert.equal(MAX_GROMMET_GRIP, 1092);
    assert.equal(ROBOT_MASS_KG, 75);
  });

  it('round-trips grid and world coordinates and checks pad bounds', () => {
    assert.equal(cellKey(1, 2, -1), '1,2,-1');
    const w = gridToWorldCoords(1, 2, -1);
    const g = worldToGridXZ(w.x, w.z);
    assert.deepEqual(g, { gx: 1, gz: -1 });
    assert.equal(isInsidePad(BUILD_PAD_HALF, -BUILD_PAD_HALF), true);
    assert.equal(isInsidePad(BUILD_PAD_HALF + 1, 0), false);
    assert.equal(isInsidePad(0, -(BUILD_PAD_HALF + 1)), false);
  });

  it('detects floor rack collisions and ceiling deck coverage', () => {
    assert.equal(hitsFloorRack(-4.25, 0), true);
    assert.equal(hitsFloorRack(4.25, -2), true);
    assert.equal(hitsFloorRack(0, 0), false);
    assert.equal(hitsFloorRack(-6.5, 0), false);
    assert.equal(hitsFloorRack(-4.25, 5.0), false);

    assert.equal(isOnCeilingDeck(-4.0, 4.0), true); // West runway
    assert.equal(isOnCeilingDeck(4.0, 4.0), true); // East runway
    assert.equal(isOnCeilingDeck(0.0, 0.0), true); // Central bridge
    assert.equal(isOnCeilingDeck(0.0, 5.5), false); // Open skylight cutout
  });
});

describe('physics: surfaces and transitions', () => {
  it('maps surface labels and diagram rotation angles', () => {
    assert.equal(getSurfaceLabel('floor'), 'FLOOR');
    assert.equal(getSurfaceLabel('wall-left'), 'WEST WALL');
    assert.equal(getSurfaceLabel('wall-right'), 'EAST WALL');
    assert.equal(getSurfaceLabel('ceiling'), 'CEILING');

    assert.equal(getSurfaceDiagramAngle('floor'), 0);
    assert.equal(getSurfaceDiagramAngle('wall-left'), -90);
    assert.equal(getSurfaceDiagramAngle('wall-right'), 90);
    assert.equal(getSurfaceDiagramAngle('ceiling'), 180);
  });

  it('returns correct surface seam transitions only while playing', () => {
    assert.equal(getAvailableSurfaceTransition('floor', { x: -WALL_X + 0.5, y: 0, z: 0 }, 'menu'), null);
    assert.equal(getAvailableSurfaceTransition('floor', { x: 0, y: 0, z: 0 }), null);
    assert.equal(getAvailableSurfaceTransition('floor', { x: -WALL_X + 0.5, y: 0, z: 0 }).target, 'wall-left');
    assert.equal(getAvailableSurfaceTransition('floor', { x: WALL_X - 0.5, y: 0, z: 0 }).target, 'wall-right');
    assert.equal(getAvailableSurfaceTransition('floor', { x: -WALL_X + 0.5, y: 0, z: 9.0 }), null);

    assert.equal(getAvailableSurfaceTransition('wall-left', { x: -WALL_X, y: 0.9, z: 0 }).target, 'floor');
    assert.equal(getAvailableSurfaceTransition('wall-left', { x: -WALL_X, y: CEILING_Y - 0.9, z: 0 }).target, 'ceiling');
    assert.equal(getAvailableSurfaceTransition('wall-right', { x: WALL_X, y: 3.0, z: 0 }), null);

    assert.equal(getAvailableSurfaceTransition('ceiling', { x: -WALL_X + 0.8, y: CEILING_Y, z: 0 }).target, 'wall-left');
    assert.equal(getAvailableSurfaceTransition('ceiling', { x: WALL_X - 0.8, y: CEILING_Y, z: 0 }).target, 'wall-right');
    assert.equal(getAvailableSurfaceTransition('ceiling', { x: 0, y: CEILING_Y, z: 0 }), null);
  });
});

describe('physics: locked speed, Robot+Item friction force, and slip', () => {
  it('slows movement sharply while locked or climbing', () => {
    const fastFloor = computeMoveSpeedMax({ surface: 'floor', anchored: false, holding: false, inputMag: 1 });
    const lockedFloor = computeMoveSpeedMax({ surface: 'floor', anchored: true, holding: false, inputMag: 1 });
    const lockedCarry = computeMoveSpeedMax({ surface: 'floor', anchored: true, holding: true, inputMag: 1 });
    const wallEmpty = computeMoveSpeedMax({ surface: 'wall-left', anchored: true, holding: false, inputMag: 1 });
    const wallCarry = computeMoveSpeedMax({ surface: 'wall-left', anchored: true, holding: true, inputMag: 1 });

    assert.ok(lockedFloor > 0 && lockedFloor < fastFloor);
    assert.ok(lockedCarry > 0 && lockedCarry < lockedFloor);
    assert.ok(wallCarry < wallEmpty);
    assert.equal(
      computeMoveSpeedMax({ surface: 'floor', anchored: false, holding: false, inputMag: 2 }),
      fastFloor
    );
    assert.equal(
      computeMoveSpeedMax({ surface: 'floor', anchored: false, holding: false, inputMag: -0.5 }),
      0
    );
  });

  it('includes both robot mass (75 kg) and item mass in wall/ceiling friction force', () => {
    const floorLocked = computeFrictionForce({
      surface: 'floor',
      anchored: true,
      itemMassKg: 260,
      moveSpeed: 0.8,
      yawSpeed: 0.5,
      totalTorqueX: 200,
      totalTorqueZ: 0,
    });
    assert.equal(floorLocked.totalMassKg, 335);
    assert.ok(floorLocked.appliedForce > 200);

    const wallTool = computeFrictionForce({
      surface: 'wall-left',
      anchored: true,
      itemMassKg: 45,
      moveSpeed: 0,
      yawSpeed: 0,
    });
    assert.equal(wallTool.totalMassKg, 120);
    assert.ok(Math.abs(wallTool.appliedForce - 120 * 1.05) < 1e-6);

    const ceilEmpty = computeFrictionForce({ surface: 'ceiling', anchored: true, itemMassKg: 0 });
    const ceilHeavy = computeFrictionForce({ surface: 'ceiling', anchored: true, itemMassKg: 560 });
    const ceilFast = computeFrictionForce({
      surface: 'ceiling',
      anchored: true,
      itemMassKg: 560,
      moveSpeed: 1.35,
      yawSpeed: 1.5,
    });
    assert.ok(Math.abs(ceilEmpty.appliedForce - 75 * 1.22) < 1e-6);
    assert.ok(ceilHeavy.appliedForce > ceilEmpty.appliedForce);
    assert.ok(ceilHeavy.appliedForce < MAX_GROMMET_GRIP);
    assert.ok(ceilFast.appliedForce > ceilHeavy.appliedForce);
  });

  it('accumulates grommet slip above 0.88 load ratio and recovers safely below', () => {
    const s1 = stepSlipProgress(0, 1.1, 0.5);
    assert.ok(s1 > 0 && s1 < 1);
    const s2 = stepSlipProgress(0.95, 2.0, 1.0);
    assert.equal(s2, 1);
    const s3 = stepSlipProgress(0.5, 0.5, 0.5);
    assert.ok(s3 < 0.5 && s3 > 0);
    assert.equal(stepSlipProgress(0.05, 0.3, 1.0), 0);
  });
});

describe('physics: reverse-Tetris block placement evaluation', () => {
  it('validates ground placement, auto-stacking, collisions, support, and bounds', () => {
    const occupied = new Map();

    // Valid on empty floor
    const ok = evaluatePlacement({
      cells: BLOCK_MAP.tristep.cubes,
      gx: 0,
      gz: 0,
      occupiedCells: occupied,
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.gy, 0);
    assert.equal(ok.worldCells.length, 3);

    // Out of bounds
    const oob = evaluatePlacement({
      cells: BLOCK_MAP.tristep.cubes,
      gx: 2,
      gz: 0,
      occupiedCells: occupied,
    });
    assert.equal(oob.inPad, false);
    assert.equal(oob.valid, false);

    // Auto-stacking onto existing cube
    occupied.set(cellKey(0, 0, 0), { id: 'base' });
    const stack = evaluatePlacement({
      cells: BLOCK_MAP.mono.cubes,
      gx: 0,
      gz: 0,
      occupiedCells: occupied,
    });
    assert.equal(stack.gy, 1);
    assert.equal(stack.supported, true);
    assert.equal(stack.collision, false);
    assert.equal(stack.valid, true);

    // Collision when lowered onto occupied cell
    const col = evaluatePlacement({
      cells: BLOCK_MAP.mono.cubes,
      gx: 0,
      gz: 0,
      heightOffset: -1,
      occupiedCells: occupied,
    });
    assert.equal(col.collision, true);
    assert.equal(col.valid, false);

    // Unsupported floating placement
    const floating = evaluatePlacement({
      cells: BLOCK_MAP.mono.cubes,
      gx: 1,
      gz: 1,
      heightOffset: 2,
      occupiedCells: occupied,
    });
    assert.equal(floating.supported, false);
    assert.equal(floating.valid, false);
  });
});
