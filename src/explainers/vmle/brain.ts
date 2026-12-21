// A rotatable 3D cortex (fsLR 32k inflated surface) whose networks can be coloured.

import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
} from 'three';
import { renderView } from './renderer';
import { activityColor, animateWhileVisible, isDark, loadBinary, loadJson, reducedMotion, sample, type Condition } from './shared';

export interface BrainView {
  /** Set the colour of every network (index into brain.json's networks) and the medial wall. */
  /** One colour per network; with outlines, each network's border is drawn in its outline colour. */
  setNetworkColors(colors: number[][], wall: number[], outlines?: number[][]): void;
  /** Colour every vertex from its position (x right, y up, z front) and network (-1 for the medial wall). */
  setVertexColors(paint: (x: number, y: number, z: number, network: number, out: Float32Array, offset: number) => void): void;
  onFrame(callback: (time: number) => void): void;
  /** The brain's own group: objects added here turn and are dragged together with it. */
  object: Group;
}

export interface BrainOptions {
  /** Turn slowly all the way round instead of swaying around the side view. */
  spin?: boolean;
  /** Camera distance; larger leaves room around the brain. */
  distance?: number;
  /** Render at this multiple of the screen's pixel density (capped at 3), for crisper edges. */
  supersample?: number;
  /** The starting turn about the vertical axis: 1.25 (default) is the left side, Math.PI the front. */
  yaw?: number;
  /** A view shared with other brains (from linkedView), so they all turn and are dragged together. */
  view?: ViewState;
}

export interface ViewState {
  yaw: number;
  pitch: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
  idle: number;
  sway: number;
  frame: number;
}

/** One view for several brains: dragging any of them turns them all. */
export function linkedView(yaw = 1.25): ViewState {
  return { yaw, pitch: 0.22, dragging: false, lastX: 0, lastY: 0, idle: 0, sway: 0, frame: 0 };
}

/** A brain whose networks are coloured by their activity in one recording, at the second `time` returns. */
export async function createActivityBrain(
  canvas: HTMLCanvasElement,
  story: any,
  condition: Condition,
  time: (now: number) => number,
  options: BrainOptions = {},
): Promise<void> {
  const view = await createBrainView(canvas, options);
  const activity: number[][] = story.runs[condition].network_activity;
  const colors = story.networks.map(() => [0, 0, 0]);
  view.onFrame((now) => {
    const second = time(now);
    story.networks.forEach((network: any, index: number) => activityColor(network.key, sample(activity[index], second), colors[index]));
    view.setNetworkColors(colors, isDark() ? [0.3, 0.33, 0.28] : [0.86, 0.83, 0.73]);
  });
}

interface Hemisphere {
  shape: BufferGeometry;
  positions: Float32Array;
  networks: Int8Array;
  /** How much each vertex belongs to its network's border, from 0 (inside) to 1 (on it). */
  borders: Float32Array;
}

let mesh: Promise<Hemisphere[]> | undefined;

/** The cortex's two hemispheres, built once: every brain on the page shares their shape. */
function loadMesh(): Promise<Hemisphere[]> {
  mesh ??= Promise.all([loadJson('brain.json'), loadBinary('brain_mesh.bin')]).then(([meta, buffer]) =>
    meta.hemispheres.map((hemisphere: any) => {
      const raw = new Int16Array(buffer, hemisphere.position_offset, hemisphere.vertices * 3);
      const positions = new Float32Array(hemisphere.vertices * 3);
      for (let v = 0; v < hemisphere.vertices; v++) {
        // fsLR: x left-right, y back-front, z down-up. three.js: y up.
        positions[v * 3] = raw[v * 3] * meta.position_scale;
        positions[v * 3 + 1] = raw[v * 3 + 2] * meta.position_scale;
        positions[v * 3 + 2] = -raw[v * 3 + 1] * meta.position_scale;
      }
      const faces = new Uint16Array(buffer, hemisphere.face_offset, hemisphere.faces * 3);
      const shape = new BufferGeometry();
      shape.setAttribute('position', new BufferAttribute(positions, 3));
      shape.setIndex(new BufferAttribute(new Uint16Array(faces), 1));
      shape.computeVertexNormals();
      const networks = new Int8Array(buffer, hemisphere.network_offset, hemisphere.vertices);
      // A vertex is on a border when one of its triangles reaches into another network.
      const onBorder = new Uint8Array(hemisphere.vertices);
      for (let f = 0; f < faces.length; f += 3) {
        const [a, b, c] = [faces[f], faces[f + 1], faces[f + 2]];
        if (networks[a] === networks[b] && networks[b] === networks[c]) continue;
        onBorder[a] = onBorder[b] = onBorder[c] = 1;
      }
      // Averaged with the neighbouring vertices, so the border is even and fades inwards.
      const borders = new Float32Array(hemisphere.vertices);
      const count = new Uint16Array(hemisphere.vertices);
      for (let f = 0; f < faces.length; f += 3) {
        for (let i = 0; i < 3; i++) {
          const v = faces[f + i];
          borders[v] += onBorder[faces[f + ((i + 1) % 3)]] + onBorder[faces[f + ((i + 2) % 3)]];
          count[v] += 2;
        }
      }
      for (let v = 0; v < borders.length; v++) {
        borders[v] = Math.min(1, ((onBorder[v] + borders[v] / (count[v] || 1)) / 2) * 1.6);
      }
      return { shape, positions, networks, borders };
    }),
  );
  return mesh;
}

export async function createBrainView(canvas: HTMLCanvasElement, options: BrainOptions = {}): Promise<BrainView> {
  const pixelRatio = Math.min((window.devicePixelRatio || 1) * (options.supersample ?? 1), options.supersample ? 3 : 2);
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 20);
  // From 4.1, the whole brain stays in view however it is turned.
  const distance = options.distance ?? 4.1;

  scene.add(new AmbientLight(0xffffff, 0.95));
  const key = new DirectionalLight(0xffffff, 1.9);
  key.position.set(-2, 2.5, 3);
  scene.add(key);
  const fill = new DirectionalLight(0xffffff, 0.6);
  fill.position.set(2.5, -1, 2);
  scene.add(fill);

  const brain = new Group();
  scene.add(brain);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });
  // The shape is shared; the colours are this brain's own.
  const hemispheres = (await loadMesh()).map(({ shape, positions, networks, borders }) => {
    const colors = new Float32Array(networks.length * 3).fill(0.8);
    const attribute = new BufferAttribute(colors, 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', shape.getAttribute('position'));
    geometry.setAttribute('normal', shape.getAttribute('normal'));
    geometry.setIndex(shape.getIndex());
    geometry.setAttribute('color', attribute);
    brain.add(new Mesh(geometry, material));
    return { positions, networks, borders, colors, attribute };
  });

  // The left hemisphere from the side (front to the left), slightly from above. It sways
  // gently around this view unless dragged.
  const view = options.view ?? linkedView(options.yaw);
  canvas.addEventListener('pointerdown', (event) => {
    view.dragging = true;
    view.lastX = event.clientX;
    view.lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!view.dragging) return;
    view.yaw += (event.clientX - view.lastX) * 0.008;
    view.pitch = Math.max(-1.2, Math.min(1.2, view.pitch + (event.clientY - view.lastY) * 0.008));
    view.lastX = event.clientX;
    view.lastY = event.clientY;
  });
  const release = () => {
    view.dragging = false;
    view.idle = performance.now();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const callbacks: ((time: number) => void)[] = [];
  let lastTime = 0;
  animateWhileVisible(canvas, (time) => {
    callbacks.forEach((callback) => callback(time));
    const elapsed = lastTime ? (time - lastTime) / 1000 : 0;
    lastTime = time;
    // A shared view sways once per frame, however many brains draw it.
    if (time !== view.frame && !view.dragging && !reducedMotion() && time - view.idle > 2500) {
      view.sway += elapsed * (options.spin ? 0.18 : 0.35);
    }
    view.frame = time;
    const turn = options.spin ? view.sway : Math.sin(view.sway) * 0.45;
    brain.rotation.set(view.pitch, view.yaw + turn, 0, 'XYZ');
    // In a canvas taller than wide, step back so the brain still fits across it.
    camera.position.z = distance / Math.min(1, canvas.clientWidth / canvas.clientHeight || 1);
    renderView(canvas, scene, camera, pixelRatio);
  });

  return {
    setNetworkColors(colors, wall, outlines) {
      for (const hemisphere of hemispheres) {
        const { networks, borders, colors: out } = hemisphere;
        for (let v = 0; v < networks.length; v++) {
          const color = networks[v] < 0 ? wall : colors[networks[v]];
          const edge = outlines && networks[v] >= 0 ? outlines[networks[v]] : color;
          const mix = borders[v];
          for (let i = 0; i < 3; i++) out[v * 3 + i] = color[i] + (edge[i] - color[i]) * mix;
        }
        hemisphere.attribute.needsUpdate = true;
      }
    },
    setVertexColors(paint) {
      for (const { positions, networks, colors, attribute } of hemispheres) {
        for (let v = 0; v < networks.length; v++) {
          paint(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2], networks[v], colors, v * 3);
        }
        attribute.needsUpdate = true;
      }
    },
    onFrame(callback) {
      callbacks.push(callback);
    },
    object: brain,
  };
}
