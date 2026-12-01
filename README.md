# RatLabs Institute

The website of RatLabs Institute, the academic research branch of RatLabs, in English and Norwegian, built with [Astro](https://astro.build).
It is published at [ratlabs-institute.github.io](https://ratlabs-institute.github.io).

## Run locally

Requires [Node.js](https://nodejs.org/) 22.12 or newer.

```sh
npm install
npm run dev
```

Open [localhost:4321](http://localhost:4321). Pushing to `main` deploys the site.

## Pages

| Page | Address | Source |
| :-- | :-- | :-- |
| Home | `/<lang>/` | `src/components/HomePage.astro` |
| Projects | `/<lang>/projects/` | `src/components/research/AcademicsOverview.astro` |
| A project | `/<lang>/projects/<project>/` | `src/content/research/<lang>/<project>.md` |
| RatPress | `/<lang>/ratpress/` | `src/components/RatPressPage.astro` |
| A paper | `/<lang>/ratpress/<paper>/` | `src/content/research/<lang>/<project>/<paper>.md` |
| About | `/<lang>/about/` | `src/components/AboutPage.astro` |

## Content

All project and paper content is Markdown in `src/content/research/`, with one folder per language (`en`, `no`). Translations share the same `translationKey`.

| What | Where |
| :-- | :-- |
| Research projects | `src/content/research/<lang>/<project>.md` |
| Papers | `src/content/research/<lang>/<project>/<paper>.md`, with `relatedProject` set to the project's `translationKey` |
| Images | `public/images/` |
| Paper PDFs | `public/downloads/papers/` |
| RatPress style kit | `public/downloads/ratpress/` |

The logo sources are in `media/format/`.

## Naming

- Files, folders and images: `lowercase-with-hyphens`
- Components: `PascalCase.astro`
- Code: `camelCase`
