// The shadows of the sun. The town is drawn as the sun sees it, only how far away
// things are: what lies behind something else there is in its shadow. There are two
// such pictures, a sharp one of what is close to the player and a wide one of the rest.
//
// Houses, trees, lamp posts and all other things cast shadows, the ground does not.
// Only the barriers in the town move, so the pictures are only drawn anew when the player has
// gone some way, when houses were loaded, or when the sun or the leaves have changed.

import * as THREE from 'three';
import { LIGHT, GROWS, LUCK } from './light.js';
import { SPAN } from './roomlooks.js';

const SIDE = 2048, DEEP = 1500, CLOSE = 70;                  // pixels, metres from the player to the eye of the sun, metres from the middle to the edge of the sharp one
export const CASTS = 1;                                      // the layer of what casts a shadow

// Puts a camera where the sun is, so that it looks at `eye` and sees `half` metres to each side. It moves in steps of whole pixels, or the edges would crawl. Gives the matrix from a spot in the town to one in the picture.
const LOW = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), right = new THREE.Vector3(), up = new THREE.Vector3(), away = new THREE.Vector3();
export function lookFromSun(camera, eye, sun, half, out = new THREE.Matrix4()) {
  const pixel = half * 2 / SIDE, step = (v) => Math.round(v / pixel) * pixel - v;
  Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 0, far: DEEP * 2 }); camera.updateProjectionMatrix();
  camera.position.copy(eye).addScaledVector(sun, DEEP); camera.lookAt(eye); camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(right, up, away);
  camera.position.addScaledVector(right, step(eye.dot(right))).addScaledVector(up, step(eye.dot(up))); camera.updateMatrixWorld();
  return out.copy(LOW).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
}

// For all that casts. Leaves that have fallen and the holes in a fence let the sun through.
function outline(stuff) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { leaves: LIGHT.leaves, roomStuff: stuff });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWorld; ${GROWS.plant.head} attribute vec2 place; attribute float look; varying vec2 vPlace; flat varying float vLook; const float SPAN[${SPAN.length}] = float[](${SPAN.map((v) => v.toFixed(2)).join(', ')});`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n ${GROWS.plant.at}\n vLook = look - 128.0 * step(127.5, look); vPlace = place * 0.01 / SPAN[int(vLook + 0.5)];`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        vWorld = (modelMatrix * w).xyz; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n precision highp sampler2DArray; varying vec3 vWorld; flat varying vec4 vLeaf; varying vec2 vPlace; flat varying float vLook; uniform sampler2DArray roomStuff;')
      .replace('#include <map_fragment>', `if (texture(roomStuff, vec3(vPlace, vLook)).a < 0.35) discard;
      if ((vLeaf.x == 1.0 || vLeaf.x == 3.0) && vLeaf.w < 1.0) { vec3 cell = floor(vWorld * 2.7 + 0.01); if (${LUCK} > (vLeaf.x == 3.0 ? 0.45 + 0.55 * vLeaf.w : vLeaf.w)) discard; }`);
  };
  return m;
}

export class Shadows {
  constructor(renderer, scene, world) {
    Object.assign(this, { renderer, scene, world }); this.outline = outline(world.materials.room.userData.stuff); this.drawn = 0;
    const sheet = (picture, at) => {
      const target = new THREE.WebGLRenderTarget(SIDE, SIDE, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(SIDE, SIDE, THREE.UnsignedIntType) }), d = target.depthTexture;
      d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; renderer.initRenderTarget(target); picture.value = d;
      const camera = new THREE.OrthographicCamera(); camera.layers.set(CASTS); return { target, camera, at, eye: new THREE.Vector3(1e9, 0, 0), sun: new THREE.Vector3(), state: '' };
    };
    this.close = sheet(LIGHT.closeSun, LIGHT.closeAt); this.wide = sheet(LIGHT.wideSun, LIGHT.wideAt);
  }

  // Before the town is drawn. `sight` is how far one sees.
  update(eye, sight) {
    const L = LIGHT, on = L.sunLit.value > 0.002; L.casts.value = on ? 1 : 0; if (!on) return;
    const wide = Math.min(700, Math.max(150, Math.ceil(sight / 50) * 50)), state = `${this.world.version} ${L.leaves.value} ${this.world.gates.map((g) => g.down.toFixed(2))}`; L.wideGap.value = wide * 3 / SIDE;
    for (const [s, half] of [[this.close, CLOSE], [this.wide, wide]]) {
      const now = `${half} ${state}`; if (s.state === now && s.eye.distanceTo(eye) < half * 0.12 && s.sun.distanceTo(L.sunWay.value) < 0.0015) continue;
      s.state = now; s.eye.copy(eye); s.sun.copy(L.sunWay.value); lookFromSun(s.camera, eye, s.sun, half, s.at.value); this.draw(s); this.drawn++;
    }
  }
  draw({ target, camera }) {
    const { scene, renderer } = this, sky = scene.background; scene.background = null; scene.overrideMaterial = this.outline;
    renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(null); scene.overrideMaterial = null; scene.background = sky;
  }
}
