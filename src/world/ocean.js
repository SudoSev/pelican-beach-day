import * as THREE from 'three';
import { palette } from '../util/palette.js';
import { toon, mesh } from '../util/materials.js';
import { WATER_LEVEL } from './terrain.js';

// Inland edge of the water plane; buried under the sand even at high tide.
export const SHORE_START = -36;
// Peak wave height offshore; stays above the seabed (-0.45) so no sand shows through troughs.
export const WAVE_AMPLITUDE = 0.3;
const TIDE_PERIOD = 45; // seconds, far faster than real so you can watch it
// Highest the water gets near shore; must stay under the feet of people at the edge.
export const TIDE_MAX = 0.135;

// Water level near shore: a slow tide plus a quicker swash running up the sand.
export const tideAt = (t) => 0.02 + 0.09 * Math.sin((t / TIDE_PERIOD) * Math.PI * 2) + 0.025 * Math.sin(t * 1.3);

const glsl = (n) => n.toFixed(4);

// [direction x, direction z, wavelength (m), slope, speed (rad/s)] per ripple.
const RIPPLES = [
  [0.2, 1, 11, 0.07, 1.3],
  [-0.7, 0.7, 6.3, 0.06, 1.7],
  [0.9, 0.45, 3.7, 0.05, 2.3],
  [-0.35, 0.94, 2.1, 0.045, 3.1],
  [0.6, -0.8, 1.3, 0.03, 3.9],
];

const rippleGlsl = RIPPLES.map(([dx, dz, len, slope, speed]) => {
  const k = (Math.PI * 2) / len / Math.hypot(dx, dz);
  return `g += vec2(${glsl(dx)}, ${glsl(dz)}) * ${glsl(slope / Math.hypot(dx, dz))} * cos(dot(p, vec2(${glsl(dx * k)}, ${glsl(dz * k)})) + uTime * ${glsl(speed)});`;
}).join('\n');

// Water plane: vertex swell, per-pixel ripples, shallows and foam at the
// shoreline, a tide that moves the waterline, and sailboats out past the beach.
export function createOcean(ctx) {
  const geo = new THREE.PlaneGeometry(1400, 700, 140, 140);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, WATER_LEVEL, SHORE_START - 350);
  const mat = new THREE.MeshPhongMaterial({ color: palette.ocean, shininess: 90, specular: 0x668899 });
  const time = { value: 0 };
  const tide = { value: tideAt(0) };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: time,
      uTide: tide,
      uDeep: { value: new THREE.Color(palette.oceanDeep) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uTide;\nvarying vec3 vSea;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float w = (sin(position.x * 0.08 + uTime * 0.9) * 0.33
                + sin(position.z * 0.11 - uTime * 1.3) * 0.27
                + sin((position.x + position.z) * 0.035 + uTime * 0.5) * 0.40) * ${glsl(WAVE_AMPLITUDE)};
        // The swell dies out in the shallows so it never washes over the beach.
        transformed.y += uTide + w * (1.0 - smoothstep(-80.0, -44.0, position.z));
        vSea = transformed;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uDeep;\nvarying vec3 vSea;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Depth over the sand (mirrors heightAt in terrain.js).
        float sand = 0.32 + 0.06 * sin(vSea.x * 0.08 + vSea.z * 0.05);
        float depth = vSea.y - mix(-0.45, sand, smoothstep(-66.0, -30.0, vSea.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, smoothstep(-70.0, -220.0, vSea.z));
        diffuseColor.rgb = mix(vec3(0.3, 0.68, 0.62), diffuseColor.rgb, smoothstep(0.02, 0.45, depth));
        float lap = sin(vSea.x * 0.9 + uTime * 1.6) * sin(vSea.x * 0.37 - uTime * 0.7 + vSea.z);
        float foam = 1.0 - smoothstep(0.015, 0.06, depth + lap * 0.02);
        // A second, broken line of surf just offshore.
        foam = max(foam, 0.6 * smoothstep(0.6, 1.0, sin(depth * 40.0 + uTime * 1.8 + lap * 2.0)) * (1.0 - smoothstep(0.08, 0.22, depth)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9), foam);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec2 p = vSea.xz + 1.5 * sin(vSea.zx * 0.13 + uTime * 0.2); // warp so ripples don't look like a grid
        vec2 g = vec2(0.0);
        ${rippleGlsl}
        g *= 1.0 - 0.85 * smoothstep(40.0, 300.0, length(vViewPosition)); // calm the distance to avoid sparkle noise
        normal = normalize(mat3(viewMatrix) * vec3(-g.x, 1.0, -g.y));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `// Reflect more sky at grazing angles.
        float fres = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0);
        outgoingLight = mix(outgoingLight, vec3(0.62, 0.74, 0.86), fres * 0.7);
        #include <opaque_fragment>`,
      );
  };
  const water = new THREE.Mesh(geo, mat);
  water.receiveShadow = true;
  water.name = 'ocean';
  ctx.scene.add(water);

  const boats = [makeSailboat(), makeSailboat(palette.bandanaRed)];
  boats[0].position.set(-60, WATER_LEVEL, -190);
  boats[1].position.set(90, WATER_LEVEL, -280);
  boats[1].scale.setScalar(1.3);
  boats.forEach((b) => ctx.scene.add(b));

  ctx.addUpdater((dt, t) => {
    time.value = t;
    tide.value = tideAt(t);
    boats.forEach((b, i) => {
      b.position.x += dt * (i ? -0.8 : 1.1);
      if (b.position.x > 260) b.position.x = -260;
      if (b.position.x < -260) b.position.x = 260;
      b.rotation.z = Math.sin(t * 0.8 + i) * 0.05;
      b.position.y = WATER_LEVEL + tide.value + Math.sin(t * 1.1 + i * 2) * 0.15;
    });
  });
  return water;
}

function makeSailboat(stripe = palette.capBlue) {
  const g = new THREE.Group();
  const hull = mesh(new THREE.CylinderGeometry(1.2, 0.7, 1, 6, 1), toon(palette.white));
  hull.scale.set(4, 1, 1.4);
  hull.rotation.y = Math.PI / 6;
  hull.position.y = 0.4;
  const band = mesh(new THREE.CylinderGeometry(1.22, 1.15, 0.25, 6), toon(stripe));
  band.scale.copy(hull.scale);
  band.rotation.y = hull.rotation.y;
  band.position.y = 0.78;
  const mast = mesh(new THREE.CylinderGeometry(0.1, 0.1, 9), toon(palette.post));
  mast.position.y = 5;
  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0); sailShape.lineTo(3.8, 0); sailShape.lineTo(0, 8); sailShape.lineTo(0, 0);
  const sail = mesh(new THREE.ShapeGeometry(sailShape), toon(palette.sail, { side: THREE.DoubleSide }));
  sail.position.set(0.15, 1.2, 0);
  const jibShape = new THREE.Shape();
  jibShape.moveTo(0, 0); jibShape.lineTo(-2.6, 0); jibShape.lineTo(0, 6.5);
  const jib = mesh(new THREE.ShapeGeometry(jibShape), toon(palette.sail, { side: THREE.DoubleSide }));
  jib.position.set(-0.15, 1.2, 0);
  g.add(hull, band, mast, sail, jib);
  return g;
}
