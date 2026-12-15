// Section 5: what the study found. Cohort mode counts, and which networks follow each mode.

import { createBrainView } from './brain';
import { MODE_COLOR, NETWORK_COLORS, cssVar, fitCanvas, isDark, loadJson, type Condition } from './shared';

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
    const top = 26;
    const groupWidth = (width - 10) / orders.length;
    const barWidth = Math.min(18, groupWidth * 0.32);
    context.font = '600 12px Inter, system-ui, sans-serif';
    context.textAlign = 'center';
    orders.forEach((order, index) => {
      const x = 5 + groupWidth * (index + 0.5);
      (['rest', 'movie'] as Condition[]).forEach((condition, side) => {
        const share = atLeast(counts[condition], order) / total;
        const h = share * (bottom - top);
        context.fillStyle = condition === 'rest' ? MODE_COLOR : '#d08a2e';
        context.fillRect(x + (side ? 2 : -barWidth - 2), bottom - h, barWidth, h);
      });
      context.fillStyle = cssVar('--muted');
      context.fillText(String(order), x, bottom + 18);
    });
    context.textAlign = 'left';
    context.fillStyle = MODE_COLOR;
    context.fillText(`■ ${labels.rest}`, 6, 12);
    context.fillStyle = '#d08a2e';
    context.fillText(`■ ${labels.movie}`, 90, 12);
  };
  draw();
  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

/** The cortex coloured by how closely each network follows a mode, at rest or watching a movie. */
export async function createCouplingBrain(root: HTMLElement, globalLabel: string, personLabel: string) {
  const [story, meta] = await Promise.all([loadJson('story.json'), loadJson('brain.json')]);
  const view = await createBrainView(root.querySelector<HTMLCanvasElement>('[data-coupling-brain]')!);
  const modeButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-mode]')];
  const conditionButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-coupling-condition]')];
  const bars = root.querySelector<HTMLElement>('[data-coupling-bars]')!;
  const viewButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-coupling-view]')];
  const peopleControls = root.querySelector<HTMLElement>('[data-people]')!;
  const peoplePlay = root.querySelector<HTMLButtonElement>('[data-people-play]')!;
  const peopleIndex = root.querySelector<HTMLInputElement>('[data-people-index]')!;
  const peopleLabel = root.querySelector<HTMLElement>('[data-people-label]')!;
  const people = story.people;
  let mode = 1;
  let condition: Condition = 'rest';
  // 'average' shows the cohort mean; 'people' steps through the participants one at a time.
  let display: 'average' | 'people' = 'average';
  let person = 0;
  let playing = true;

  // Radius correlation: the mean over participants and its between-participant s.d.
  const stats = (network: string): { mean: number; sd: number } => {
    const entry =
      mode === 1 ? story.coupling.first_order[network][condition] : story.coupling.second_order[network][condition].mode2;
    return { mean: entry.radius_correlation, sd: entry.radius_correlation_sd };
  };
  const personValue = (network: string): number => people.radius_correlation[`mode${mode}`][condition][network][person];
  const value = (network: string) => (display === 'people' ? personValue(network) : stats(network).mean);

  // The bar scale, wide enough for every mean ± s.d.; negative values run left of zero.
  const [scaleMin, scaleMax] = [-0.5, 1];
  const at = (x: number) => ((Math.max(scaleMin, Math.min(scaleMax, x)) - scaleMin) / (scaleMax - scaleMin)) * 100;
  const signed = (x: number) => (x <= -0.005 ? '\u2212' : '') + Math.abs(x).toFixed(2);

  const render = () => {
    const low = isDark() ? [0.36, 0.4, 0.33] : [0.93, 0.9, 0.8];
    const high = mode === 1 ? [0.16, 0.55, 0.53] : [0.76, 0.23, 0.23];
    // Colour range per mode, so the differences between networks show.
    const [lo, hi] = mode === 1 ? [0.12, 0.45] : [0, 0.2];
    const colors = meta.networks.map((network: any) => {
      const t = Math.max(0, Math.min(1, (value(network.key) - lo) / (hi - lo)));
      return low.map((l, i) => l + (high[i] - l) * t);
    });
    view.setNetworkColors(colors, isDark() ? [0.25, 0.3, 0.24] : [0.85, 0.82, 0.72]);
    bars.innerHTML = '';
    [{ key: 'Global', name: globalLabel }, ...meta.networks.filter((network: any) => network.key !== 'Subcortex')]
      .forEach((network: any) => {
        const { mean, sd } = stats(network.key);
        const shown = value(network.key);
        const color = mode === 1 ? MODE_COLOR : '#c23b3b';
        const row = document.createElement('div');
        row.className = 'coupling-row';
        row.innerHTML = `<span class="coupling-name${network.key === 'Global' ? ' coupling-name--global' : ''}"><i style="background:${NETWORK_COLORS[network.key] ?? 'var(--text)'}"></i>${network.name}</span>
          <span class="coupling-track">
            <span class="coupling-zero" style="left:${at(0)}%"></span>
            <span class="coupling-fill" style="left:${at(Math.min(0, shown))}%;width:${at(Math.max(0, shown)) - at(Math.min(0, shown))}%;background:${color}"></span>
            <span class="coupling-spread" style="left:${at(mean - sd)}%;width:${at(mean + sd) - at(mean - sd)}%"></span>
            ${display === 'people' ? `<span class="coupling-mean" style="left:${at(mean)}%"></span>` : ''}
          </span>
          <span class="coupling-value">${display === 'people' ? `${signed(shown)} <small>avg ${signed(mean)}</small>` : `${signed(mean)} <small>± ${sd.toFixed(2)}</small>`}</span>`;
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
      mode = Number(button.dataset.mode);
      modeButtons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      render();
    }),
  );
  conditionButtons.forEach((button) =>
    button.addEventListener('click', () => {
      condition = button.dataset.couplingCondition as Condition;
      conditionButtons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      render();
    }),
  );
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  render();
}
