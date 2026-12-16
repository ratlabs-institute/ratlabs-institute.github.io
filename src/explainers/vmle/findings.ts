// Section 5: what the study found. Cohort mode counts, and which networks follow each mode.

import { createBrainView, linkedView } from './brain';
import { MOVIE_COLOR, NETWORK_COLORS, REST_COLOR, cssVar, fitCanvas, hexToRgb, isDark, loadJson, type Condition } from './shared';

/** How many of the 708 recordings per condition reached at least each number of modes. */
export async function createCohortChart(canvas: HTMLCanvasElement, labels: { rest: string; movie: string }) {
  const data = await loadJson('kappa_explorer.json');
  const counts: Record<Condition, number[]> = data.cohort_maximum_order_counts;
  const atLeast = (list: number[], order: number) => list.slice(order).reduce((a, b) => a + b, 0);
  const total = counts.rest.reduce((a, b) => a + b, 0);

  const draw = () => {
    const { width, height, ratio } = fitCanvas(canvas);
    const context = canvas.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const orders = [1, 2, 3, 4, 5, 6, 7, 8];
    const bottom = height - 24;
    const top = 30;
    // A percentage axis on the left, with faint grid lines across the plot.
    const left = 44;
    const right = width - 6;
    context.font = '600 12px Inter, system-ui, sans-serif';
    context.textBaseline = 'middle';
    context.textAlign = 'right';
    context.lineWidth = 1;
    [0, 25, 50, 75, 100].forEach((percent) => {
      const y = Math.round(bottom - (percent / 100) * (bottom - top)) + 0.5;
      context.strokeStyle = cssVar('--border');
      context.beginPath();
      context.moveTo(left, y);
      context.lineTo(right, y);
      context.stroke();
      context.fillStyle = cssVar('--muted');
      context.fillText(`${percent}%`, left - 8, y);
    });
    const groupWidth = (right - left) / orders.length;
    const barWidth = Math.min(18, groupWidth * 0.32);
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    orders.forEach((order, index) => {
      const x = left + groupWidth * (index + 0.5);
      (['rest', 'movie'] as Condition[]).forEach((condition, side) => {
        const share = atLeast(counts[condition], order) / total;
        const h = share * (bottom - top);
        context.fillStyle = condition === 'rest' ? REST_COLOR : MOVIE_COLOR;
        context.fillRect(x + (side ? 2 : -barWidth - 2), bottom - h, barWidth, h);
      });
      context.fillStyle = cssVar('--muted');
      context.fillText(String(order), x, bottom + 18);
    });
    // The legend in the top right corner.
    const movie = `■ ${labels.movie}`;
    const rest = `■ ${labels.rest}`;
    context.textAlign = 'right';
    context.fillStyle = MOVIE_COLOR;
    context.fillText(movie, right, 12);
    context.fillStyle = REST_COLOR;
    context.fillText(rest, right - context.measureText(movie).width - 16, 12);
  };
  draw();
  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

/**
 * Three cortices turning together: how closely each network follows a mode at rest, during a
 * movie, and the difference between the two. The mode can be 1, 2 or mode 1 minus mode 2.
 */
export async function createCouplingBrain(root: HTMLElement, globalLabel: string, personLabel: string) {
  const [story, meta] = await Promise.all([loadJson('story.json'), loadJson('brain.json')]);
  const shared = linkedView();
  const canvas = (name: string) => root.querySelector<HTMLCanvasElement>(`[data-coupling-brain="${name}"]`)!;
  const [restView, movieView, differenceView] = await Promise.all(
    ['rest', 'movie', 'difference'].map((name) => createBrainView(canvas(name), { view: shared, distance: 3.55 })),
  );
  const modeButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-mode]')];
  const bars = root.querySelector<HTMLElement>('[data-coupling-bars]')!;
  const scales = [...root.querySelectorAll<HTMLElement>('[data-coupling-scale]')];
  const viewButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-coupling-view]')];
  const peopleControls = root.querySelector<HTMLElement>('[data-people]')!;
  const peoplePlay = root.querySelector<HTMLButtonElement>('[data-people-play]')!;
  const peopleIndex = root.querySelector<HTMLInputElement>('[data-people-index]')!;
  const peopleLabel = root.querySelector<HTMLElement>('[data-people-label]')!;
  const people = story.people;
  // '1' and '2' are the modes, '12' is mode 1 minus mode 2.
  let mode: '1' | '2' | '12' = '1';
  // 'average' shows the cohort mean; 'people' steps through the participants one at a time.
  let display: 'average' | 'people' = 'average';
  let person = 0;
  let playing = true;

  // Each participant's radius correlation, averaged over their recordings; mode 1 minus mode 2
  // is taken per participant. The cohort mean comes from the same values.
  const series = (network: string, condition: Condition): number[] => {
    const of = (m: number): number[] => people.radius_correlation[`mode${m}`][condition][network];
    if (mode !== '12') return of(Number(mode));
    const [one, two] = [of(1), of(2)];
    return one.map((x, i) => x - two[i]);
  };
  const mean = (network: string, condition: Condition) => {
    const values = series(network, condition);
    return values.reduce((a, b) => a + b, 0) / values.length;
  };
  const value = (network: string, condition: Condition) =>
    display === 'people' ? series(network, condition)[person] : mean(network, condition);

  // Colour ranges per mode, so the differences between networks show.
  const RANGE = { '1': [0.12, 0.45], '2': [0, 0.2], '12': [0, 0.45] } as const;
  const DIFFERENCE = { '1': 0.12, '2': 0.15, '12': 0.2 } as const;
  const HIGH = { '1': [0.16, 0.55, 0.53], '2': [0.76, 0.23, 0.23], '12': [0.42, 0.3, 0.62] } as const;
  const REST = hexToRgb(REST_COLOR);
  const MOVIE = hexToRgb(MOVIE_COLOR);
  const css = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
  const mix = (a: readonly number[], b: readonly number[], t: number) => a.map((l, i) => l + (b[i] - l) * Math.max(0, Math.min(1, t)));

  // The bar scale; negative values run left of zero.
  const [scaleMin, scaleMax] = [-0.5, 1];
  const at = (x: number) => ((Math.max(scaleMin, Math.min(scaleMax, x)) - scaleMin) / (scaleMax - scaleMin)) * 100;
  const signed = (x: number) => (x <= -0.005 ? '−' : x >= 0.005 ? '+' : '') + Math.abs(x).toFixed(2);
  const plain = (x: number) => (x <= -0.005 ? '−' : '') + Math.abs(x).toFixed(2);

  const render = () => {
    const low = isDark() ? [0.36, 0.4, 0.33] : [0.93, 0.9, 0.8];
    const wall = isDark() ? [0.25, 0.3, 0.24] : [0.85, 0.82, 0.72];
    const [lo, hi] = RANGE[mode];
    const span = DIFFERENCE[mode];
    const level = (x: number) => mix(low, HIGH[mode], (x - lo) / (hi - lo));
    const keys = meta.networks.map((network: any) => network.key);
    restView.setNetworkColors(keys.map((key: string) => level(value(key, 'rest'))), wall);
    movieView.setNetworkColors(keys.map((key: string) => level(value(key, 'movie'))), wall);
    differenceView.setNetworkColors(
      keys.map((key: string) => {
        const d = value(key, 'rest') - value(key, 'movie');
        return mix(low, d >= 0 ? REST : MOVIE, Math.abs(d) / span);
      }),
      wall,
    );
    // The colour scales under the brains.
    scales.forEach((scale) => {
      const difference = scale.dataset.couplingScale === 'difference';
      const ends = difference ? [MOVIE, low, REST] : [low, HIGH[mode]];
      scale.querySelector<HTMLElement>('i')!.style.background = `linear-gradient(90deg, ${ends.map(css).join(', ')})`;
      const [a, b] = scale.querySelectorAll<HTMLElement>('b');
      a.textContent = difference ? `−${span.toFixed(2)}` : plain(lo);
      b.textContent = difference ? `+${span.toFixed(2)}` : plain(hi);
    });

    bars.innerHTML = '';
    [{ key: 'Global', name: globalLabel }, ...meta.networks.filter((network: any) => network.key !== 'Subcortex')]
      .forEach((network: any) => {
        const rest = value(network.key, 'rest');
        const movie = value(network.key, 'movie');
        const fill = (x: number, color: readonly number[], kind: string) =>
          `<span class="coupling-fill coupling-fill--${kind}" style="left:${at(Math.min(0, x))}%;width:${at(Math.max(0, x)) - at(Math.min(0, x))}%;background:${css(color)}"></span>`;
        // The average as a mark when stepping through participants.
        const marks = display === 'people'
          ? (['rest', 'movie'] as Condition[])
              .map((condition) => `<span class="coupling-mean coupling-mean--${condition}" style="left:${at(mean(network.key, condition))}%"></span>`)
              .join('')
          : '';
        const row = document.createElement('div');
        row.className = 'coupling-row';
        row.innerHTML = `<span class="coupling-name${network.key === 'Global' ? ' coupling-name--global' : ''}"><i style="background:${NETWORK_COLORS[network.key] ?? 'var(--text)'}"></i>${network.name}</span>
          <span class="coupling-track">
            <span class="coupling-zero" style="left:${at(0)}%"></span>
            ${fill(rest, REST, 'rest')}${fill(movie, MOVIE, 'movie')}${marks}
          </span>
          <span class="coupling-value"><span style="color:${css(REST)}">${plain(rest)}</span> <span style="color:${css(MOVIE)}">${plain(movie)}</span> <small>${signed(rest - movie)}</small></span>`;
        bars.append(row);
      });
  };

  const showPerson = (index: number) => {
    person = (index + people.count) % people.count;
    peopleIndex.value = String(person);
    peopleLabel.textContent = personLabel.replace('{i}', String(person + 1)).replace('{n}', String(people.count));
    render();
  };
  const setPlaying = (next: boolean) => {
    playing = next;
    peoplePlay.dataset.playing = String(playing);
    peoplePlay.setAttribute('aria-label', (playing ? peoplePlay.dataset.labelPause : peoplePlay.dataset.labelPlay) ?? '');
  };
  peopleIndex.max = String(people.count - 1);
  peoplePlay.addEventListener('click', () => setPlaying(!playing));
  peopleIndex.addEventListener('input', () => {
    setPlaying(false);
    showPerson(Number(peopleIndex.value));
  });
  viewButtons.forEach((button) =>
    button.addEventListener('click', () => {
      display = button.dataset.couplingView as 'average' | 'people';
      viewButtons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      // Hidden but still taking its room, so the figure keeps its size when switching.
      peopleControls.classList.toggle('is-off', display !== 'people');
      peopleControls.inert = display !== 'people';
      if (display === 'people') showPerson(person);
      else render();
    }),
  );
  // Step to the next person while playing, only when the chart is on screen.
  let onScreen = false;
  new IntersectionObserver(([entry]) => (onScreen = entry.isIntersecting)).observe(bars);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) setPlaying(false);
  setInterval(() => {
    if (display === 'people' && playing && onScreen && !document.hidden) showPerson(person + 1);
  }, 1500);

  modeButtons.forEach((button) =>
    button.addEventListener('click', () => {
      mode = button.dataset.mode as '1' | '2' | '12';
      modeButtons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      render();
    }),
  );
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  render();
}
