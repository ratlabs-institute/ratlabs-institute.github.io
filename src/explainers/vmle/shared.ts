// Shared pieces of the vMLE explainer: colours, data loading and the common timeline.

export const BASE = '/explainers/vmle/';

// Network colours: sensory/attention in blues and teals, control and limbic in purples,
// default mode in red, as on the poster.
export const NETWORK_COLORS: Record<string, string> = {
  Vis: '#3d6db4',
  SomMot: '#5b9bd5',
  DorsAttn: '#2b8a8a',
  SalVentAttn: '#46a98f',
  Limbic: '#b28ad6',
  Cont: '#8749c2',
  Default: '#c43a3a',
  Subcortex: '#8d8a72',
};

export const GROUP_COLORS = ['#3a6fb5', '#8a4fc4', '#c23b3b'];
export const ACCENT = '#c2185b';
export const MODE_COLOR = '#2a8c86';
/** Rest and movie, wherever the two conditions are compared. */
export const REST_COLOR = '#3d74b0';
export const MOVIE_COLOR = '#d08a2e';

export type Condition = 'rest' | 'movie';

export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function isDark(): boolean {
  return document.documentElement.dataset.theme === 'dark';
}

export function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Blue - neutral - red colour for a z-scored activity value. */
export function activityColor(value: number, out: number[] = [0, 0, 0]): number[] {
  // One neutral scale, from pale (less active) to ink (more active), so it never reads as a
  // network colour. Reversed in dark mode, where the more active parts light up.
  const a = (Math.max(-1, Math.min(1, value / 0.9)) + 1) / 2;
  const low = isDark() ? [0.22, 0.26, 0.2] : [0.96, 0.93, 0.84];
  const high = isDark() ? [1, 0.94, 0.68] : [0.1, 0.13, 0.09];
  out[0] = low[0] + (high[0] - low[0]) * a;
  out[1] = low[1] + (high[1] - low[1]) * a;
  out[2] = low[2] + (high[2] - low[2]) * a;
  return out;
}

export function hexToRgb(hex: string): number[] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

const cache = new Map<string, Promise<any>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) cache.set(key, load());
  return cache.get(key)!;
}

export const loadJson = (name: string) => once(name, () => fetch(BASE + name).then((r) => r.json()));
export const loadBinary = (name: string) => once(name, () => fetch(BASE + name).then((r) => r.arrayBuffer()));

/** The timepoint-similarity matrix S in [-1, 1], from its 8-bit image. */
export const loadSimilarity = (condition: Condition) =>
  once(`similarity-${condition}`, async () => {
    const image = new Image();
    image.src = `${BASE}similarity_${condition}.png`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const values = new Float32Array(image.width * image.height);
    for (let i = 0; i < values.length; i++) values[i] = (pixels[i * 4] / 255) * 2 - 1;
    return { size: image.width, values };
  });

/** Calls draw() every frame while the element is on screen. */
export function animateWhileVisible(element: Element, draw: (time: number) => void): void {
  let visible = false;
  let frame = 0;
  const loop = (time: number) => {
    draw(time);
    frame = visible ? requestAnimationFrame(loop) : 0;
  };
  new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible && !frame) frame = requestAnimationFrame(loop);
  }, { rootMargin: '100px' }).observe(element);
}

/** Size a canvas to its CSS box at device resolution; returns the CSS size. */
export function fitCanvas(canvas: HTMLCanvasElement): { width: number; height: number; ratio: number } {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  return { width, height, ratio };
}

// The shared timeline: sections 1 to 4 show the same moment of the same recording.
type Listener = () => void;

export const timeline = {
  time: 100,
  length: 800,
  playing: !reducedMotion(),
  condition: 'rest' as Condition,
  speed: 6, // timepoints (seconds of recording) per second of animation
  listeners: new Set<Listener>(),
  last: 0,
  set(values: Partial<{ time: number; playing: boolean; condition: Condition }>) {
    Object.assign(this, values);
    this.listeners.forEach((listener) => listener());
  },
  subscribe(listener: Listener) {
    this.listeners.add(listener);
    listener();
  },
  /** Advance with the wall clock; called by every animated figure, advances once per frame. */
  tick(now: number) {
    if (this.last && this.playing) {
      const elapsed = Math.min((now - this.last) / 1000, 0.1);
      if (elapsed > 0) {
        this.time = (this.time + elapsed * this.speed) % (this.length - 1);
        this.listeners.forEach((listener) => listener());
      }
    }
    this.last = now;
  },
};

/** Linear interpolation into a series at a fractional index. */
export function sample(series: number[], time: number): number {
  const i = Math.floor(time);
  const f = time - i;
  const a = series[i] ?? 0;
  const b = series[Math.min(i + 1, series.length - 1)] ?? a;
  return a + (b - a) * f;
}

