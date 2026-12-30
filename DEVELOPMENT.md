# Developer Documentation — NotebookLM Styles Showcase

This document provides technical details on how the showcase website works, its data pipeline, and how to maintain the collection.

## 🏗️ Architecture Overview

The project is a **Data-Driven Static Site**. Instead of hardcoding content into the HTML, the site is generated from the source YAML files and preview images located in the root of the repository.

- `/styles/*.yaml`: The source of truth for the design prompts.
- `/data/added.json`: When each style was added (ISO date of the first commit of its YAML), used by the "Newest" sort. `npm run validate` requires an entry per style and `scripts/add-style.js` writes it for new ones; keep it out of the YAML files on purpose.
- `/data/catalog.json`: The `featured` list (ordered ids of the curated styles: the landing page examples and the ★ Featured chip) and the categories, order, display names and descriptions. A style that is not listed here is not shown on the site (`npm run validate` checks it).
- `/preview/[style_id]/[style_id]_[n].webp`: Preview images for each style (WebP, generated with `npm run previews -- optimize`).
- `/src/`: The Astro source code (Layouts, Pages, Components).
- `/src/scripts/`: Modular frontend logic.
  - `app.js`: Core orchestration, data fetching, and filtering logic.
  - `i18n.js`: Internationalization manager (EN, ES, PT).
  - `theme.js`: Light/Dark mode management.
  - `navigation.js`: Floating menu and category navigation.
  - `ui/`: UI components logic.
    - `card.js`: Style card creation and hover/click interactions.
    - `share.js`: Social sharing modal and clipboard logic.
    - `bottomSheet.js`: Detail view and YAML code interaction.
    - `tooltip.js`: Custom preview tooltips for desktop.
  - `utils.js`: Shared helper functions (Toast, path normalization).
- `/public/data/styles.json`: The generated "database" used by the frontend.

## ⚙️ Data Pipeline

### 1. Style Synchronization (`scripts/build-data.js`)
This is the core build script. It performs the following:
- Loads `data/catalog.json`: categories, order, display names and descriptions of every style (kept out of the YAML files so users copy them clean).
- Reads every `.yaml` file in `/styles`.
- Scans `/preview` for matching folders.
- **Filters Styles**: Only styles that have at least one preview image are included in the final site.
- **Asset Management**: Copies the image folders from the root `/preview` to `/public/preview`.
- **Generates Thumbnails**: Creates a 480px WebP thumbnail per preview in `public/preview/<style>/thumbs/` (with `sharp`). Originals are untouched.
- **Generates JSON**: Creates `public/data/styles.json` (each style has `previews` and `thumbs`).

**Run manually:** `npm run build:data`

### 2. Style Validation (`scripts/validate-styles.js`)
Checks every YAML in `/styles`: valid syntax, required structure (`theme`, `typography`, `color_palette`, `key_visual_elements`, `slide_layout_templates`), at least one preview image, and no preview folder without a YAML. It also checks that every style with previews is listed in `data/catalog.json` (otherwise the site hides it) and that every catalog entry has a YAML. Palettes are read with `resolveColors()` (`build-data.js`), which accepts the different key names the styles use (`primary_color`, `primary`, `accent`, `background`, `surface`, `text_main`...) and extracts the HEX code from descriptive text; a color without any HEX code only produces a warning.

**Run manually:** `npm run validate`

### 3. Style Similarity (`scripts/check-similarity.js`)
Compares every pair of styles with Jaccard similarity on (a) words of theme, typography and key visual elements and (b) HEX colors. Pairs at or above the thresholds (45% text, 60% colors) are listed as warnings; the script never fails, because similar styles can be legitimate variants. It also runs in CI.

**Run manually:** `npm run similarity` (add `-- --style <id>` for the 5 closest styles, or `-- --text 0.3 --colors 0.5` to change thresholds)

### 4. Preview Images (`scripts/previews.js`)
One Node tool (it replaces the former Python scripts) for the images in `/preview`:
- `npm run previews -- init <style_id>`: creates `preview/<style_id>` for an existing style.
- `npm run previews -- optimize`: converts new PNG/JPG to WebP (quality 85), numbers every image as `<style_id>_<n>.webp` after the highest existing number (nothing is overwritten) and removes the originals.
- `npm run previews -- normalize`: renames folders with hyphens to underscores, merging into an existing folder without overwriting files.

`optimize` and `normalize` accept `--dry-run` to list the changes without making them.

### 5. README Generation (`scripts/generate-readme.js`)
The style index and the per-style sections of `README.md` are generated from `data/catalog.json` and `preview/` between the `<!-- TOC:START/END -->` and `<!-- STYLES:START/END -->` markers; everything else in the README is hand-written. Each style gets its description, first preview and a link to its YAML (the YAML itself is not embedded).

**Run manually:** `npm run readme` (CI runs `npm run readme:check` and fails if the README is out of date)

### 6. Adding a Style (`scripts/add-style.js`)
Registers a style in `data/catalog.json` and regenerates the README.

**Run manually:** `node scripts/add-style.js --name "Style Name" --cat "Category" --yaml "styles/file.yaml"`

## 🛠️ Local Development

1. **Install Dependencies**: `npm install`
2. **Start Dev Server**: `npm run dev`
3. **Running Tests**: `npm test`
4. **Linting**: `npm run lint` (ESLint with `eslint.config.js`: recommended rules for JavaScript and Astro; warnings fail the check). It runs in CI.
5. **Formatting**: `npm run format` (Prettier: single quotes, 100 columns) and `npm run format:check`, also in CI. It formats JavaScript, CSS and JSON; `.astro` files, Markdown and YAML are left out on purpose (the Astro plugin adds whitespace to the generated HTML, and the YAML styles are copied by users as they are).

## ⚡ Prerendered Cards (SSG)

The first page of cards (12 per list, 6 on the landing) is rendered at build time by `src/components/StyleCard.astro`, so the HTML is useful without JavaScript. On load, `app.js` calls `hydrateCard()` (`ui/card.js`) to attach favorites, tooltip and bottom sheet to those cards instead of re-creating them. If the prerendered cards do not match the data, it falls back to a full client render. **`StyleCard.astro` and `createCard()` must keep the same markup**, and `PAGE_SIZE` in the pages must match `itemsToShow` in `app.js`.

## 🖼️ Thumbnails in the Grid

Cards (`StyleCard.astro` and `card.js`) display the 480px `thumbs` of each style, including the hover rotation, and fall back to `previews` if a style has no thumbnails. The originals are not shown anywhere else in the UI.

## 📄 Style Pages

Every style has its own static page at `/style/<id>/` (`src/pages/style/[id].astro`, generated from `styles.json`, so it needs `npm run build:data` first, which `dev` and `build` already do). It shows the previews, palette, typography, key elements, the full YAML with a copy button and four related styles from the same category, plus its own title, description, canonical URL, social image and JSON-LD (`CreativeWork` and `BreadcrumbList`). The pages are in the sitemap automatically. Card names and the bottom sheet link to them; pure helpers live in `src/lib/stylePage.js`.

## 🔎 Search

`SearchBar.astro` (in `/styles` and every category page) is wired up by `initSearch()` in `app.js`. It filters on the client against each style's `searchText` (built in `build-data.js`: name, category, theme, typography and key visual elements, lowercase and without accents). Every typed word must match (AND). The search is **global**: while a query is active the category is ignored. The query lives in the URL (`?q=`), `/` focuses the box and `Esc` clears it. `normalizeText` in `utils.js` must stay equal to the one in `build-data.js`.

## 🔍 SEO

`Layout.astro` accepts `title`, `description` and `jsonLd` and always emits the canonical URL and the matching `og:`/`twitter:` tags (built from `Astro.url` and `site`). Each page passes its own description; `/styles` and the category pages add `CollectionPage` (and `BreadcrumbList`) structured data, the home page adds `WebSite`, and `FAQ.astro` adds `FAQPage`. Languages are switched on the client under the same URL, so there is no `hreflang`.

## ♿ Keyboard & Accessibility

- Cards are keyboard-focusable (`tabindex=0`); Enter or Space opens the YAML sheet (`bindOpen()` in `ui/card.js`). The favorite button keeps its own keys.
- The YAML sheet is a `role="dialog"` (`aria-modal`, labelled by its title) and the navigation menu traps focus too, using `ui/focusTrap.js`: Tab and Shift+Tab cycle inside, `Esc` closes, and focus returns to the element that opened it.
- A global `:focus-visible` outline is defined in `styles.css`.
- Muted text tokens (`--color-text-muted`) meet WCAG AA contrast (4.5:1) in light and dark themes.

## 🎛️ Filters

The list state (search text and category) lives in `src/lib/filters.js` (pure functions: `parseState`, `toSearchParams`, `filterStyles`) and is mirrored in the URL (`?q=&cat=`). `FilterBar.astro` renders the controls: every `button[data-filter][data-value]` (a chip) or `select[data-filter]` sets that key of the state through `updateFilters()` in `app.js`, which also syncs `aria-pressed`. On `/styles` the category chips combine with the search (AND); on a category page the page category applies, except while searching (the search stays global). The **tone** (`light`, `dark` or `colorful`) is computed at build time by `colorTone()` in `build-data.js` from each palette (dark background; two or more saturated mid-tone colors or a saturated/mid-tone background; otherwise light) and stored as `tone` in `styles.json`; the chips also exist on category pages. The **sort** (`default` catalog order, `az`, `new`) is applied last by `sortStyles()` and uses a `select[data-filter="sort"]`; `new` orders by `added` (undated last, ties keep the catalog order). To add a new filter, add its key to `filters.js` and a chip group or select with `data-filter` in the bar.

## ⭐ Favorites

Favorites are kept in `localStorage` (`nlm-favorites`, `src/scripts/favorites.js`). The filter bar has **Export** (downloads `notebooklm-favorites.json`) and **Import** buttons (`ui/favoritesIO.js`); the file format and its validation live in `src/lib/favoritesIO.js` (`serializeFavorites`, `parseFavorites`, `mergeFavorites`). Importing merges with the current favorites, ignores unknown style ids and never removes anything.

## ☑️ Selection mode

The **Select** button of the filter bar turns the lists into selection mode: cards show a checkbox, clicking a card (or Enter/Space on it) selects it instead of opening the detail sheet, and a bar shows the count with *Select all* (every style matching the filters), *Clear*, *Copy YAML* and *Done* (`Esc` also exits). The state lives in `src/scripts/selection.js` (no DOM), the bar in `ui/selectionBar.js` and the checkbox in the card markup (`StyleCard.astro` and `createCard()` must keep matching). *Copy YAML* joins the selected styles with `buildYamlBundle()` (`src/lib/bundle.js`): a valid multi-document YAML stream, each style starting with `---` and a comment with its name.

## ⚖️ Compare

`/compare/?styles=a,b,c` (`src/pages/compare.astro`, filled by `ui/comparePage.js`) shows up to three styles side by side: preview, palette, typography, key elements and the YAML with a copy button. Three selects choose the styles and the URL keeps them. It is reached from the *Compare* button of the selection bar (enabled with two or three selected), from the *Compare* button of every style page, or by URL. Ids are parsed and validated by `src/lib/compare.js`. The page is `noindex` (new `noindex` prop of `Layout`) and left out of the sitemap, since its content depends on the query.

## 🌐 Internationalization (i18n)

The site supports multiple languages (English, Spanish, Portuguese) using a custom lightweight system:
- **`src/scripts/i18n.js`**: Contains the dictionary and logic.
- **DOM Integration**: Elements with `data-i18n="key"` are translated automatically.
- **ARIA Support**: Elements with `data-i18n-aria="key"` update their `aria-label`.
- **Persistence**: Language preference is saved in `localStorage`.

To add a new language:
1. Add the language code and translations to the `translations` object in `i18n.js`.
2. Update the Language Selector in `Layout.astro`.

## 🌓 Theme Support

Managed via `src/scripts/theme.js`:
- Uses CSS Variables for colors and tokens.
- Respects system preferences and persists user choice in `localStorage`.
- Toggle button triggers a smooth transition and icon swap.

## 🎨 Design System

The frontend is built with **Astro** and uses **Vanilla CSS**: `src/styles/styles.css` only imports the files in `src/styles/parts/` (base and tokens, hero, grid, cards, bottom sheet, floating buttons, responsive rules, landing...). **Keep the import order**: it is the cascade order of the original single file, and the bundled CSS is byte-identical to it.
- **Theme**: Swiss-minimalist with Inter and JetBrains Mono.
- **Interactivity**: Modular scripts in `src/scripts/`.
- **Responsive**: Bento-style grid and mobile-specific modals (Social Modal, Bottom Sheet).

## 📜 Git Guidelines

Commit messages must follow the project standard to keep history readable.

### Commit Message Format
`type (Scope) - Imperative description`
**Language:** English (Imperative).

**Examples:**
- `feat (i18n/UI) - Implement language selector`
- `fix (UI/Card) - Correct animated border on mobile`
- `brand (Styles) - Update corporate colors`
- `docs (Dev) - Update architecture documentation`

## 🤖 Continuous Integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`: `npm run validate`, `npm test` and `npm run build` (Node 22).

## 🌍 Site URL

The production URL is set once in `astro.config.mjs` (`site`); canonical links, `og:`/`twitter:` tags, JSON-LD and the sitemap are built from it. The only other place is the `Sitemap:` line of `public/robots.txt` (plus the links in `README.md`). To change domain, update those and `vercel.json` keeps a 301 redirect from the previous domain (`notebooklm-prompt-styles.vercel.app`) straight to `https://www.slidestyleshub.com` (the root path has its own rule because `/:path*` did not match it), which Google Search Console's change of address checks. Keep it for at least six months.

## 🚀 Deployment

The site is built using Astro and deployed as a static site (SSG).
- Run `npm run build`.
- Output: `dist/` directory.
- **Vercel Settings**:
  - Framework Preset: Astro
  - Build Command: `npm run build`
  - Output Directory: `dist`

## Product analytics (opt-in)

Set `PUBLIC_POSTHOG_PROJECT_TOKEN` and `PUBLIC_POSTHOG_HOST` in the hosting environment (production and any approved preview), then rebuild. Use the project's browser ingestion key, never a personal API key. Without both variables, analytics and its consent controls stay disabled.

Visitors can accept or decline; no SDK initializes before acceptance. The footer preference control permits withdrawal. Global Privacy Control and Do Not Track are respected. No prompt contents, raw search text, email, form responses, full referrer URLs, query parameters, session recordings or automatic clicks are collected.

| Event | Meaning |
| --- | --- |
| `$pageview`, `category_viewed`, `style_viewed` | Consented visits and catalog interest |
| `prompt_copied` | Successful clipboard copy (including comparison/selection) |
| `search_performed`, `search_no_results` | Debounced search and zero-results friction; counts only |
| `favorite_added`, `tutorial_viewed` | Engagement and learning |
| `custom_service_viewed`, `custom_service_clicked` | Offer exposure and tutorial CTA |
| `form_link_clicked` | Outbound form interest, **not** a completed submission or sale |

After deployment, a human should accept analytics, open a style, copy a prompt and verify the resulting events in the project's Live Events. Declining must leave the product fully usable. Use consented unique visitors as the denominator; analytics are not a census. Compare completed responses and paid orders separately using aggregate counts. Never send form contents to analytics.
