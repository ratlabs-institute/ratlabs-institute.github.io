import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { markdownContentLoader } from './loaders/markdownContentLoader';

// Research projects and the papers published from them in RatPress.
// A project is src/content/research/<lang>/<project>.md;
// its papers are src/content/research/<lang>/<project>/<paper>.md.
const research = defineCollection({
  loader: markdownContentLoader('./src/content/research'),
  schema: z.object({
    language: z.enum(['en', 'no']),
    kind: z.enum(['research', 'paper']),
    title: z.string(),
    description: z.string(),
    order: z.number().default(0),
    translationKey: z.string(),
    status: z.enum(['draft', 'preprint', 'current', 'completed', 'published']),
    // What kind of publication a paper is in RatPress; more kinds can be added here.
    type: z.enum(['article', 'review', 'issue']).optional(),
    topics: z.array(z.string()).default([]),
    // An author is a name, or a name with the author's affiliations (shown on the paper's page).
    authors: z.array(z.union([
      z.string(),
      z.object({ name: z.string(), affiliations: z.array(z.string()).default([]) }),
    ])).optional(),
    publication: z.string().optional(),
    year: z.string().optional(),
    externalUrl: z.string().optional(),
    pdf: z.string().optional(),
    code: z.string().optional(),
    citeKey: z.string().optional(),
    relatedProject: z.string().optional(),
    // An interactive guide shown above a paper's page (src/components/explainers/).
    explainer: z.enum(['vmle']).optional(),
    cover: z.string().optional(),
    coverDark: z.string().optional(),
    thumbnail: z.string().optional(),
    thumbnailDark: z.string().optional(),
    coverFit: z.enum(['full', 'contained']).default('full'),
    // Show the turning 3D brain (src/explainers/vmle/coverBrain.ts) in place of the cover image.
    coverBrain: z.boolean().default(false),
  }),
});

export const collections = { research };
