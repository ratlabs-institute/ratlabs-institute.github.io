import type { CollectionEntry } from 'astro:content';

import type { Language } from './i18n';

export type AcademicLanguage = Language;
export type AcademicKind = 'research' | 'paper';
export type AcademicEntry = CollectionEntry<'research'>;

export const academicText = {
  en: {
    title: 'Projects',
    introduction: 'The research projects of RatLabs Institute.',
    research: 'Research projects',
    papers: 'Publications',
    view: 'View project',
    readPaper: 'Read paper',
    noPapers: 'No papers have been published yet.',
    back: 'Back to Projects',
    backTo: 'Back to',
    about: 'About',
    focus: 'Research focus',
    association: 'Association',
    role: 'Role',
    project: 'Project',
    relatedPapers: 'Publications',
    abstract: 'Abstract',
    authors: 'Authors',
    downloadPdf: 'Download PDF',
    openPdf: 'Open in new tab',
    kind: {
      research: 'Research project',
      paper: 'Paper',
    },
    status: 'Status',
    statusLabel: {
      draft: 'Draft',
      preprint: 'Preprint',
      current: 'Current',
      completed: 'Completed',
      published: 'Published',
    },
  },
  no: {
    title: 'Prosjekter',
    introduction: 'Forskningsprosjektene til RatLabs Institute.',
    research: 'Forskningsprosjekter',
    papers: 'Publikasjoner',
    view: 'Se prosjekt',
    readPaper: 'Les artikkelen',
    noPapers: 'Ingen artikler er publisert ennå.',
    back: 'Tilbake til prosjekter',
    backTo: 'Tilbake til',
    about: 'Om prosjektet',
    focus: 'Forskningsfokus',
    association: 'Tilknytning',
    role: 'Rolle',
    project: 'Prosjekt',
    relatedPapers: 'Publikasjoner',
    abstract: 'Sammendrag',
    authors: 'Forfattere',
    downloadPdf: 'Last ned PDF',
    openPdf: 'Åpne i ny fane',
    kind: {
      research: 'Forskningsprosjekt',
      paper: 'Artikkel',
    },
    status: 'Status',
    statusLabel: {
      draft: 'Utkast',
      preprint: 'Preprint',
      current: 'Pågående',
      completed: 'Fullført',
      published: 'Publisert',
    },
  },
} as const;

export function academicSlug(entry: AcademicEntry) {
  return entry.id.split('/').at(-1) ?? entry.id;
}

// Projects live at /<lang>/projects/<project>/; papers are published in RatPress at /<lang>/ratpress/<paper>/.
export function academicHref(entry: AcademicEntry) {
  const section = entry.data.kind === 'paper' ? 'ratpress' : 'projects';
  return `/${entry.data.language}/${section}/${academicSlug(entry)}/`;
}

export function parentProject(entry: AcademicEntry, entries: AcademicEntry[]) {
  if (entry.data.kind !== 'paper' || !entry.data.relatedProject) return undefined;
  return entries.find((candidate) =>
    candidate.data.kind === 'research' &&
    candidate.data.language === entry.data.language &&
    candidate.data.translationKey === entry.data.relatedProject
  );
}

export function academicsForLanguage(entries: AcademicEntry[], language: AcademicLanguage) {
  return entries
    .filter((entry) => entry.data.language === language)
    .sort((a, b) => a.data.order - b.data.order);
}

export function academicDestination(entry: AcademicEntry) {
  if (entry.data.kind === 'paper') {
    return entry.data.externalUrl ?? academicHref(entry);
  }

  return academicHref(entry);
}

export function paperDateLabel(paper: AcademicEntry, language: AcademicLanguage) {
  const { status, year } = paper.data;
  const labels = academicText[language].statusLabel;
  return status === 'draft' || status === 'preprint' ? labels[status] : (year ?? labels[status]);
}
