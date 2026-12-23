import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createOcean, SHORE_START, TIDE_MAX, WAVE_AMPLITUDE, tideAt } from '../src/world/ocean.js';
import { heightAt } from '../src/world/terrain.js';

describe('ocean', () => {
  it('has its inland edge buried under the sand even at high tide', () => {
    const scene = new THREE.Scene();
    createOcean({ scene, addUpdater: () => {} });
    const water = scene.getObjectByName('ocean');
    water.geometry.computeBoundingBox();
    const nearEdge = water.geometry.boundingBox.max.z;
    expect(nearEdge).toBeLessThanOrEqual(SHORE_START + 1e-6);
    for (let x = -200; x <= 200; x += 10) expect(heightAt(x, nearEdge)).toBeGreaterThan(TIDE_MAX);
  });
});

describe('tide', () => {
  it('rises and falls, without passing TIDE_MAX', () => {
    const levels = Array.from({ length: 2000 }, (_, i) => tideAt(i * 0.1));
    expect(Math.max(...levels)).toBeLessThanOrEqual(TIDE_MAX);
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.15);
  });
});

describe('waves', () => {
  it('never dip low enough to expose the seabed', () => {
    // Low tide is at most TIDE_MAX below zero.
    for (let x = -300; x <= 300; x += 20)
      for (let z = -400; z <= -70; z += 10) expect(heightAt(x, z)).toBeLessThan(-WAVE_AMPLITUDE - TIDE_MAX);
  });
});
