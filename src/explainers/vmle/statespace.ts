// Section 2: three network-group signals become one point moving in a 3D state space,
// whose moments together fill a shape: the state space, drawn from the density of all of
// this person's moments. Rest and movie are shown side by side, turning together.

import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import {
  ACCENT,
  GROUP_COLORS,
  animateWhileVisible,
  cssVar,
  fitCanvas,
  reducedMotion,
  sample,
  timeline,
  type Condition,
} from './shared';

type Layer = 'point' | 'path' | 'cloud' | 'space';

const BOX = 3.5; // the box spans -BOX..BOX in world units; the data are scaled to fit it
const BEADS = 50; // tail beads, half a second apart: the last 25 seconds

export function createStateSpace(root: HTMLElement, story: any, labels: string[]): void {
  const layerButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-layer]')];
  // Independent layers, each switched on and off by its own button.
  const visibleLayers: Record<Layer, boolean> = { point: true, path: false, cloud: false, space: false };
  const fade: Record<Layer, number> = { point: 1, path: 0, cloud: 0, space: 0 };

  layerButtons.forEach((button) => {
    const layer = button.dataset.layer as Layer;
    button.setAttribute('aria-pressed', String(visibleLayers[layer]));
    button.addEventListener('click', () => {
      visibleLayers[layer] = !visibleLayers[layer];
      button.setAttribute('aria-pressed', String(visibleLayers[layer]));
    });
  });

  // Data to world: one scale for both recordings, so their state spaces can be compared.
  // Data axes: x = sensory/attention, y (up) = default mode, z = control & limbic.
  const toWorld = (a: number, b: number, c: number, out = new Vector3()) => out.set(a, c, b);
  const shown: number[][][] = [story.runs.rest.axes, story.runs.movie.axes];
  const dataMax = Math.max(...shown.flat().map((series) => Math.max(...series.map(Math.abs))));
  // The state-space surface reaches a little beyond the points: include it too.
  const shapeMax = Math.max(
    ...Object.values(story.runs).map((run: any) => {
      const { size, extent, level, values } = run.density;
      const grid = new Uint16Array(Uint8Array.from(atob(values), (c) => c.charCodeAt(0)).buffer);
      let furthest = 0;
      for (let i = 0; i < grid.length; i++) {
        if (grid[i] <= level) continue;
        const cells = [i % size, Math.floor(i / size) % size, Math.floor(i / (size * size))];
        for (const cell of cells) furthest = Math.max(furthest, Math.abs(-extent + ((cell + 1) * 2 * extent) / size));
      }
      return furthest;
    }),
  );
  const k = BOX / (Math.max(dataMax, shapeMax) * 1.04);
  // Each signal's largest swing in either recording, so that no trace leaves its row and
  // rest and movie stay on the same scale.
  const peaks = [0, 1, 2].map((row) => Math.max(...shown.map((axes) => Math.max(...axes[row].map(Math.abs)))));
  const fromData = (a: number, b: number, c: number, out = new Vector3()) => toWorld(a * k, b * k, c * k, out);

  // Rotation, shared by both views: slow automatic turn, or dragged on either.
  const view = { yaw: 0.65, pitch: 0.3, dragging: false, x: 0, y: 0, idle: 0 };

  const views = [...root.querySelectorAll<HTMLElement>('[data-space-view]')].map((wrap) =>
    createView(wrap, wrap.dataset.spaceView as Condition),
  );

  let last = 0;
  animateWhileVisible(root, (now) => {
    timeline.tick(now);
    const elapsed = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    if (!view.dragging && now - view.idle > 2500 && !reducedMotion()) view.yaw += elapsed * 0.13;
    for (const layer of Object.keys(fade) as Layer[]) {
      fade[layer] += ((visibleLayers[layer] ? 1 : 0) - fade[layer]) * Math.min(1, elapsed * 3.5);
    }
    views.forEach((draw) => draw());
  });

  function createView(wrap: HTMLElement, condition: Condition) {
    const canvas = wrap.querySelector<HTMLCanvasElement>('[data-space]')!;
    const traces = wrap.querySelector<HTMLCanvasElement>('[data-traces]')!;
    const overlay = wrap.querySelector<HTMLElement>('[data-space-labels]')!;
    const run = story.runs[condition];
    const axes: number[][] = run.axes;

    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new Scene();
    const camera = new PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0, 22.5);
    scene.add(new AmbientLight(0xffffff, 1.1));
    const light = new DirectionalLight(0xffffff, 1.6);
    light.position.set(-4, 6, 8);
    scene.add(light);
    const world = new Group();
    scene.add(world);

    // The box, and the three coloured axes along its edges from one corner.
    const boxEdges: number[] = [];
    for (const p of [-BOX, BOX]) for (const q of [-BOX, BOX]) {
      boxEdges.push(-BOX, p, q, BOX, p, q, p, -BOX, q, p, BOX, q, p, q, -BOX, p, q, BOX);
    }
    const boxGeometry = new BufferGeometry();
    boxGeometry.setAttribute('position', new BufferAttribute(new Float32Array(boxEdges), 3));
    const boxMaterial = new LineBasicMaterial({ transparent: true, opacity: 0.18 });
    world.add(new LineSegments(boxGeometry, boxMaterial));
    const origin = toWorld(-BOX, -BOX, -BOX);
    // In data order: sensory/attention, control & limbic, default mode.
    const axisEnds = [toWorld(BOX, -BOX, -BOX), toWorld(-BOX, BOX, -BOX), toWorld(-BOX, -BOX, BOX)];
    axisEnds.forEach((end, index) => {
      const geometry = new BufferGeometry().setFromPoints([origin, end]);
      world.add(new LineSegments(geometry, new LineBasicMaterial({ color: GROUP_COLORS[index] })));
    });

    // Every moment of the recording, and the state space: a smoothed surface around all of them.
    const v = new Vector3();
    const positions = new Float32Array(axes[0].length * 3);
    for (let i = 0; i < axes[0].length; i++) {
      fromData(axes[0][i], axes[1][i], axes[2][i], v);
      positions.set([v.x, v.y, v.z], i * 3);
    }
    const cloudGeometry = new BufferGeometry();
    cloudGeometry.setAttribute('position', new BufferAttribute(positions, 3));
    const cloudMaterial = new PointsMaterial({ color: '#2a8c86', size: 0.09, transparent: true, opacity: 0, depthWrite: false });
    const cloud = new Points(cloudGeometry, cloudMaterial);
    world.add(cloud);

    const density = run.density;
    const shapeMaterial = new MeshStandardMaterial({ color: '#2f9a93', roughness: 0.5, transparent: true, opacity: 0, depthWrite: false });
    const shape = new MarchingCubes(density.size, shapeMaterial, false, false, 80000);
    const values = new Uint16Array(Uint8Array.from(atob(density.values), (c) => c.charCodeAt(0)).buffer);
    // The grid is stored (sensory, control, default) with sensory fastest; MarchingCubes
    // reads world (x, y, z) = (sensory, default, control) with x fastest.
    const n = density.size;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) {
      shape.field[a + c * n + b * n * n] = values[a + b * n + c * n * n];
    }
    shape.isolation = density.level;
    shape.update();
    shape.scale.setScalar(density.extent * k);
    world.add(shape);

    // The whole recording's path, shown in "Its path".
    const pathMaterial = new LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0 });
    const path = new Line(new BufferGeometry().setFromPoints(axes[0].map((_, i) => fromData(axes[0][i], axes[1][i], axes[2][i]))), pathMaterial);
    world.add(path);

    // The current moment, and a short comet tail of beads that shrink with age.
    const point = new Mesh(new SphereGeometry(0.17, 24, 16), new MeshStandardMaterial({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 0.3 }));
    world.add(point);
    const tail = new InstancedMesh(new SphereGeometry(0.075, 10, 8), new MeshStandardMaterial({ color: ACCENT }), BEADS);
    tail.frustumCulled = false;
    world.add(tail);
    const matrix = new Matrix4();

    // Labels: HTML laid over the canvas at projected positions.
    const makeLabel = (text: string, color: string, className = '') => {
      const element = document.createElement('span');
      element.className = `space-label ${className}`;
      element.textContent = text;
      element.style.color = color;
      overlay.append(element);
      return element;
    };
    const axisLabels = labels.map((label, index) => makeLabel(label, GROUP_COLORS[index]));
    const pointLabel = makeLabel('x(t)', ACCENT, 'space-label--point');
    const projected = new Vector3();
    const labelAt = new Vector3();
    const place = (element: HTMLElement, position: Vector3, width: number, height: number, dx = 0, dy = 0) => {
      projected.copy(position).applyMatrix4(world.matrixWorld).project(camera);
      // Kept inside the canvas, so a label never gets cut off at the edge.
      const halfWidth = element.offsetWidth / 2 + 4;
      const halfHeight = element.offsetHeight / 2 + 4;
      const x = Math.min(width - halfWidth, Math.max(halfWidth, ((projected.x + 1) / 2) * width + dx));
      const y = Math.min(height - halfHeight, Math.max(halfHeight, ((1 - projected.y) / 2) * height + dy));
      element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    };

    canvas.addEventListener('pointerdown', (event) => {
      view.dragging = true;
      view.x = event.clientX;
      view.y = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!view.dragging) return;
      view.yaw += (event.clientX - view.x) * 0.008;
      view.pitch = Math.max(-1.2, Math.min(1.2, view.pitch + (event.clientY - view.y) * 0.008));
      view.x = event.clientX;
      view.y = event.clientY;
    });
    const release = () => {
      view.dragging = false;
      view.idle = performance.now();
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    const position = new Vector3();
    return () => {
      world.rotation.set(view.pitch, view.yaw, 0, 'XYZ');
      world.updateMatrixWorld();
      cloudMaterial.opacity = 0.6 * fade.cloud;
      shapeMaterial.opacity = 0.35 * fade.space;
      cloud.visible = fade.cloud > 0.01;
      shape.visible = fade.space > 0.01;

      const t = timeline.time;
      fromData(sample(axes[0], t), sample(axes[1], t), sample(axes[2], t), position);
      point.position.copy(position);
      point.visible = fade.point > 0.01;
      point.scale.setScalar(Math.max(0.001, fade.point));
      pointLabel.style.opacity = String(fade.point);

      // "One moment" is the point with a short tail of where it has just been; "Its path"
      // is the whole recording's path.
      pathMaterial.opacity = 0.35 * fade.path;
      path.visible = fade.path > 0.01;
      tail.visible = fade.point > 0.01;
      for (let i = 0; i < BEADS; i++) {
        const time = Math.max(0, t - i * 0.5);
        fromData(sample(axes[0], time), sample(axes[1], time), sample(axes[2], time), v);
        const s = fade.point * Math.max(0.15, 1 - i / BEADS);
        matrix.makeScale(s, s, s).setPosition(v);
        tail.setMatrixAt(i, matrix);
      }
      tail.instanceMatrix.needsUpdate = true;
      boxMaterial.color = new Color(cssVar('--text'));

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const ratio = renderer.getPixelRatio();
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
      renderer.render(scene, camera);
      // Each label just past the end of its axis, clear of the box edges.
      axisEnds.forEach((end, index) => place(axisLabels[index], labelAt.copy(end).sub(origin).multiplyScalar(1.12).add(origin), width, height));
      place(pointLabel, position, width, height, 22, -16);
      drawTraces(traces, axes);
    };
  }

  /** The three group signals of one recording, with a line marking the present moment. */
  function drawTraces(traces: HTMLCanvasElement, axes: number[][]) {
    const { width, height, ratio } = fitCanvas(traces);
    const context = traces.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const span = 120;
    const now = timeline.time;
    const start = now - span * 0.75;
    const pad = 6;
    const plotWidth = width - 2 * pad;
    const rowHeight = height / 3;
    const marker = pad + 0.75 * plotWidth;
    context.strokeStyle = cssVar('--muted');
    context.globalAlpha = 0.5;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(marker, 0);
    context.lineTo(marker, height);
    context.stroke();
    context.globalAlpha = 1;
    axes.forEach((series, row) => {
      const middle = rowHeight * (row + 0.5);
      const gain = Math.min(rowHeight * 0.2, (rowHeight / 2 - 4) / peaks[row]);
      context.strokeStyle = GROUP_COLORS[row];
      context.lineWidth = 1.6;
      context.beginPath();
      let started = false;
      for (let i = 0; i <= span; i++) {
        const time = start + i;
        if (time < 0 || time > series.length - 1) continue;
        const x = pad + (i / span) * plotWidth;
        const y = middle - sample(series, time) * gain;
        if (!started) {
          context.moveTo(x, y);
          started = true;
        } else context.lineTo(x, y);
      }
      context.stroke();
      context.fillStyle = GROUP_COLORS[row];
      context.beginPath();
      context.arc(marker, middle - sample(series, now) * gain, 3.5, 0, Math.PI * 2);
      context.fill();
    });
  }
}
