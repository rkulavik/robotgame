import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CELL_SIZE,
  BLOCK_TYPES,
  BLOCK_MAP,
  TOOL_TYPES,
  BLUEPRINTS,
  normalizeCells,
  rotateCellsY,
  rotateCellsX,
  computeCellsCOMCoords,
} from '../src/catalog.js';

function cellSet(cells) {
  return new Set(cells.map(([x, y, z]) => `${x},${y},${z}`));
}

describe('catalog: blocks, tools, blueprints', () => {
  it('defines 8 unique heavy polyomino blocks including Tri-Step stair', () => {
    assert.equal(BLOCK_TYPES.length, 8);
    const ids = new Set(BLOCK_TYPES.map((b) => b.id));
    assert.equal(ids.size, 8);
    for (const block of BLOCK_TYPES) {
      assert.ok(block.mass > 0);
      assert.ok(block.cubes.length >= 1);
      assert.equal(BLOCK_MAP[block.id], block);
    }

    const tri = BLOCK_MAP.tristep;
    assert.equal(tri.cubes.length, 3);
    assert.equal(tri.cubes.filter(([, y]) => y === 0).length, 2);
    assert.equal(tri.cubes.filter(([, y]) => y === 1).length, 1);
  });

  it('defines 4 unique wall/ceiling tools with positive mass', () => {
    assert.equal(TOOL_TYPES.length, 4);
    const ids = new Set(TOOL_TYPES.map((t) => t.id));
    assert.equal(ids.size, 4);
    for (const tool of TOOL_TYPES) {
      assert.equal(tool.isTool, true);
      assert.ok(tool.mass > 0);
    }
  });

  it('defines 4 blueprint challenges with valid integer coordinates', () => {
    assert.equal(BLUEPRINTS.length, 4);
    for (const bp of BLUEPRINTS) {
      assert.ok(bp.cells.length > 0);
      for (const [x, y, z] of bp.cells) {
        assert.ok(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z));
        assert.ok(y >= 0);
      }
    }
  });
});

describe('catalog: cell geometry helpers', () => {
  it('normalizeCells grounds minY to 0 and recenters X/Z', () => {
    const out = normalizeCells([
      [4, 3, -2],
      [6, 3, -2],
      [4, 4, -2],
    ]);
    assert.equal(Math.min(...out.map(([, y]) => y)), 0);
    assert.equal(Math.min(...out.map(([x]) => x)), -1);
    assert.equal(Math.max(...out.map(([x]) => x)), 1);
    assert.ok(out.every(([, , z]) => z === 0));
  });

  it('rotateCellsY preserves cube count and returns to original after 4 turns', () => {
    const start = normalizeCells(BLOCK_MAP.tristep.cubes);
    let cur = start;
    for (let i = 0; i < 4; i++) {
      cur = rotateCellsY(cur);
      assert.equal(cur.length, start.length);
    }
    assert.deepEqual(cellSet(cur), cellSet(start));
  });

  it('rotateCellsX flips block upright and returns to original after 4 flips', () => {
    const domino = normalizeCells(BLOCK_MAP.domino.cubes);
    const flipped = rotateCellsX(BLOCK_MAP.tristep.cubes);
    assert.equal(flipped.length, 3);
    assert.ok(flipped.some(([, , z]) => z !== 0));

    let cur = domino;
    for (let i = 0; i < 4; i++) cur = rotateCellsX(cur);
    assert.deepEqual(cellSet(cur), cellSet(domino));
  });

  it('computeCellsCOMCoords returns exact center of mass in meters', () => {
    const sym = computeCellsCOMCoords([
      [-1, 0, 0],
      [1, 0, 0],
    ]);
    assert.deepEqual(sym, { x: 0, y: 0, z: 0 });

    const asym = computeCellsCOMCoords(BLOCK_MAP.tristep.cubes);
    assert.ok(Math.abs(asym.x - (1 / 3) * CELL_SIZE) < 1e-6);
    assert.ok(Math.abs(asym.y - (1 / 3) * CELL_SIZE) < 1e-6);
    assert.equal(asym.z, 0);

    const empty = computeCellsCOMCoords([]);
    assert.deepEqual(empty, { x: 0, y: 0, z: 0 });
  });
});
