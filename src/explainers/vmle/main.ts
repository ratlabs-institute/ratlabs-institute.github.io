// The vMLE explainer: wires every section of the page to its data.

import { createBrainView } from './brain';
import { createCohortChart, createCouplingBrain } from './findings';
import { createKappaExplorer } from './kappa';
import {
  NETWORK_COLORS,
  hexToRgb,
  activityColor,
  animateWhileVisible,
  cssVar,
  fitCanvas,
  isDark,
  loadJson,
  sample,
  timeline,
  type Condition,
} from './shared';
import { createStateSpace } from './statespace';

function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Play, scrub and rest/movie controls; every control with the same data attribute stays in step. */
function connectTimelineControls(root: HTMLElement, text: any) {
  const plays = [...root.querySelectorAll<HTMLButtonElement>('[data-play]')];
  const scrubbers = [...root.querySelectorAll<HTMLInputElement>('[data-scrub]')];
  const clocks = [...root.querySelectorAll<HTMLElement>('[data-clock]')];
  const conditions = [...root.querySelectorAll<HTMLButtonElement>('[data-condition]')];

  plays.forEach((button) => button.addEventListener('click', () => timeline.set({ playing: !timeline.playing })));
  scrubbers.forEach((scrubber) => {
    scrubber.max = String(timeline.length - 1);
    scrubber.addEventListener('input', () => timeline.set({ time: Number(scrubber.value) }));
  });
  conditions.forEach((button) =>
    button.addEventListener('click', () => timeline.set({ condition: button.dataset.condition as Condition })),
  );

  let shownSecond = -1;
  let shownState = '';
  timeline.subscribe(() => {
    const state = `${timeline.playing}-${timeline.condition}`;
    if (state !== shownState) {
      shownState = state;
      plays.forEach((button) => {
        button.dataset.playing = String(timeline.playing);
        button.setAttribute('aria-label', timeline.playing ? text.pause : text.play);
      });
      conditions.forEach((button) =>
        button.setAttribute('aria-pressed', String(button.dataset.condition === timeline.condition)),
      );
    }
    const second = Math.floor(timeline.time);
    if (second !== shownSecond) {
      shownSecond = second;
      scrubbers.forEach((scrubber) => (scrubber.value = String(second)));
      clocks.forEach((clock) => (clock.textContent = `${formatTime(second)} / ${formatTime(timeline.length)}`));
    }
  });
}

/** Recent activity of each cortical network as a scrolling trace. */
function createNetworkTraces(canvas: HTMLCanvasElement, story: any) {
  const networks = story.networks.slice(0, 7);
  animateWhileVisible(canvas, (now) => {
    timeline.tick(now);
    const { width, height, ratio } = fitCanvas(canvas);
    const context = canvas.getContext('2d')!;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const activity: number[][] = story.runs[timeline.condition].network_activity;
    const span = 90;
    const t = timeline.time;
    const rowHeight = height / networks.length;
    context.font = '600 12px Inter, system-ui, sans-serif';
    const left = Math.max(150, ...networks.map((network: any) => 14 + context.measureText(network.name).width + 16));
    const plotWidth = width - left - 10;
    context.textBaseline = 'middle';
    networks.forEach((network: any, row: number) => {
      const middle = rowHeight * (row + 0.5);
      const color = NETWORK_COLORS[network.key];
      context.fillStyle = cssVar('--muted');
      context.fillText(network.name, 14, middle);
      context.fillStyle = color;
      context.beginPath();
      context.arc(4, middle, 4, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = color;
      context.lineWidth = 1.6;
      context.beginPath();
      let started = false;
      for (let i = 0; i <= span; i++) {
        const time = t - span + i;
        if (time < 0) continue;
        const x = left + (i / span) * plotWidth;
        const y = middle - sample(activity[row], time) * rowHeight * 0.2;
        if (!started) {
          context.moveTo(x, y);
          started = true;
        } else context.lineTo(x, y);
      }
      context.stroke();
      context.fillStyle = color;
      context.beginPath();
      context.arc(left + plotWidth, middle - sample(activity[row], t) * rowHeight * 0.2, 3.5, 0, Math.PI * 2);
      context.fill();
    });
  });
}

/** Fade parts in as they scroll into view, and mark the chapter being read. */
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

  const links = [...root.querySelectorAll<HTMLAnchorElement>('[data-chapter]')];
  const chapters = links.map((link) => document.getElementById(link.dataset.chapter!)).filter(Boolean) as HTMLElement[];
  const mark = () => {
    const middle = window.innerHeight * 0.45;
    let current = chapters[0]?.id;
    for (const chapter of chapters) if (chapter.getBoundingClientRect().top < middle) current = chapter.id;
    links.forEach((link) => link.classList.toggle('is-active', link.dataset.chapter === current));
  };
  window.addEventListener('scroll', mark, { passive: true });
  mark();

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
  connectTimelineControls(root, text);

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
  const listenCanvas = root.querySelector<HTMLCanvasElement>('[data-listen-brain]');
  if (listenCanvas) {
    createBrainView(listenCanvas).then((view) => {
      const colors = story.networks.map(() => [0, 0, 0]);
      view.onFrame((now) => {
        timeline.tick(now);
        const activity: number[][] = story.runs[timeline.condition].network_activity;
        story.networks.forEach((_: any, index: number) => activityColor(sample(activity[index], timeline.time), colors[index]));
        view.setNetworkColors(colors, isDark() ? [0.3, 0.33, 0.28] : [0.86, 0.83, 0.73]);
      });
    });
  }

  const traces = root.querySelector<HTMLCanvasElement>('[data-network-traces]');
  if (traces) createNetworkTraces(traces, story);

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
