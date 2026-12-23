import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const WIDTH = 0.01;
const ink = new THREE.MeshBasicMaterial({ color: 0x283044, side: THREE.BackSide });

// Cartoon ink outline: a slightly fatter copy of each mesh, drawn inside out and
// parented to it so it follows the animation.
export function addOutline(root) {
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !o.material.transparent && !o.userData.noInk) meshes.push(o); });
  for (const mesh of meshes) {
    // Weld by position only, so hard edges don't split the outline open.
    const bare = new THREE.BufferGeometry().setAttribute('position', mesh.geometry.attributes.position.clone());
    if (mesh.geometry.index) bare.setIndex(mesh.geometry.index.clone());
    const geo = mergeVertices(bare);
    geo.computeVertexNormals();
    const { position: p, normal: n } = geo.attributes;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i) + n.getX(i) * WIDTH, p.getY(i) + n.getY(i) * WIDTH, p.getZ(i) + n.getZ(i) * WIDTH);
    }
    mesh.add(new THREE.Mesh(geo, ink));
  }
}
