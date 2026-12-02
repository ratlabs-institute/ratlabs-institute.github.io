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
    project: 'Project',
    relatedPapers: 'Publications',
    abstract: 'Abstract',
    cite: 'Cite',
    copy: 'Copy',
    copied: 'Copied',
    authors: 'Authors',
    downloadPdf: 'Download PDF',
    openPdf: 'Open in new tab',
    code: 'Code',
    goTo: 'Go to',
    kind: {
      research: 'Research project',
      paper: 'Paper',
    },
    type: 'Type',
    typeLabel: {
      article: 'Article',
      review: 'Review',
      issue: 'Issue',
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
    project: 'Prosjekt',
    relatedPapers: 'Publikasjoner',
    abstract: 'Sammendrag',
    cite: 'Siter',
    copy: 'Kopier',
    copied: 'Kopiert',
    authors: 'Forfattere',
    downloadPdf: 'Last ned PDF',
    openPdf: 'Åpne i ny fane',
    code: 'Kode',
    goTo: 'Gå til',
    kind: {
      research: 'Forskningsprosjekt',
      paper: 'Artikkel',
    },
    type: 'Type',
    typeLabel: {
      article: 'Artikkel',
      review: 'Oversiktsartikkel',
      issue: 'Utgave',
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

// The kind of publication a paper is; an article unless it says otherwise.
export function paperType(entry: AcademicEntry) {
  return entry.data.type ?? 'article';
}

type Author = { name: string; affiliations: string[] };

export function paperAuthors(entry: AcademicEntry): Author[] {
  return (entry.data.authors ?? []).map((author) =>
    typeof author === 'string' ? { name: author, affiliations: [] } : author
  );
}

export function authorNames(entry: AcademicEntry) {
  return paperAuthors(entry).map((author) => author.name);
}

// The affiliations in order of first mention, and for each author the numbers of theirs,
// shown as superscripts like on a paper's title page.
export function affiliationList(entry: AcademicEntry) {
  const authors = paperAuthors(entry);
  const affiliations = [...new Set(authors.flatMap((author) => author.affiliations))];
  return {
    affiliations,
    numbered: affiliations.length > 0,
    authors: authors.map((author) => ({
      name: author.name,
      marks: author.affiliations.map((affiliation) => affiliations.indexOf(affiliation) + 1),
    })),
  };
}

export function academicSlug(entry: AcademicEntry) {
  return entry.id.split('/').at(-1) ?? entry.id;
}

// Each project has its own page at /<lang>/<project>/; papers are published in RatPress at /<lang>/ratpress/<paper>/.
export function academicHref(entry: AcademicEntry) {
  const prefix = entry.data.kind === 'paper' ? 'ratpress/' : '';
  return `/${entry.data.language}/${prefix}${academicSlug(entry)}/`;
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

// A BibTeX entry for a paper, pointing to its page on this site.
export function paperBibtex(paper: AcademicEntry, site: URL | undefined) {
  const { title, year, status, citeKey } = paper.data;
  const authors = authorNames(paper);
  const lastName = (name: string) => name.trim().split(/\s+/).at(-1) ?? name;
  const bibAuthor = (name: string) => {
    const parts = name.trim().split(/\s+/);
    return parts.length > 1 ? `${parts.at(-1)}, ${parts.slice(0, -1).join(' ')}` : name;
  };
  const firstWord = title.split(/\s+/).find((word) => !['a', 'an', 'the', 'on', 'of'].includes(word.toLowerCase())) ?? 'paper';
  // A paper can set its own citation key; otherwise it is built from author, year and title.
  const key = citeKey ?? `${lastName(authors[0] ?? 'ratpress')}${year ?? ''}${firstWord}`
    .normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const url = site ? new URL(academicHref(paper), site).href : academicHref(paper);
  const fields = [
    ['title', `{${title}}`],
    ['author', authors.map(bibAuthor).join(' and ')],
    ['year', year],
    ['howpublished', 'RatPress, RatLabs Institute'],
    ['note', status === 'published' ? undefined : status.charAt(0).toUpperCase() + status.slice(1)],
    ['url', url],
  ].filter(([, value]) => value);
  const lines = fields.map(([name, value]) => `  ${name} = {${value}}`).join(',\n');
  return `@misc{${key},\n${lines}\n}`;
}

export function paperDateLabel(paper: AcademicEntry, language: AcademicLanguage) {
  const { status, year } = paper.data;
  const labels = academicText[language].statusLabel;
  return status === 'draft' || status === 'preprint' ? labels[status] : (year ?? labels[status]);
}
