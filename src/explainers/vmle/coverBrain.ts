// A project cover: the 3D cortex turning slowly, with waves of colour rolling across it,
// circled by three tilted orbits like the RatLabs atom. The orbits stand for the cycles the
// project finds in brain activity: each is a ring in 3D with a particle going round it. They
// are part of the brain object, so they turn and are dragged together with it. Each network gets its own timing offset in the colour waves,
// a nod to phase organisation. The palette follows the BrainSpace artwork (viridis).

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { createBrainView } from './brain';
import { reducedMotion } from './shared';

// Viridis stops in sRGB, converted to the linear colours three.js expects for vertex colours.
const PALETTE = [
  [0.267, 0.005, 0.329],
  [0.231, 0.322, 0.545],
  [0.129, 0.569, 0.549],
  [0.369, 0.788, 0.384],
  [0.992, 0.906, 0.145],
].map((stop) => stop.map((c) => c ** 2.2));

function palette(t: number, out: Float32Array, offset: number): void {
  const x = Math.max(0, Math.min(0.9999, t)) * (PALETTE.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  for (let c = 0; c < 3; c++) out[offset + c] = PALETTE[i][c] + (PALETTE[i + 1][c] - PALETTE[i][c]) * f;
}

// Three equal ellipses, each in its own plane facing a different direction in 3D (roughly
// along the three axes, tipped a little), so the set looks like an atom from every side.
// Each is its own cycle with its own speed and colour (a stop of the palette, in sRGB). The
// brain reaches about 1.04 from its centre, so the shorter radius stays above that: no orbit
// cuts it.
const RADIUS: [number, number] = [2.05, 1.15];
const ORBITS = [
  { normal: [1, 0.3, 0.15], tilt: 0.35, speed: 0.55, offset: 0, color: [0.992, 0.906, 0.145] },
  { normal: [0.2, 1, -0.3], tilt: -0.6, speed: 0.47, offset: 2.1, color: [0.369, 0.788, 0.384] },
  { normal: [-0.3, 0.15, 1], tilt: 1.1, speed: 0.4, offset: 4.2, color: [0.129, 0.569, 0.549] },
].map((orbit) => ({ ...orbit, radius: RADIUS }));
const TRAIL = 70; // points per particle trail

/** A soft round dot, for the trails. */
function dotTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

function createOrbits(): { group: Group; update: (seconds: number) => void; recolor: () => void } {
  const group = new Group();
  const texture = dotTexture();
  const parts: {
    orbit: (typeof ORBITS)[number];
    ring: Group;
    tube: MeshStandardMaterial;
    bead: Mesh;
    beadMaterial: MeshStandardMaterial;
    trail: Float32Array;
    trailGeometry: BufferGeometry;
    trailColor: BufferAttribute;
  }[] = [];

  for (const orbit of ORBITS) {
    const [rx, ry] = orbit.radius;
    const ring = new Group();
    // Face the ring's plane along its normal, then turn the ellipse within that plane.
    ring.lookAt(new Vector3(...(orbit.normal as [number, number, number])));
    ring.rotateZ(orbit.tilt);

    // The orbit itself, a thin lit tube, so it has depth and catches the light.
    const points: Vector3[] = [];
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      points.push(new Vector3(Math.cos(a) * rx, Math.sin(a) * ry, 0));
    }
    const tube = new MeshStandardMaterial({ roughness: 0.4, metalness: 0.1, transparent: true, opacity: 0.55 });
    ring.add(new Mesh(new TubeGeometry(new CatmullRomCurve3(points, true), 480, 0.011, 12, true), tube));

    // The particle: a small glowing sphere, with a fading trail behind it.
    const beadMaterial = new MeshStandardMaterial({ roughness: 0.3, metalness: 0 });
    const bead = new Mesh(new SphereGeometry(0.06, 40, 28), beadMaterial);
    ring.add(bead);
    const trail = new Float32Array(TRAIL * 3);
    const trailGeometry = new BufferGeometry();
    trailGeometry.setAttribute('position', new BufferAttribute(trail, 3));
    const trailColor = new BufferAttribute(new Float32Array(TRAIL * 4), 4);
    trailGeometry.setAttribute('color', trailColor);
    ring.add(
      new Points(
        trailGeometry,
        new PointsMaterial({ size: 0.11, map: texture, vertexColors: true, transparent: true, depthWrite: false }),
      ),
    );
    group.add(ring);
    parts.push({ orbit, ring, tube, bead, beadMaterial, trail, trailGeometry, trailColor });
  }

  // On light pages the colours are darkened so they hold against the cream background.
  const recolor = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    for (const part of parts) {
      const color = new Color().setRGB(...(part.orbit.color.map((c) => (dark ? c : c * 0.55)) as [number, number, number]));
      color.convertSRGBToLinear();
      part.tube.color.copy(color);
      part.beadMaterial.color.copy(color);
      part.beadMaterial.emissive.copy(color).multiplyScalar(dark ? 0.6 : 0.25);
      for (let i = 0; i < TRAIL; i++) part.trailColor.setXYZW(i, color.r, color.g, color.b, 0.8 * (1 - i / TRAIL) ** 2.2);
      part.trailColor.needsUpdate = true;
    }
  };

  const update = (seconds: number) => {
    for (const part of parts) {
      const [rx, ry] = part.orbit.radius;
      const head = part.orbit.offset + seconds * part.orbit.speed;
      part.bead.position.set(Math.cos(head) * rx, Math.sin(head) * ry, 0);
      for (let i = 0; i < TRAIL; i++) {
        const a = head - Math.sign(part.orbit.speed) * i * 0.016;
        part.trail[i * 3] = Math.cos(a) * rx;
        part.trail[i * 3 + 1] = Math.sin(a) * ry;
        part.trail[i * 3 + 2] = 0;
      }
      part.trailGeometry.attributes.position.needsUpdate = true;
    }
  };

  recolor();
  return { group, update, recolor };
}

export async function createCoverBrain(canvas: HTMLCanvasElement): Promise<void> {
  // Start from the front, with both halves in view.
  const view = await createBrainView(canvas, { spin: true, distance: 8.3, supersample: 2, yaw: Math.PI });
  const orbits = createOrbits();
  // Turn the orbits relative to the brain so that, seen from the front, they show the same
  // spread of directions as they do from about 1.7 rad round (the side view they were tuned on).
  orbits.group.rotation.y = 1.7 - Math.PI;
  view.object.add(orbits.group);
  new MutationObserver(orbits.recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // A fixed timing offset per network, spread round the cycle; the medial wall joins in too.
  const networkPhase = [0, 0.9, 1.7, 2.6, 3.4, 4.3, 5.1, 5.8];
  const paint = (seconds: number) => {
    view.setVertexColors((x, y, z, network, out, offset) => {
      const shift = network >= 0 ? networkPhase[network] * 0.3 : 0;
      // Two travelling waves, front to back and bottom to top, shifted by the network's phase.
      const wave =
        0.6 * Math.sin(z * 2.4 - seconds * 0.9 + shift) +
        0.4 * Math.sin(y * 3.1 + x * 0.8 - seconds * 0.55 + shift * 0.5);
      palette(0.5 + 0.7 * wave, out, offset);
    });
  };
  if (reducedMotion()) {
    paint(0);
    orbits.update(0);
    return;
  }
  view.onFrame((time) => {
    paint(time / 1000);
    orbits.update(time / 1000);
  });
}
