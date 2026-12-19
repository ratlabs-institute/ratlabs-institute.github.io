// Section 3: the bandwidth (kappa) explorer. Turn kappa; watch the affinity between
// moments widen and the brain's modes click into clean rotations, one by one, at rest and
// during the movie side by side, each under the brain at the same moment.

import { createActivityBrain, linkedView } from './brain';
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
  const [data, story] = await Promise.all([loadJson('kappa_explorer.json'), loadJson('story.json')]);
  const slider = root.querySelector<HTMLInputElement>('[data-kappa]')!;
  const kappaLabel = root.querySelector<SVGTextElement>('[data-kappa-value]')!;

  const trajectories: Record<string, { values: Int16Array; meta: any }> = {};
  await Promise.all(
    (['rest', 'movie'] as Condition[]).map(async (which) => {
      const meta = data.runs[which].trajectories;
      trajectories[which] = { values: new Int16Array(await loadBinary(meta.file)), meta };
    }),
  );

  const kappas: number[] = data.runs.rest.trajectories.kappas;
  slider.min = '0';
  slider.max = String(kappas.length - 1);
  slider.step = '1';
  // Start where one mode is already resolved.
  slider.value = String(kappas.indexOf(0.14) >= 0 ? kappas.indexOf(0.14) : 6);

  const state = { index: Number(slider.value), time: 0, playing: !reducedMotion() };

  // Pause, so the numbers can be read.
  const play = root.querySelector<HTMLButtonElement>('[data-kappa-play]')!;
  const showPlaying = () => {
    play.dataset.playing = String(state.playing);
    play.setAttribute('aria-label', (state.playing ? play.dataset.labelPause : play.dataset.labelPlay) ?? '');
  };
  play.addEventListener('click', () => {
    state.playing = !state.playing;
    showPlaying();
  });
  showPlaying();

  // The time slider: the moment of the recording that both columns show.
  const { timepoints, seconds_per_timepoint: seconds } = data.runs.rest.trajectories;
  const moment = root.querySelector<HTMLInputElement>('[data-kappa-moment]')!;
  const clockTime = (second: number) => `${Math.floor(second / 60)}:${String(Math.floor(second % 60)).padStart(2, '0')}`;
  moment.max = String(timepoints - 1);
  root.querySelector<HTMLElement>('[data-kappa-length]')!.textContent = clockTime(timepoints * seconds);
  let scrubbing = false; // held by the reader, so the recording waits
  moment.addEventListener('pointerdown', () => (scrubbing = true));
  for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => (scrubbing = false));
  moment.addEventListener('input', () => (state.time = Number(moment.value)));
  let shownMoment = -1;
  const showTime = () => {
    const now = Math.floor(state.time % timepoints);
    if (now === shownMoment) return;
    shownMoment = now;
    if (!scrubbing) moment.value = String(now);
    moment.setAttribute('aria-valuetext', clockTime(now * seconds));
  };
  const brainView = linkedView();
  const sweepIndex = (kappa: number) => Math.round(kappa * 100) - 1;

  const panels = [...root.querySelectorAll<HTMLElement>('[data-kappa-panel]')].map((panel) =>
    createPanel(panel, panel.dataset.kappaPanel as Condition),
  );

  const update = () => {
    state.index = Number(slider.value);
    const kappa = kappas[state.index];
    kappaLabel.textContent = kappa.toFixed(2);
    const orders = (['rest', 'movie'] as Condition[]).map((c) => text.order(data.runs[c].sweep.order[sweepIndex(kappa)]));
    slider.setAttribute('aria-valuetext', `kappa ${kappa.toFixed(2)}, ${orders.join(', ')}`);
    panels.forEach((panel) => panel.update());
  };
  slider.addEventListener('input', update);
  update();

  // The dial shows the same kappa as the slider, and turns when dragged round its centre.
  const dial = root.querySelector<SVGSVGElement>('[data-kappa-dial]')!;
  const dialLevel = dial.querySelector<SVGPathElement>('[data-kappa-dial-level]')!;
  const dialMark = dial.querySelector<SVGCircleElement>('[data-kappa-dial-mark]')!;
  const arc = 270; // degrees from the strictest kappa to the loosest
  const steps = kappas.length - 1;
  let shown = (state.index / steps - 0.5) * arc;
  let held: number | null = null; // the pointer's angle while it holds the dial
  const pointerAngle = (event: PointerEvent) => {
    const box = dial.getBoundingClientRect();
    return (Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY) * 180) / Math.PI;
  };
  dial.addEventListener('pointerdown', (event) => {
    dial.setPointerCapture(event.pointerId);
    held = pointerAngle(event);
  });
  dial.addEventListener('pointermove', (event) => {
    if (held === null) return;
    const angle = pointerAngle(event);
    const turned = angle - held;
    held = angle;
    shown = Math.max(-arc / 2, Math.min(arc / 2, shown + turned - 360 * Math.round(turned / 360)));
    const index = Math.round((shown / arc + 0.5) * steps);
    if (index === state.index) return;
    slider.value = String(index);
    update();
  });
  const release = () => (held = null);
  dial.addEventListener('pointerup', release);
  dial.addEventListener('pointercancel', release);
  const drawDial = (elapsed: number) => {
    // Glide to the slider's kappa, unless the dial is being held.
    const target = (state.index / steps - 0.5) * arc;
    if (held === null) shown += (target - shown) * (reducedMotion() ? 1 : 1 - Math.exp(-elapsed * 12));
    dialMark.setAttribute('transform', `rotate(${shown.toFixed(2)} 50 50)`);
    dialLevel.style.strokeDasharray = `${((shown / arc + 0.5) * 100).toFixed(2)} 100`;
  };
  drawDial(0);

  let last = 0;
  animateWhileVisible(root, (now) => {
    const elapsed = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    if (state.playing && !scrubbing) state.time += elapsed * 4;
    showTime();
    drawDial(elapsed);
    panels.forEach((panel) => panel.draw());
  });

  /** One recording's column: its order, its neighbours, its order against kappa, and its modes. */
  function createPanel(panel: HTMLElement, condition: Condition) {
    const orderLabel = panel.querySelector<HTMLElement>('[data-order]')!;
    const caption = panel.querySelector<HTMLElement>('[data-kappa-caption]')!;
    const matrixCanvas = panel.querySelector<HTMLCanvasElement>('[data-matrix]')!;
    const stripCanvas = panel.querySelector<HTMLCanvasElement>('[data-strip]')!;
    const stack = panel.querySelector<HTMLCanvasElement>('[data-stack]')!;
    const sweep: number[] = data.runs[condition].sweep.order;
    createActivityBrain(panel.querySelector<HTMLCanvasElement>('[data-kappa-brain]')!, story, condition, () => (state.time % timepoints) * seconds, {
      view: brainView,
    });

    // The brain state written out: one [r, φ] term per mode, shown once the mode is found.
    // The terms are summed, so each after the first starts with its plus sign.
    const stateLine = panel.querySelector<HTMLElement>('[data-state]')!;
    const stateOrder = panel.querySelector<HTMLElement>('[data-state-order]')!;
    const terms = Array.from({ length: trajectories[condition].meta.modes }, (_, mode) => {
      const term = document.createElement('span');
      term.className = 'state-term';
      term.innerHTML = `${mode ? '+ ' : ''}[<i>r</i><sub>${mode + 1}</sub> = <b></b>, <i>φ</i><sub>${mode + 1}</sub> = <b></b>]`;
      stateLine.append(term);
      const numbers = term.querySelectorAll('b');
      numbers[0].textContent = '0.00';
      numbers[1].textContent = '−0.00';
      return numbers;
    });
    // One line, sized so that all six terms fit across the card; on a screen too narrow
    // for that at a readable size, the line wraps instead.
    const fitState = () => {
      stateLine.style.fontSize = '';
      stateLine.classList.add('is-measuring');
      const base = parseFloat(getComputedStyle(stateLine).fontSize);
      const scale = Math.min(1, (stateLine.clientWidth / stateLine.scrollWidth) * 0.98);
      stateLine.classList.remove('is-measuring');
      const size = base * scale;
      stateLine.style.fontSize = `${Math.max(size, 11)}px`;
      stateLine.classList.toggle('is-wrapping', size < 11);
    };
    let fittedWidth = 0;
    new ResizeObserver(() => {
      if (stateLine.clientWidth === fittedWidth) return;
      fittedWidth = stateLine.clientWidth;
      fitState();
    }).observe(stateLine);
    const signed = (x: number) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(2);
    let matrixKey = '';

    const update = () => {
      const order = sweep[sweepIndex(kappas[state.index])];
      orderLabel.textContent = text.order(order);
      stateOrder.textContent = String(order);
      caption.textContent = text.captions[order === 0 ? 0 : order < 3 ? 1 : order < 6 ? 2 : 3];
    };

    // The affinity matrix: how strongly each moment counts as a neighbour of every other.
    const drawMatrix = async () => {
      const kappa = kappas[state.index];
      const key = `${kappa}-${isDark()}-${matrixCanvas.clientWidth}x${matrixCanvas.clientHeight}`;
      if (key === matrixKey) return;
      matrixKey = key;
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
      // The vertical axis, written sideways: 0 at the top, 13 min at the bottom.
      const sideways = (label: string, y: number, align: CanvasTextAlign) => {
        context.save();
        context.translate(x0 - 5, y);
        context.rotate(-Math.PI / 2);
        context.textAlign = align;
        context.textBaseline = 'bottom';
        context.fillText(label, 0, 0);
        context.restore();
      };
      sideways('0', y0, 'right');
      sideways(`← ${text.time}`, y0 + side / 2, 'center');
      sideways('13 min', y0 + side, 'left');
    };

    // Order against kappa for this recording, with the current kappa marked.
    const drawStrip = () => {
      const { width, height, ratio } = fitCanvas(stripCanvas);
      const context = stripCanvas.getContext('2d')!;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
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
        if (i === 0) context.moveTo(x(k), y(sweep[i]));
        else {
          context.lineTo(x(k), y(sweep[i - 1]));
          context.lineTo(x(k), y(sweep[i]));
        }
      }
      context.stroke();
      const current = kappas[state.index];
      context.fillStyle = ACCENT;
      context.beginPath();
      context.arc(x(current), y(sweep[sweepIndex(current)]), 5, 0, Math.PI * 2);
      context.fill();
    };

    // The modes as a stack of tilted discs, as on the poster: each mode's trajectory turns on
    // its own disc, and the modes found so far are joined into one point of the brain's state.
    const drawStack = () => {
      const { values, meta } = trajectories[condition];
      const kappa = kappas[state.index];
      const order: number = sweep[sweepIndex(kappa)];
      const T = meta.timepoints;
      const time = state.time % T;
      const { width, height, ratio } = fitCanvas(stack);
      const context = stack.getContext('2d')!;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      const modes = meta.modes;
      const left = 64;
      const right = 80;
      // The discs keep a small margin between them: tilted flatter when the stack is short,
      // and narrower only once they would get flatter than 0.2.
      const margin = 6;
      const ryMax = (height - 16 - margin * (modes - 1)) / (2 * modes);
      let rx = Math.min((width - left - right) / 2, 170);
      const ry = Math.min(rx * 0.3, ryMax);
      rx = Math.min(rx, ry / 0.2);
      const cx = left + (width - left - right) / 2;
      const gap = (height - 2 * ry - 16) / (modes - 1);
      const centre = (mode: number) => 8 + ry + mode * gap;
      const teal = MODE_COLOR;
      const ink = cssVar('--text');
      const muted = cssVar('--muted');
      const border = cssVar('--border');
      const trail = 50;

      // A mode's coordinates at time t, as a fraction of its disc's radius.
      const coordinates = (mode: number, t: number) => {
        const scaleFactor = meta.scales[state.index][mode];
        const base = (state.index * modes + mode) * T * 2;
        const i0 = ((Math.floor(t) % T) + T) % T;
        const i1 = (i0 + 1) % T;
        const f = t - Math.floor(t);
        const re = (values[base + i0 * 2] * (1 - f) + values[base + i1 * 2] * f) * scaleFactor;
        const im = (values[base + i0 * 2 + 1] * (1 - f) + values[base + i1 * 2 + 1] * f) * scaleFactor;
        return [re / 3.3, im / 3.3];
      };
      const position = (mode: number, t: number) => {
        const [re, im] = coordinates(mode, t);
        return [cx + re * rx, centre(mode) - im * ry];
      };

      terms.forEach(([radius, phase], mode) => {
        const active = mode < order;
        radius.parentElement!.classList.toggle('is-on', active);
        if (!active) return;
        const [re, im] = coordinates(mode, time);
        radius.textContent = Math.hypot(re, im).toFixed(2);
        phase.textContent = signed(Math.atan2(im, re));
      });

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
        let previous = position(mode, time - trail);
        for (let i = 1; i <= trail; i++) {
          const next = position(mode, time - trail + i);
          context.globalAlpha = (i / trail) * (active ? 0.95 : 0.45);
          context.beginPath();
          context.moveTo(previous[0], previous[1]);
          context.lineTo(next[0], next[1]);
          context.stroke();
          previous = next;
        }
        context.globalAlpha = 1;
        context.restore();
        points.push(position(mode, time));

        // The mode's name on the left.
        context.font = '600 12px Inter, system-ui, sans-serif';
        context.textAlign = 'right';
        context.textBaseline = 'middle';
        context.fillStyle = active ? teal : muted;
        context.fillText(`${text.mode} ${mode + 1}${active ? ' ✓' : ''}`, left - 8, cy);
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
        const x = cx + rx + 14;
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
        // x⁽ⁿ⁾(t), n the number of modes found, in the colour of the state's dots.
        const y = (top + bottom) / 2;
        context.fillStyle = ACCENT;
        context.textAlign = 'left';
        context.textBaseline = 'middle';
        context.font = 'italic 600 15px Georgia, serif';
        context.fillText('x', x + 8, y);
        let at = x + 8 + context.measureText('x').width + 1;
        context.font = '600 10px Georgia, serif';
        context.fillText(`(${order})`, at, y - 6);
        at += context.measureText(`(${order})`).width + 1;
        context.font = 'italic 600 15px Georgia, serif';
        context.fillText('(t)', at, y);
      }
    };

    return {
      update,
      draw() {
        drawMatrix();
        drawStrip();
        drawStack();
      },
    };
  }
}
