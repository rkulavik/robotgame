import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createPerforatedFloorTextures,
  createHazardTexture,
  createGrateTexture,
  createBlockFaceTexture,
  createSpaceBackdropTexture,
} from '../src/textures.js';
import { BLOCK_TYPES, TOOL_TYPES, buildBlockMesh, buildToolMesh, computeCellsCOM } from '../src/blocks.js';
import { createTeslaRobot } from '../src/robot.js';
import { buildEnvironment } from '../src/environment.js';

describe('textures: procedural PBR generators', () => {
  it('generates perforated floor, hazard, grate, block, and space textures', () => {
    const floor = createPerforatedFloorTextures();
    assert.ok(floor.map && floor.bumpMap && floor.roughnessMap);
    assert.equal(floor.map.colorSpace, THREE.SRGBColorSpace);
    assert.equal(floor.map.wrapS, THREE.RepeatWrapping);

    const hazard = createHazardTexture();
    assert.equal(hazard.wrapS, THREE.RepeatWrapping);

    const grate = createGrateTexture();
    assert.equal(grate.wrapT, THREE.RepeatWrapping);

    const block = createBlockFaceTexture('#d96328', '420KG');
    assert.equal(block.colorSpace, THREE.SRGBColorSpace);

    const blockPlain = createBlockFaceTexture('#3885c4');
    assert.ok(blockPlain);

    const space = createSpaceBackdropTexture();
    assert.equal(space.colorSpace, THREE.SRGBColorSpace);
  });
});

describe('blocks: 3D mesh builders', () => {
  it('builds normal and ghost polyomino meshes and computes COM Vector3', () => {
    const tri = BLOCK_TYPES.find((b) => b.id === 'tristep');
    const solid = buildBlockMesh(tri, tri.cubes);
    assert.equal(solid.userData.blockType, tri);
    assert.equal(solid.userData.cells.length, 3);
    assert.ok(solid.children.length === 6); // 3 cubes + 3 edge wireframes

    const ghost = buildBlockMesh(tri, tri.cubes, { ghost: true, ghostColor: 0x2ee58d, opacity: 0.35 });
    assert.equal(ghost.children.length, 6);

    const com = computeCellsCOM(tri.cubes);
    assert.ok(com instanceof THREE.Vector3);
    assert.ok(com.x > 0 && com.y > 0);
  });

  it('builds all 4 orbital 3D tool meshes', () => {
    for (const tool of TOOL_TYPES) {
      const mesh = buildToolMesh(tool);
      assert.ok(mesh.children.length >= 4);
    }
  });
});

describe('robot: articulated Tesla humanoid rig', () => {
  it('animates walking, holding, anchored rubber pins, warnings, and toppled pose', () => {
    const robot = createTeslaRobot();
    assert.equal(robot.anchorAssemblies.length, 2);

    // Idle unlocked
    robot.updatePose({
      time: 1.0,
      moveSpeed: 0,
      walkPhase: 0,
      holding: false,
      holdHeightOffset: 0,
      anchorProgress: 0,
      tiltX: 0,
      tiltZ: 0,
      loadRatio: 0.1,
      toppled: false,
    });
    assert.equal(robot.anchorAssemblies[0].pinShaft.visible, false);

    // Anchored + holding heavy load + warning LEDs
    robot.updatePose({
      time: 2.0,
      moveSpeed: 1.1,
      walkPhase: 1.2,
      holding: true,
      holdHeightOffset: 1,
      anchorProgress: 1.0,
      tiltX: 0.18,
      tiltZ: -0.05,
      loadRatio: 0.78,
      toppled: false,
    });
    assert.equal(robot.anchorAssemblies[0].pinShaft.visible, true);
    assert.equal(robot.anchorAssemblies[0].rubberGroup.visible, true);

    // High critical load / toppled
    robot.updatePose({
      time: 3.0,
      moveSpeed: 0,
      walkPhase: 0,
      holding: false,
      holdHeightOffset: 0,
      anchorProgress: 0.5,
      tiltX: 1.2,
      tiltZ: 0,
      loadRatio: 1.1,
      toppled: true,
    });
    assert.equal(robot.leanPivot.rotation.x, 1.2);
  });
});

describe('environment: orbital deck, walls, ceiling, racks, and tools', () => {
  it('builds floor racks, wall/ceiling blocks & tools, and runs restock updates', () => {
    const scene = new THREE.Group();
    const env = buildEnvironment(scene);
    assert.ok(env.floorDeck);
    assert.equal(env.rackSlots.length, 8 + 4 + 3 + 4); // 8 floor + 4 wall blocks + 3 ceiling blocks + 4 tools

    const floorSlots = env.rackSlots.filter((s) => s.surface === 'floor');
    const wallSlots = env.rackSlots.filter((s) => s.surface === 'wall-left' || s.surface === 'wall-right');
    const ceilSlots = env.rackSlots.filter((s) => s.surface === 'ceiling');
    const toolSlots = env.rackSlots.filter((s) => s.isTool);

    assert.equal(floorSlots.length, 8);
    assert.equal(wallSlots.length, 6); // 4 blocks + 2 tools
    assert.equal(ceilSlots.length, 5); // 3 blocks + 2 tools
    assert.equal(toolSlots.length, 4);

    // Trigger restock animation on a floor slot and a tool slot
    const floorSlot = floorSlots[0];
    const toolSlot = toolSlots[0];
    floorSlot.rackGroup.remove(floorSlot.mesh);
    floorSlot.mesh = null;
    floorSlot.restockTimer = 0.05;

    toolSlot.rackGroup.remove(toolSlot.mesh);
    toolSlot.mesh = null;
    toolSlot.restockTimer = 0.05;

    env.updateEnvironment(1.0, 0.1);
    assert.ok(floorSlot.mesh);
    assert.ok(toolSlot.mesh);

    // Step animation drop-down
    env.updateEnvironment(1.2, 0.2);
    assert.ok(floorSlot.mesh.position.y >= floorSlot.localPos.y);
  });
});
