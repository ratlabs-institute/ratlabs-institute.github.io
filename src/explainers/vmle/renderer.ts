// One WebGL renderer for every 3D view on a page. Browsers allow only a few WebGL contexts
// at a time (Chrome on Android allows 8), so each view is drawn here and then copied onto
// its own canvas.

import { Points, WebGLRenderer, type PerspectiveCamera, type PointsMaterial, type Scene } from 'three';
import { fitCanvas } from './shared';

let renderer: WebGLRenderer | null | undefined;

/** Draws the scene onto the canvas, fitted to the canvas's box; false where WebGL is missing. */
export function renderView(canvas: HTMLCanvasElement, scene: Scene, camera: PerspectiveCamera, pixelRatio?: number): boolean {
  if (renderer === undefined) {
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      renderer = null; // the 3D views stay empty, and the rest of the page still works
    }
  }
  const { width, height } = fitCanvas(canvas, pixelRatio);
  if (!renderer || !width || !height) return false;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  // The shared drawing buffer only grows, so views of different sizes don't keep resizing it.
  const buffer = renderer.domElement;
  if (buffer.width < canvas.width || buffer.height < canvas.height) {
    renderer.setSize(Math.max(buffer.width, canvas.width), Math.max(buffer.height, canvas.height), false);
  }
  // three.js sizes points by the height of its whole buffer: rescale them to this view's.
  const scale = canvas.height / buffer.height;
  scene.traverse((object) => {
    if (!(object instanceof Points)) return;
    const material = object.material as PointsMaterial;
    material.size = (object.userData.size ??= material.size) * scale;
  });
  renderer.setViewport(0, 0, canvas.width, canvas.height);
  renderer.setScissor(0, 0, canvas.width, canvas.height);
  renderer.setScissorTest(true);
  renderer.render(scene, camera);
  // The view was drawn in the buffer's bottom-left corner.
  const context = canvas.getContext('2d')!;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(buffer, 0, buffer.height - canvas.height, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  return true;
}
