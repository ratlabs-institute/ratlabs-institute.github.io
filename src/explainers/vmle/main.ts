// The vMLE explainer: wires every section of the page to its data.

import { createBrainView, linkedView } from './brain';
import { createCohortChart, createCouplingBrain } from './findings';
import { createKappaExplorer } from './kappa';
import {
  NETWORK_COLORS,
  hexToRgb,
  activityColor,
  animateWhileVisible,
  intensityBar,
  cssVar,
  fitCanvas,
  isDark,
  loadJson,
  sample,
  timeline,
  type Condition,
} from './shared';
import { createStateSpace } from './statespace';

/** Recent activity of each cortical network in one recording, as scrolling traces. */
function createNetworkTraces(canvas: HTMLCanvasElement, story: any, condition: Condition) {
  const networks = story.networks.slice(0, 7);
  const activity: number[][] = story.runs[condition].network_activity;
  // Each network's largest swing in either recording, so that no trace leaves its row and
  // rest and movie stay on the same scale.
  const peaks = networks.map((_: any, row: number) =>
    Math.max(...(['rest', 'movie'] as Condition[]).flatMap((c) => story.runs[c].network_activity[row].map(Math.abs))),
  );
  animateWhileVisible(canvas, (now) => {
    timeline.tick(now);
    const { width, height, ratio } = fitCanvas(canvas);
    const context = canvas.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const span = 90;
    const t = timeline.time;
    const pad = 10;
    const plotWidth = width - 2 * pad;
    const rowHeight = height / networks.length;
    networks.forEach((network: any, row: number) => {
      const middle = rowHeight * (row + 0.5);
      const gain = Math.min(rowHeight * 0.2, (rowHeight / 2 - 3) / peaks[row]);
      const color = NETWORK_COLORS[network.key];
      context.strokeStyle = color;
      context.lineWidth = 1.5;
      context.beginPath();
      let started = false;
      for (let i = 0; i <= span; i++) {
        const time = t - span + i;
        if (time < 0) continue;
        const x = pad + (i / span) * plotWidth;
        const y = middle - sample(activity[row], time) * gain;
        if (!started) {
          context.moveTo(x, y);
          started = true;
        } else context.lineTo(x, y);
      }
      context.stroke();
      context.fillStyle = color;
      context.beginPath();
      context.arc(pad + plotWidth, middle - sample(activity[row], t) * gain, 3, 0, Math.PI * 2);
      context.fill();
    });
  });
}

/** Fade parts in as they scroll into view. */
function connectPage(root: HTMLElement) {
  const reveal = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        reveal.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  root.querySelectorAll('.ex-reveal').forEach((element) => reveal.observe(element));

  const copy = root.querySelector<HTMLButtonElement>('[data-copy-bibtex]');
  copy?.addEventListener('click', async () => {
    await navigator.clipboard.writeText(document.getElementById('ex-bibtex')?.textContent ?? '');
    const label = copy.textContent;
    copy.textContent = copy.dataset.copied ?? 'Copied';
    setTimeout(() => (copy.textContent = label), 1800);
  });
}

export async function initVmleExplainer() {
  const root = document.querySelector<HTMLElement>('[data-vmle-explainer]');
  if (!root) return;
  connectPage(root);
  const text = JSON.parse(root.dataset.text!);
  const [story, brain] = await Promise.all([loadJson('story.json'), loadJson('brain.json')]);
  // Network names in the page's language; the data files hold the English ones.
  for (const network of [...story.networks, ...brain.networks]) network.name = text.networks?.[network.key] ?? network.name;
  timeline.length = story.runs.rest.axes[0].length;

  // The opening brain shows its seven networks, each in its own colour.
  const heroCanvas = root.querySelector<HTMLCanvasElement>('[data-hero-brain]');
  if (heroCanvas) {
    createBrainView(heroCanvas).then((view) => {
      const paint = () =>
        view.setNetworkColors(
          story.networks.map((network: any) => hexToRgb(NETWORK_COLORS[network.key])),
          isDark() ? [0.3, 0.33, 0.28] : [0.86, 0.83, 0.73],
        );
      paint();
      new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    });
  }

  // Chapter 1's brain, its networks coloured by their activity at the current moment.
  // Rest and movie side by side, turning together, each showing the same moment of its own recording.
  const listenCanvases = [...root.querySelectorAll<HTMLCanvasElement>('[data-listen-brain]')];
  const listenView = linkedView();
  listenCanvases.forEach((canvas) => {
    const condition = canvas.dataset.listenBrain as Condition;
    createBrainView(canvas, { view: listenView }).then((view) => {
      const colors = story.networks.map(() => [0, 0, 0]);
      view.onFrame((now) => {
        timeline.tick(now);
        const activity: number[][] = story.runs[condition].network_activity;
        story.networks.forEach((network: any, index: number) => activityColor(network.key, sample(activity[index], timeline.time), colors[index]));
        view.setNetworkColors(colors, isDark() ? [0.3, 0.33, 0.28] : [0.86, 0.83, 0.73]);
      });
    });
  });

  root.querySelectorAll<HTMLCanvasElement>('[data-network-traces]').forEach((canvas) =>
    createNetworkTraces(canvas, story, canvas.dataset.networkTraces as Condition),
  );
  // The network key above both columns, in trace order.
  const networkKey = root.querySelector<HTMLElement>('[data-network-labels]');
  story.networks.slice(0, 7).forEach((network: any) => {
    const item = document.createElement('span');
    item.style.color = NETWORK_COLORS[network.key];
    item.textContent = network.name;
    networkKey?.append(item);
  });
  // The colour bar under the brains, from faint to full colour.
  const activityBar = root.querySelector<HTMLElement>('.ex-legend--bar i');
  if (activityBar) {
    const paintBar = () => (activityBar.style.background = intensityBar());
    paintBar();
    new MutationObserver(paintBar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  const stateSpace = root.querySelector<HTMLElement>('[data-state-space]');
  if (stateSpace) createStateSpace(stateSpace, story, text.groups);

  const kappa = root.querySelector<HTMLElement>('[data-kappa-explorer]');
  if (kappa) {
    createKappaExplorer(kappa, {
      mode: text.mode,
      found: text.found,
      notFound: text.notFound,
      order: (n: number) => (n === 1 ? text.orderOne : text.order).replace('{n}', String(n)),
      captions: text.kappaCaptions,
      orderShort: text.orderShort,
      time: text.time,
    });
  }

  const cohort = root.querySelector<HTMLCanvasElement>('[data-cohort]');
  if (cohort) createCohortChart(cohort, text.cohort);
  const coupling = root.querySelector<HTMLElement>('[data-findings]');
  if (coupling) createCouplingBrain(coupling, text.globalSync, text.person);
}
