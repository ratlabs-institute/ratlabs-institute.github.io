// Section 4: the bandwidth (kappa) explorer. Slide kappa; watch the affinity between
// moments widen and the brain's modes click into clean rotations, one by one.

import {
  ACCENT,
  MODE_COLOR,
  animateWhileVisible,
  cssVar,
  fitCanvas,
  isDark,
  loadBinary,
  loadJson,
  loadSimilarity,
  reducedMotion,
  type Condition,
} from './shared';

interface Text {
  mode: string;
  found: string;
  notFound: string;
  order: (n: number) => string;
  orderShort: string;
  captions: string[];
  time: string;
}

export async function createKappaExplorer(root: HTMLElement, text: Text): Promise<void> {
  const data = await loadJson('kappa_explorer.json');
  const slider = root.querySelector<HTMLInputElement>('[data-kappa]')!;
  const kappaLabel = root.querySelector<HTMLElement>('[data-kappa-value]')!;
  const orderLabel = root.querySelector<HTMLElement>('[data-order]')!;
  const caption = root.querySelector<HTMLElement>('[data-kappa-caption]')!;
  const matrixCanvas = root.querySelector<HTMLCanvasElement>('[data-matrix]')!;
  const stripCanvas = root.querySelector<HTMLCanvasElement>('[data-strip]')!;
  const stack = root.querySelector<HTMLCanvasElement>('[data-stack]')!;
  const conditionButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-kappa-condition]')];

  let condition: Condition = 'rest';
  const trajectories: Record<string, { values: Int16Array; meta: any }> = {};
  const loadTrajectories = async (which: Condition) => {
    if (!trajectories[which]) {
      const meta = data.runs[which].trajectories;
      trajectories[which] = { values: new Int16Array(await loadBinary(meta.file)), meta };
    }
    return trajectories[which];
  };
  await loadTrajectories('rest');
  loadTrajectories('movie');

  const kappas: number[] = data.runs.rest.trajectories.kappas;
  slider.min = '0';
  slider.max = String(kappas.length - 1);
  slider.step = '1';
  slider.value = String(kappas.indexOf(0.06) >= 0 ? kappas.indexOf(0.06) : 2);

  const state = { index: Number(slider.value), time: 0, matrixKey: '' };
  const sweepIndex = (kappa: number) => Math.round(kappa * 100) - 1;

  const update = () => {
    state.index = Number(slider.value);
    const kappa = kappas[state.index];
    kappaLabel.textContent = kappa.toFixed(2);
    const order = data.runs[condition].sweep.order[sweepIndex(kappa)];
    orderLabel.textContent = text.order(order);
    caption.textContent = text.captions[order === 0 ? 0 : order < 3 ? 1 : order < 6 ? 2 : 3];
    slider.setAttribute('aria-valuetext', `kappa ${kappa.toFixed(2)}, ${text.order(order)}`);
  };
  slider.addEventListener('input', update);
  conditionButtons.forEach((button) =>
    button.addEventListener('click', async () => {
      condition = button.dataset.kappaCondition as Condition;
      conditionButtons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      await loadTrajectories(condition);
      state.matrixKey = '';
      update();
    }),
  );
  update();

  // The affinity matrix: how strongly each moment counts as a neighbour of every other.
  const drawMatrix = async () => {
    const kappa = kappas[state.index];
    const key = `${condition}-${kappa}-${isDark()}`;
    if (key === state.matrixKey) return;
    state.matrixKey = key;
    const { size, values } = await loadSimilarity(condition);
    // Show affinities relative to the strongest links between different moments, so the
    // pattern stays visible at every kappa (the diagonal, each moment with itself, is 1).
    const offDiagonal: number[] = [];
    for (let r = 0; r < size; r += 3) for (let c = r + 2; c < size; c += 3) offDiagonal.push(Math.exp((values[r * size + c] - 1) / kappa));
    offDiagonal.sort((a, b) => a - b);
    const top = offDiagonal[Math.floor(offDiagonal.length * 0.995)] || 1;
    const image = new ImageData(size, size);
    const low = isDark() ? [43, 53, 41] : [251, 241, 207];
    const high = isDark() ? [255, 239, 174] : [31, 92, 88];
    for (let i = 0; i < values.length; i++) {
      const affinity = Math.exp((values[i] - 1) / kappa);
      const a = Math.min(1, affinity / top);
      image.data[i * 4] = low[0] + (high[0] - low[0]) * a;
      image.data[i * 4 + 1] = low[1] + (high[1] - low[1]) * a;
      image.data[i * 4 + 2] = low[2] + (high[2] - low[2]) * a;
      image.data[i * 4 + 3] = 255;
    }
    const buffer = document.createElement('canvas');
    buffer.width = size;
    buffer.height = size;
    buffer.getContext('2d')!.putImageData(image, 0, 0);
    const { width, height, ratio } = fitCanvas(matrixCanvas);
    const context = matrixCanvas.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.imageSmoothingEnabled = true;
    context.clearRect(0, 0, width, height);
    // Both axes are time through the recording (about 13 minutes), so leave room for labels.
    const left = 18;
    const bottom = 20;
    const side = Math.min(width - left, height - bottom);
    const x0 = left + (width - left - side) / 2;
    const y0 = (height - bottom - side) / 2;
    context.drawImage(buffer, x0, y0, side, side);
    context.fillStyle = cssVar('--muted');
    context.font = '600 11px Inter, system-ui, sans-serif';
    context.textBaseline = 'top';
    context.textAlign = 'left';
    context.fillText('0', x0, y0 + side + 5);
    context.textAlign = 'center';
    context.fillText(`${text.time} →`, x0 + side / 2, y0 + side + 5);
    context.textAlign = 'right';
    context.fillText('13 min', x0 + side, y0 + side + 5);
    context.save();
    context.translate(x0 - 5, y0 + side / 2);
    context.rotate(-Math.PI / 2);
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    context.fillText(`← ${text.time}`, 0, 0);
    context.restore();
  };

  // Order against kappa for this recording, with the current kappa marked.
  const drawStrip = () => {
    const { width, height, ratio } = fitCanvas(stripCanvas);
    const context = stripCanvas.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const order: number[] = data.runs[condition].sweep.order;
    const maxKappa = kappas[kappas.length - 1];
    const count = Math.round(maxKappa * 100);
    const x = (k: number) => 22 + (k / maxKappa) * (width - 30);
    const y = (o: number) => height - 6 - (o / 6) * (height - 14);
    context.font = '600 11px Inter, system-ui, sans-serif';
    context.fillStyle = cssVar('--muted');
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    context.fillText('6', 14, y(6));
    context.fillText('0', 14, y(0));
    context.strokeStyle = cssVar('--border');
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x(0), y(0));
    context.lineTo(x(maxKappa), y(0));
    context.moveTo(x(0), y(6));
    context.lineTo(x(maxKappa), y(6));
    context.stroke();
    context.strokeStyle = MODE_COLOR;
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i < count; i++) {
      const k = (i + 1) / 100;
      if (i === 0) context.moveTo(x(k), y(order[i]));
      else {
        context.lineTo(x(k), y(order[i - 1]));
        context.lineTo(x(k), y(order[i]));
      }
    }
    context.stroke();
    const current = kappas[state.index];
    context.fillStyle = ACCENT;
    context.beginPath();
    context.arc(x(current), y(order[sweepIndex(current)]), 5, 0, Math.PI * 2);
    context.fill();
  };

  // The modes as a stack of tilted discs, as on the poster: each mode's trajectory turns on
  // its own disc, and the modes found so far are joined into one point of the brain's state.
  const drawStack = (elapsed: number) => {
    const { values, meta } = trajectories[condition] ?? trajectories.rest;
    const kappa = kappas[state.index];
    const order: number = data.runs[condition].sweep.order[sweepIndex(kappa)];
    const T = meta.timepoints;
    if (!reducedMotion()) state.time = (state.time + elapsed * 4) % T;
    const { width, height, ratio } = fitCanvas(stack);
    const context = stack.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const modes = meta.modes;
    const left = 64;
    const right = 86;
    const rx = Math.min((width - left - right) / 2, 170);
    const ry = rx * 0.3;
    const cx = left + (width - left - right) / 2;
    const gap = (height - 2 * ry - 16) / (modes - 1);
    const centre = (mode: number) => 8 + ry + mode * gap;
    const teal = MODE_COLOR;
    const ink = cssVar('--text');
    const muted = cssVar('--muted');
    const border = cssVar('--border');
    const trail = 50;

    const position = (mode: number, t: number) => {
      const scaleFactor = meta.scales[state.index][mode];
      const base = (state.index * modes + mode) * T * 2;
      const i0 = ((Math.floor(t) % T) + T) % T;
      const i1 = (i0 + 1) % T;
      const f = t - Math.floor(t);
      const re = (values[base + i0 * 2] * (1 - f) + values[base + i1 * 2] * f) * scaleFactor;
      const im = (values[base + i0 * 2 + 1] * (1 - f) + values[base + i1 * 2 + 1] * f) * scaleFactor;
      return [cx + (re / 3.3) * rx, centre(mode) - (im / 3.3) * ry];
    };

    const points: number[][] = [];
    for (let mode = 0; mode < modes; mode++) {
      const cy = centre(mode);
      const active = mode < order;
      // The disc, with a polar grid.
      context.beginPath();
      context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      context.fillStyle = active ? (isDark() ? 'rgba(47,154,147,0.28)' : 'rgba(47,154,147,0.2)') : (isDark() ? 'rgba(255,239,174,0.04)' : 'rgba(66,83,62,0.04)');
      context.fill();
      context.strokeStyle = active ? teal : border;
      context.lineWidth = active ? 1.6 : 1.2;
      context.stroke();
      context.save();
      context.beginPath();
      context.ellipse(cx, cy, rx - 1, ry - 1, 0, 0, Math.PI * 2);
      context.clip();
      context.strokeStyle = active ? teal : border;
      context.globalAlpha = active ? 0.35 : 0.6;
      context.lineWidth = 1;
      for (const r of [0.33, 0.66]) {
        context.beginPath();
        context.ellipse(cx, cy, rx * r, ry * r, 0, 0, Math.PI * 2);
        context.stroke();
      }
      for (let k = 0; k < 6; k++) {
        const angle = (k / 6) * Math.PI;
        context.beginPath();
        context.moveTo(cx - Math.cos(angle) * rx, cy - Math.sin(angle) * ry);
        context.lineTo(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry);
        context.stroke();
      }
      context.globalAlpha = 1;

      // The trajectory's recent past, fading out.
      context.strokeStyle = active ? ACCENT : muted;
      context.lineWidth = active ? 2 : 1.3;
      context.lineCap = 'round';
      let previous = position(mode, state.time - trail);
      for (let i = 1; i <= trail; i++) {
        const next = position(mode, state.time - trail + i);
        context.globalAlpha = (i / trail) * (active ? 0.95 : 0.45);
        context.beginPath();
        context.moveTo(previous[0], previous[1]);
        context.lineTo(next[0], next[1]);
        context.stroke();
        previous = next;
      }
      context.globalAlpha = 1;
      context.restore();
      points.push(position(mode, state.time));

      // The mode's name on the left.
      context.font = '600 12px Inter, system-ui, sans-serif';
      context.textAlign = 'right';
      context.textBaseline = 'middle';
      context.fillStyle = active ? teal : muted;
      context.fillText(`${text.mode} ${mode + 1}${active ? ' ✓' : ''}`, left - 8 + (active ? 0 : 0), cy);
    }

    // The modes found so far, joined: together they are the brain's state at this moment.
    if (order > 1) {
      context.strokeStyle = ink;
      context.lineWidth = 1.5;
      context.beginPath();
      points.slice(0, order).forEach((p, i) => (i ? context.lineTo(p[0], p[1]) : context.moveTo(p[0], p[1])));
      context.stroke();
    }
    points.forEach((p, mode) => {
      const active = mode < order;
      context.fillStyle = active ? ACCENT : muted;
      context.strokeStyle = cssVar('--background');
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(p[0], p[1], active ? 5.5 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (active) context.stroke();
    });

    // A bracket on the right spanning the modes found.
    if (order > 0) {
      const x = cx + rx + 18;
      const top = centre(0) - ry * 0.6;
      const bottom = centre(order - 1) + ry * 0.6;
      context.strokeStyle = ink;
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(x - 6, top);
      context.lineTo(x, top);
      context.lineTo(x, bottom);
      context.lineTo(x - 6, bottom);
      context.stroke();
      context.fillStyle = ink;
      context.textAlign = 'left';
      context.font = 'italic 600 15px Georgia, serif';
      context.textBaseline = 'middle';
      context.fillText('x(t)', x + 8, (top + bottom) / 2);
    }
  };

  let last = 0;
  animateWhileVisible(root, (now) => {
    const elapsed = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    drawMatrix();
    drawStrip();
    drawStack(elapsed);
  });
}
