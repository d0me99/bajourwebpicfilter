# Application Template — Monorepo Entry Point

This repository is a **template** for standalone AI applications. A new project
starts by copying it and deleting the example feature (see
[Starting a new project](#starting-a-new-project)).

It is a **monorepo** — both apps live side by side under `apps/`. It is **not** an
npm workspace: each app is installed, built and deployed independently and has its
own lockfile. The root carries the shared pre-commit tooling, CI, and the
docker-compose file that runs the whole stack.

## The stack — fixed, not a suggestion

| Path                             | Purpose                                                        | Stack                                 | Port |
| -------------------------------- | -------------------------------------------------------------- | ------------------------------------- | ---- |
| [apps/directus/](apps/directus/) | Backend: data model, **all** server-side logic, scheduled work | Directus 11, TypeScript, Postgres 16  | 8055 |
| [apps/front/](apps/front/)       | Frontend: UI only                                              | Next 16 (App Router), React 19, MUI 9 | 3000 |

Data flows one way through one door:

```
   browser
      │  same-origin /api/* only (httpOnly session cookies, no tokens in JS)
      ▼
┌─────────────────────┐   Apollo Client → /api/graphql → Directus GraphQL
│     apps/front      │   fetch        → /api/…        → extension endpoint
│  Next 16 · MUI 9    │
└──────────┬──────────┘
           │ server-side only, with the user's access token
           ▼
┌─────────────────────┐
│    apps/directus    │  Directus 11 + one extension bundle
│  data + all logic   │──► Claude API (https, CPU only)
└──────────┬──────────┘
           ▼
      Postgres 16
```

## Hard constraints

These are requirements of the platform, not preferences. A change that breaks one of
them is wrong even if it works.

1. **Runs on a machine without a GPU.** No local inference, no CUDA, no model
   weights, no vector database that needs a GPU. If a feature seems to need a local
   model, it needs the Claude API instead. One deliberate exception (decided by the
   project owner): «Personen freistellen» runs two small MediaPipe models _in the
   browser_ on the CPU (`apps/front/public/mediapipe`, Selfie Segmenter 250 KB plus
   EfficientDet-Lite0 4.6 MB, Apache 2.0, served by the app). Nothing runs on the server
   and no picture leaves the browser. A second decision of the owner: «Grafik & Statistik» reads
   uploaded chart pictures without AI with Tesseract OCR (`tesseract.js`, German LSTM model
   `deu` best_int 1.3 MB, Apache 2.0), likewise in the browser on the CPU and served by the app
   (`public/ocr`, copied by `scripts/copy-assets.mts`). Do not add further models without a new decision.
2. **Claude API for every LLM call.** One client:
   `apps/directus/extensions/app/src/shared/claude.ts`. Never add a second provider,
   a second SDK, or a direct `fetch` to an inference endpoint.
3. **Runs with Docker.** `cp .env.example .env && docker compose up --build` starts
   the entire application. Anything a feature needs at runtime is a service or an
   environment variable in [docker-compose.yml](docker-compose.yml). Service names
   must be unique **across the deploy host**, not just within the file — see step 3
   of the checklist below. Never rename one back to a bare `directus`, `postgres` or
   `front`.
4. **Self-contained.** Postgres, Directus and the frontend are the only services. No
   Redis, no queue broker, no external cron host, no side-car. Outbound dependencies
   are the Claude API and — a deliberate decision for this project — the public,
   read-only WePublish API of bajour.ch (`WEPUBLISH_API_URL`), which the carousel
   reads articles, photos and credits from. A second one, decided by the owner: the BFS open
   data of voting Sundays («VoteInfo», `VOTEINFO_URL`, ogd-static.voteinfo-app.ch, read-only,
   no key) for «Abstimmungssonntag». A third one, also decided by the owner: the open data portal of Basel-Stadt
   (`BS_OPENDATA_URL`, data.bs.ch, read-only, no key) for the results of majority elections («Wahlsonntag») and,
   likewise decided by the owner, the current figures of «Basel in Zahlen».
   A further one needs a deliberate decision, not a commit.
5. **No persistent file storage outside Directus.** Application code never writes to
   the filesystem — no temp caches, no JSON state files, no log files, no
   `./data`. State goes into a Directus collection; binaries go through Directus
   Files (one named volume). Containers are disposable: anything written outside a
   volume is gone on the next deploy.
6. **TypeScript only.** All logic — backend, frontend, migrations, scripts. No
   Python, no shell scripts carrying business rules. `apps/directus/docker/entrypoint.sh`
   is the one exception and it only orchestrates commands.
7. **Server-side code lives in the Directus extension bundle.**
   `apps/directus/extensions/app` — endpoints, hooks and Flow operations.
   [Extension docs](https://directus.com/docs/guides/extensions/overview). Next
   route handlers are proxies only: they forward a request and never contain a rule,
   a prompt or a calculation.
8. **Scheduled work is a Directus Flow with a Schedule (cron) trigger.**
   [Trigger docs](https://directus.com/docs/guides/flows/triggers). No system cron,
   no `setInterval` in a hook, no scheduler container. The Flow calls a custom
   operation from the bundle; the Flow itself is committed via `schema:dump`.
9. **The data model is synced, never migrated.** Collections, fields, relations,
   roles, permissions and Flows are built in the Directus admin UI and committed with
   `npm run schema:dump` (directus-sync → `apps/directus/schema/`). A migration must
   never create or alter structure; `apps/directus/migrations/` is a last resort for
   row data — see [apps/directus/CLAUDE.md](apps/directus/CLAUDE.md).

## What this project is

**Bajour Carousel** — a Social-Media carousel generator for bajour.ch in the new
image language «Basler Rasterfilm» (after Wolfgang Weingart). A signed-in editor
picks a bajour.ch article (latest 30, or by link); the backend reads text, photos,
credits and quote blocks from WePublish; Claude writes slide texts and caption,
finds verbatim quotes and marks faces/details in photos; the browser rasters the
photos, renders 1080 px slides on canvas, offers a slide editor and PNG export.
«Bildfarbe» switches the raster between the palette film («Rasterfilm (Palette)»), the
same film in the photo's real colours («Rasterfilm (echte Farben)») and
screens that keep the photo's colours: «Farbraster» (dots in the photo's own
colours, the default) or «Foto + Overlay» (dot screen in a chosen colour over the
photo); other marked motifs get a coarser window in the same colours or in the
overlay colour (`renderColorLook` in `engine.ts`, tested in `engine.test.ts`).
Faces (`kind: 'gesicht'`) are rastered _finer_ than their surroundings, from the
sharp photo, in every mode, so a person stays recognisable (`fine` windows in
both engines).
«Rasterfilm (echte Farben)» (`colorMode: 'film'`, `renderLookReal`) is the full Basler
Rasterfilm — fine screen, coarse film window, moiré band — printed with the photo's own
colours (`ex.real` in the «weingart» branch of `renderLook`; in a magnifier window the
colour comes from the enlarged spot).
«Raster-Stil» (`rasterStyle`, `rasterSize`; `renderRasterStyle`, `lib/carousel/bold.ts`, pure and tested): beside «Fein»
(everything above, the default) five bold styles for picture posts — Grosse Punkte, Plakat (two inks), Stufen, Auflösung
(dissolves towards the text; `fade`, `ground`), Linien. Each brings its own colours, so «Bildfarbe», cell and window do not
apply. `rasterLayer` uses them only for callers passing `social: true` (carousel, series, Kurz-News, reel cover) or `style`;
faces get half the pitch, cut-out people stand in the fine screen, titles on the photo get paper behind them (`titleBoxes`).
The raster follows the shot size (`autoCell`, on by default; `lib/carousel/scale.ts`):
the share of fine edges in the photo, calibrated on bajour.ch photos, scales the cell
from ×1.3 (calm close-up) to ×0.65 (crowd, street).
«Personen freistellen» (`cutout`, `lib/carousel/cutout.ts` rules, `segment.ts` glue):
the detector confirms people, the segmenter draws their outline, and `applyCut` in
`rasterLayer` puts person and background together — «fein», «echt» (person in
Farbraster on the palette film), «flaeche» (colour field with a dotted halo), «original».
Titles on reel covers and FdT title images carry no outline (not in the CI); like the
carousel cover they take the colour with the most contrast (`plainTitle`).
Tools sit in groups with a sentence on the chosen one below (`renderToolSwitch(field, groups)`): Social → Posts
(Carousel, «Wiederkehrende Posts» = the series tool, Kurz-News, Grafik), Story & Reel (Story-Overlay, Reel-Titelbild);
Web → Bilder für bajour.ch (Fotos im Artikel, Titelbild FdT, Grafik, Porträts), Konzept (Baukasten); Video → Für Premiere (Bauchbinde, Blenden & Glitches, Untertitel), Für Reels und Stories (Foto in Bewegung). A new tool joins
a group, with its hint. Top-level tabs (`renderChannels`, `state.channel`): Social · Web · Video · Portfolio.
«Video» (`renderVideo`, `videoTool`) holds the animated tools for Premiere. «Social» is the carousel below; «Web» (`renderWeb`) shows the
article as a page with every photo in the look at its place in the text (`flow`
in the article payload: paragraphs, headings, pictures, quotes in reading order;
`webItems` in `text.ts`), 1440 px wide in its own proportions, downloadable as JPG.
«Web» has a second tool, «Titelbild Frage des Tages» (`renderFdtTool`, `drawFdt`):
the 3:2 title image of a «Frage des Tages» (1800 × 1200 px) in three layouts — question
on the rastered photo, «?» cut out of the photo, dotted «?» over it. It starts from a
photo uploaded by hand (`fdtPhotoIndex` in `text.ts`), not from the article's title
image, which is a finished graphic with the question already on it. The question is centred;
«+ Neue Frage» starts one that is not published yet (`newPost` with `fdtManual`).
Uploads in the title-image tools go through `takeUpload` (`isImageFile`, `isHeic`).
«Web» → «Porträts» (`renderPortraitTool`, `lib/carousel/portrait.ts`): several uploaded photos (object URLs,
never sent) as uniform portraits for the team page, bylines and answers: the person mask (`ensureMask`) gives a
head-and-shoulders crop (`headCrop`, the topmost person of a group), one shape for all (`PORTRAIT_SHAPES`: round with a
transparent edge, square, 4:5), one look (`PORTRAIT_LOOKS`, a cut-out style, no coarse window), 400/800/1200 px,
PNG or ZIP (`portraitFileNames`); per picture a zoom slider. In the portfolio with the cut-out test photos.
«Web» → «Baukasten-Simulation» (`renderBaukasten`, `drawSim`) mocks how the look
could live in a website builder such as WePublish: a site-wide «Bildlook», per picture
«Look / Original behalten», an image server that renders every width with the same dot
size on screen (`lookCell`, `lookImageUrl`), shown at desktop, phone, teaser and link
preview. A simulation only — nothing is written anywhere.
«Social» likewise has «Carousel» and «Reel-Titelbild 9:16» (`renderReelTool`,
`drawReel`, 1080 × 1920, no logo): title and roof line on the rastered photo or in a
box, kept inside the 3:4 crop of the profile grid (`reelZones` in `text.ts`); the
«Redzone» (above and below that crop) is preview only, never exported.
«Video» → «Bauchbinde (animiert)» (`renderLowerThirdTool`, `lib/carousel/lowerthird.ts`):
name above, function below, built from one grid of cells; five variants (`LT_STYLES`,
per-cell size in `cellSize`: dots growing, scattered, a diagonal wave with a pulsing tail,
a long dot gradient, square pixels); text shows only where cells are full; exported as a transparent
video (1080 × 1920 for reels or 1920 × 1080 for landscape video, `LT_FORMATS`, title-safe at 7.5 %; 25 fps): a QuickTime .mov with the PNG frames stored as they are (`lib/carousel/mov.ts`,
codec «png », depth 32), which Premiere and After Effects import natively with alpha; macOS' AVFoundation
(QuickTime Player, Final Cut) no longer decodes that codec, so a PNG sequence in a ZIP
(`lib/carousel/zip.ts`, store only, «Bildsequenz») stays as the second button. Not a .mogrt: that format is
an After Effects/Premiere project and cannot be written in the browser.
«Video» → «Blenden & Glitches» (`renderTransitionTool`, `lib/carousel/transitions.ts`):
the same cell grid at full frame (9:16 or 16:9) — «Punktblende» (covers, cut in the middle,
uncovers), «Raster-Maske» (black/white luma matte for Premiere's Track Matte Key) and
«Raster-Glitch» (dot and pixel bands, a new pattern per frame from `cellHash`, so every
export is identical); also exported as .mov or PNG sequence.
«Video» → «Untertitel» (`renderSubtitleTool`, `lib/carousel/subtitles.ts`): no speech recognition here (Claude takes no
audio, and no model is added); the transcript comes from Premiere («Speech to Text») or Canva (better at Swiss German)
as .srt or .vtt (`parseSubtitles`), the texts are corrected in a list, previewed over the editor's own video (an object
URL, never uploaded; its length sets the export's), drawn as «Balken» or «Punktkante» (`drawSubtitle`, two balanced
lines via `splitLines`, hints from `cueWarnings`) and exported as a transparent .mov or a clean .srt (`toSrt`). Equal
frames are drawn once and `movPng` stores a repeated frame (the same array) once, all samples pointing to it, so a
minute of subtitles is a few hundred KB instead of ~100 MB.
«Video» → «Foto in Bewegung» (`renderMotionTool`, `drawMotionFrame`, `lib/carousel/motion.ts`): a photo of the article
or an upload in the look as a short opaque clip (9:16, 4:5, 16:9; 3/5/8 s): «Raster baut sich auf» (the finished
picture shown through dots growing in a wave, `revealRadius`), «Langsamer Zoom» (`zoomRect`, cell fixed in pixels, so
the raster gets finer) and «Fenster wandert» (one coarse window on a path, `windowAt`, `ex.win`). Per-frame layers
pass `noCache` to `rasterLayer`. Encoded in the browser with WebCodecs H.264 into a QuickTime .mov (`movH264` in
`mov.ts`, avcC from the encoder, key frames in `stss`); no PNG frames, a 3 s clip is a few MB.
«Social» → «Story-Overlay» (`renderOverlayTool`, `lib/carousel/overlay.ts`): a transparent 9:16 PNG (1080 × 1920)
for story reportages — roof line, place or theme, an uploaded coat of arms or logo in a badge (kept in the page only),
three layouts (`OV_STYLES`: Kopfzeile, Rahmen with raster edges and a foot line, Ecke), text at the top or in
the lower third (`place`; sales starts in the lower third with «präsentiert von …» up top, as the sales team does), newsroom in the look's
colours with the Bajour logo, sales in the partner green with «präsentiert von …» (`overlayFoot`); everything inside
`storySafe` (Instagram's top 250 and bottom 340 px, the preview's «Redzone», drawn like the reel cover's).
«Social» → «Serien-Posts» (`renderSeriesTool`, `lib/carousel/series.ts`): the recurring graphic
posts that were made in Adobe Express — «Abstimmungssonntag» (yes/no bars as the raster of «Grafik & Statistik»:
majority solid, minority dots growing towards the split, a 50 % line; per level one row per vote, title and yes share
read with `parseNumber` («38,2»), one decimal when typed (`groupVotes`, `voteDecimals`, `formatShare`), a pasted list
splits into rows (`parseVotes`); the cover's label is editable (`label`: «Wahlsonntag» …); «Resultate vom BFS laden» fills them from `GET /carousel/votes?date=` — `votes.ts` in the
bundle reads the federal and cantonal BFS files, groups Schweiz / Basel-Stadt / Basel-Landschaft / the
cantons' federal results, shortens the official titles (`shortTitle`), no date = latest Sunday; tie-break
questions and uncounted votes become notes, `voteDayGroups` in `series.ts`; opening the tool shows the newest
state with «ausgezählt / Zwischenstand / noch offen» per vote, `voteDayHeadline`, and «Jede Minute automatisch
aktualisieren» refills the levels when the BFS publishes new numbers; a level may carry a coat of arms, `emblem`,
Basel-Stadt, Basel-Landschaft or Schweiz built in (`WAPPEN`, `public/wappen`, public domain; `wappenPhoto` adds one to the
post's photos on first use) or an uploaded picture, drawn large and faint at the bottom left, kept when numbers refresh), «Wahlsonntag» (`races`:
per election «Duell» — 2–3 candidates side by side, portrait or dotted monogram, «Name, Partei», value, one raster bar
split between them, the leader solid — or «Gewählt ist …» — banner, large portrait, the others listed; values in
percent or votes, `raceCandidates`, `drawRace`; «Resultate von data.bs.ch laden» fills them from `GET /carousel/elections[?id=]`
— `elections.ts` lists the majority-election datasets of Basel-Stadt (Regierungsrat, Präsidium, Ständerat, courts), reads
the canton's total, takes parties from the matching «Kandidierende der …» dataset; `raceFromElection` in `series.ts`: nobody
elected → «Duell», one seat → «Gewählt ist», several → «Gewählt sind» list (`elected`); Basel-Landschaft (no open API since
its switch to «VeWork Publication») and proportional elections stay typed by hand), «Kulturtipp» and «Bajour, was lauft?» (events with Wann?/Wo?/Wieviel?) — filled in by
hand with uploaded photos, PNG or ZIP, with a caption (`seriesCaption`). Three more kinds: «Zitat-Kachel» (`quotes`,
one quote per slide, portrait rastered across the top or a large «» without one, a cover only when a title is typed),
«Basel in Zahlen» (`facts`, one figure per slide in a box, label, text, source; «Aktuelle Zahlen von data.bs.ch» fills
them from `GET /carousel/facts` — `baselfacts.ts` reads Rhine temperature, the busiest bike counter of the week, the
climate week of Basel-Binningen and the residents, each query on its own, a failing one left out, cached 10 minutes;
`factFromData`) and «Kampagne» (`campaign`: count, goal, unit; `campaignProgress`, 100 dots, reached ones solid). «Absender: Sales»
draws the same formats in the partner green (`SALES_COLORS`, measured on the sales team's posts) with
«präsentiert von …» on every slide.
Serien-Posts and Kurz-News share one format list (`lib/carousel/formats.ts`: Post 4:5, Post 3:4, Quadrat 1:1,
Story 9:16; `formatPicker` in the generator, also used by «Grafik & Statistik»); on a story the drawing keeps text
and logo out of Instagram's bars (`formatInset`, `inset` in `SeriesDraw`/`NewsDraw`) while backgrounds fill the frame.
Portfolio previews always draw 4:5. The carousel offers 4:5, 3:4 and 1:1 (`FORMATS` in `engine.ts`).
«Social» → «Kurz-News» (`renderNewsTool`, `lib/carousel/news.ts`): the short news of bajour.ch (WePublish
tag «Kurz-News», `GET /carousel/news`, text and first picture, no AI) as a weekly carousel (cover with the
dates, one slide per item oldest first, «Link in Bio» end; the last seven days preselected, at most
`NEWS_WEEK_MAX`) or one item as a card with an optional text slide; ZIP, caption, alt texts.
Each picked item can get its own photo (`newsPhotos` by slug, `withNewsPhotos`; `renderNewsPhoto`: upload, credit, crop, «Ohne Foto»,
back to bajour.ch's).
«Grafik & Statistik» (`renderChartTool`, `lib/carousel/chart.ts`), in «Web» and «Social» with the same
chart: bars, columns, line, ring, 100-dot grid, big number; bars are
dots growing to solid towards their end, marked values solid in their mark colour. Data sits in input fields, one label
and one value per series in each row (`RawTable`: text per cell, read as numbers only for drawing,
`notNumbers` marks the rest; ★ per row marks it, several rows at once, each click cycling Pink → Schwarz → Hell → off:
`marks`, `cycleMark`, `followMarks`, `drawnMarks`, `markColor`; rows are dragged by their ⠿ handle or moved with the
arrow keys on it, `moveRowTo`/`moveMarks`); a table pasted
into any field replaces it (`parseTable`; `parseNumber` reads «1’234,5», «12 %», «CHF 12.50»). Swiss number format with decimal
comma, francs with a point (`formatValue`). One chart in six formats (Web 16:10 and 3:2, Post 4:5 and 3:4,
Quadrat, Story 9:16 with Instagram's bars kept free), PNG and alt text (`chartAlt`), hints where the form does not fit the data (`chartWarnings`).
Uploading a file of an existing chart or table fills the form and the chart is drawn anew; the upload itself is never shown or
rastered: the point is to transfer the data. Excel (`lib/carousel/xlsx.ts`, own unzip via `DecompressionStream`, percent cells
read as percent) and CSV (`csvRows`) are parsed in the browser. Pictures and PDFs go to `POST /carousel/chart` when Claude is set
up and chosen (Claude reads type, labels, series, unit, source and flags values read off bar lengths as `estimated`), otherwise
they are read in the browser without AI (`lib/carousel/chartimport.ts`): PDFs by their text (pdf.js, `public/pdfjs`), scans and
pictures by Tesseract OCR. `readChartWords` in `chartread.ts` turns the words with their boxes into a table: value axis dropped,
title and «Quelle:» found, values paired with labels on the same line (bars, tables, header row = series), below them (columns),
or with a legend by the colour of swatch and bar (`pairByColor`), else in reading order with a hint to check. Tested on a real
Excel column chart (`__fixtures__/ocr-saeulen.json`); pictures are not enlarged (that made Tesseract worse).
The last channel, «Portfolio» (`renderPortfolio`), shows the look in every application: palette, type, one photo in each «Bildfarbe», carousel slides, reel
cover, all lower-third variants and transitions (animated, `loopRef`), web photo, FdT title
image, teaser and link preview. «CI im Härtetest» (`LOOK_CASES`) shows curated bajour.ch photos in the three «Bildfarben», where the
look holds and where it struggles; «Serien-Posts» and «Sales» show the recurring formats.
«Freistellen im Härtetest» shows curated bajour.ch photos where the person cut-out works or
is still unclear (`CUT_CASES` in `lib/carousel/cutcases.ts`, normal look beside «Person fein»).
Its section «Präsentation» links the PowerPoint template `public/vorlagen/bajour-praesentation.pptx`, built by
`node scripts/make-template.mts` (pptxgenjs, jszip; logo from `LOGO_PATHS` and the dot raster rasterised with sharp,
eight layouts, the palette as theme colours) — run it and commit the .pptx after a change to the look.
It is also public, without sign-in, at `/portfolio` (`PublicPortfolio`, `publicView`, not indexed): the
generator then talks to `/api/public/*` → `/carousel/public/portfolio` (latest articles and Kurz-News, cached
10 minutes in memory, `ttlCache` in `public.ts`) and `/carousel/public/article` (only articles from that list),
read-only, no AI, no reader comments; the overview's internal boxes are hidden there. Every other route stays
behind the sign-in. It is a second instance of the generator
(`<CarouselGenerator portfolio />`) with default settings and its own example article
(`portfolioPick`), so it never touches the editor's work and follows every change to the
drawing code without any stored pictures. A new tool belongs in the portfolio too.
Slides carry content from the article body (lead plus paragraph openings, a
picker for any paragraph); articles whose sub-headings each have a picture are
treated as listicles (`sections`, `listicle` in the article payload) and get one
slide per section with its title and photo. A single-picture post («Einzelbild»)
is an option in the UI.
Text slides take turns between layouts (picture strip on top, column beside,
strip below, type on colour; `textLayout` in `text.ts`), each with another part of
the photo; «Aufbau» in the slide editor fixes one. «Ganz ohne Fotos» (`noPhotos`)
turns a whole carousel into type on colour, «Ohne Foto» does it for one slide. The cover puts the title straight on the full photo by
default («Mit Balken» in the slide editor brings the box back); text without a box
takes the colour with the most contrast to the rastered pixels beneath it, read
as blended blocks (pink left out)
(`bestTextColor` in `text.ts`, «Auto», overridable). «+ Leerer Post»
starts a post by hand: no article, uploaded photos, typed texts and Dachzeile.
In the slide editor the slide's coarse window («Fenster») is a dashed frame on the preview: drag it to
move it, pull the corner to resize (`spec.win`, 0 … 1 of the picture; `windowGrip`/`dragWindow` in
`text.ts`; the engines place it via `ex.win` in `applyWin` and report it back as `ex.winOut` →
`layer.win`). «Ungerastert» (`spec.winKind: 'klar'`) replaces the coarse film there with the photo
itself: the engine draws no window (`ex.winClear`), the caller paints the photo (`clearPatch`).
The UI is a four-step flow (Artikel → Inhalt → Gestaltung → Vorschau & Export, with an
Instagram feed preview); see apps/front/CLAUDE.md.
«Frage des Tages» (WePublish tag `frage-des-tages`, a PollBlock plus reader
comments) has its own list: question as cover, context, a result slide
(`umfrage`), then the answers as quote slides — invited voices (comment author type
`team`) first, then readers by rating; the first four are switched on.
FdT graphics: «?» filled with the rastered photo on the cover, one context slide
with a big fact (`keyFact`), a 10 × 10 dot grid of the vote (`dotGrid`), answers with
the commenter's own portrait from bajour.ch or a dotted monogram (`initials`), a
stance per answer set by hand (Offen/Ja/Nein), rating dots, «Und du?» on the end.
Interviews (bold questions, answers starting «Name:»; `interview` in the article
payload, `interviewOf` in `wepublish.ts`) become quote slides of the answers with
the question small above and the speaker's portrait from a caption naming them.
Struck-through text is dropped everywhere.
Long texts are never cut off with «…» (`flowText` in `lib/carousel/flow.ts`, decided by the owner): the type gets
smaller down to `MIN_TEXT` (32 px), then the text goes on on another slide after a full sentence, with «1/2 →».
Used by the quote slides (`quotePages`/`quoteBox` in the generator; `whole` is the full text, continuation slides have
`page` > 0 and are edited on the first one) and the Kurz-News text (`newsTextFlow`). New text slides should use it too.
Answers of a «Frage des Tages» go on the slide whole; «Ausschnitt» (`lib/carousel/excerpt.ts`, `keep` = the sentences
that stay) shortens one on purpose, gaps marked «[…]», «Ganze Antwort auf bajour.ch» below. `quoteState` compares the
slide with the original (`full`): whole, shortened or changed by hand. No AI here: a reworded answer is no quote.
`deckNotes` (`flow.ts`) lists what to know before the export: more than 20 slides (Instagram) or 10 (some planners),
texts that end in «…» (`fitText` returns `cut`, collected in `cutSlides` by `draw()`), shortened and changed quotes.
Every slide gets an alt text (`altText` in `text.ts`: picture, then every word on
the slide), copyable per slide or all at once below the caption.
Nothing is stored. Every Claude feature has a no-AI fallback, and the AI buttons
hide themselves when `ANTHROPIC_API_KEY` is not set (`GET /carousel/status`).

- Backend: `apps/directus/extensions/app/src/endpoints/carousel/` (routes, WePublish
  client + normaliser, prompts + answer validation, tests with a real API fixture).
- Frontend: `apps/front/src/components/carousel/CarouselGenerator.tsx` (UI, state,
  canvas), `src/lib/carousel/engine.ts` (raster looks), `src/lib/carousel/text.ts`
  (typed, tested helpers), proxy `src/app/api/carousel/[action]/route.ts`.
- Access: Directus users. Role **Redaktion** (in `schema/`) may only read its own
  profile — enough to sign in and use the generator. Create colleagues in the
  Directus admin with that role.
- The `notes` example of the template is still in the backend and schema; the
  frontend no longer shows it.

## Where does this feature go?

| The change is…                             | Goes to                                                                             |
| ------------------------------------------ | ----------------------------------------------------------------------------------- |
| a new collection, field, relation or role  | Directus admin UI, then `npm run schema:dump` — [apps/directus](apps/directus/)     |
| a calculation, validation or business rule | extension bundle (endpoint or hook)                                                 |
| anything that calls Claude                 | extension bundle, via `shared/claude.ts`                                            |
| something that must run nightly/hourly     | Flow with a Schedule trigger + a custom operation in the bundle                     |
| a screen, a form, a list, a chart          | [apps/front](apps/front/) — MUI components, Apollo for data                         |
| a new query the UI needs                   | `apps/front/src/graphql/*.ts`                                                       |
| a one-off data repair or backfill          | rows only: a one-shot Flow, else `apps/directus/migrations/*.mts` as a last resort  |
| a new environment variable                 | `apps/directus/.env.example` **and** root `.env.example` **and** docker-compose.yml |

A change that spans both apps starts in `apps/directus` — data model first, then the
GraphQL documents in the frontend.

## Cross-cutting conventions

- **Formatter**: Prettier — no semicolons, single quotes, no trailing commas, 2-space
  indent, 110 columns. Enforced by a **root** Husky + lint-staged pre-commit hook
  across the whole tree.
- **No ESLint.** Prettier plus `tsc --noEmit` (`npm run typecheck`) is the gate.
- **TypeScript strict mode** everywhere, plus `noUncheckedIndexedAccess`.
- **UI labels in German, code and comments in English.** Error messages that reach a
  browser are UI labels — German.
- **Node 22.x**, package manager `npm`, in both apps.
- **Tests by default for new logic.** Vitest in the extension bundle, Jest +
  Testing Library in the frontend. Both are wired and run in CI. Skip only with a
  concrete reason (thin glue, framework plumbing, purely cosmetic). Put the rule in
  a pure function next to the wiring and test that — the pattern is everywhere in
  the example feature.
- **Secrets live in the backend.** The frontend holds no API key and no service
  token; it acts as the signed-in user. See [apps/front/CLAUDE.md](apps/front/CLAUDE.md).
- **Keep the CLAUDE.md files current.** After landing a change, update this file
  and/or the app's when the change affects something a future agent would rely on —
  new endpoint, collection, command, env var, pattern, or a fact that is now wrong.
  Skip it for routine fixes, refactors that don't change shape, dependency bumps and
  copy tweaks. When in doubt: would the next agent be misled by the current text?

## Running it

**Everything in Docker** (what deploys, one command):

```bash
cp .env.example .env         # then put your ANTHROPIC_API_KEY in it
docker compose up --build    # or: npm run up
```

**Local development** (fast feedback, three terminals):

```bash
cd apps/directus/extensions/app && npm run dev   # 1. watch-rebuild the bundle — start first
cd apps/directus && npm run dev                  # 2. Postgres in Docker + Directus on the host
cd apps/front && npm run dev                     # 3. Next dev server
```

Start the extension watcher **before** Directus: Directus refuses to start without a
built bundle, and without the watcher your changes are never picked up.

- Frontend: http://localhost:3000
- Directus admin: http://localhost:8055 — `admin@wepublish.ch` / `admin123`

## Starting a new project from this template

The example feature is one collection (`notes`) plus everything that touches it. It
exists to show the patterns end to end. To make the repo yours:

1. Read this file and both app `CLAUDE.md` files.
2. Rename the images/description: root `package.json` (name, description). CI image
   names derive from the repo name automatically.
3. Rename the services in `docker-compose.yml` (and `docker-compose.override.yml`)
   from the `appname-` placeholder to `<yourapp>-directus`, `<yourapp>-postgres`,
   `<yourapp>-front`, and with them both `depends_on` blocks, `DB_HOST` and
   `DIRECTUS_URL`. **This one is load-bearing, not tidiness.** Compose gives every
   service a network alias equal to its name, and a PaaS that hosts several stacks
   puts every stack that owns a domain on one shared Docker network — so two
   projects that both kept `directus` publish the same alias, and
   `http://directus:8055` round-robins between them. Half the requests then reach
   the other project's Directus, which answers `400` (its database has none of your
   collections) or `403 INVALID_TOKEN` (it signs with a different `SECRET`), while
   the other half succeed. The name cannot be derived from an environment variable:
   Compose validates service keys before interpolating. If the PaaS binds domains to
   a service by name (Dokploy does), update those in the same change or the
   hostnames stop routing.
4. Delete the example, in this order:
   - `apps/front/src/components/Note*.tsx`, `apps/front/src/graphql/notes.ts`,
     `apps/front/src/lib/notes.ts` (+ tests), `apps/front/src/app/api/notes/`
   - `apps/directus/extensions/app/src/endpoints/notes-summary/`,
     `.../hooks/notes-normalize/`, `.../operations/notes-summarize-pending/`, and
     their entries in `apps/directus/extensions/app/package.json`
   - `notes` from `apps/directus/extensions/app/src/types/schema.ts`
   - the `notes` collection itself: delete it in the admin UI, then
     `npm run schema:dump` — it lives in `apps/directus/schema/snapshot/`, not in a
     migration
5. Keep `shared/claude.ts`, `shared/env.ts`, `shared/http.ts`, the auth/session and
   proxy code in `apps/front/src/lib`, and `AppShell`/`LoginForm` — that is the
   scaffolding, not the example.
6. Build your first feature by copying the shape of what you deleted — but start its
   data model in the admin UI and `npm run schema:dump`, not in a migration. The repo
   ships with no migrations at all, and a healthy project keeps it that way.
7. By default, work on the 'main' branch. Only if it is really needed create a new
   branch. Only the main branch is deployed on Dokploy.

## Deployment

Images are published to GHCR, named after the repository:

- **Staging** — a push to `main` rebuilds only the app whose `apps/<app>/**` changed:
  `ghcr.io/<owner>/<repo>-backend:main`, `ghcr.io/<owner>/<repo>-front:main`.
- **Production** — a `v*` tag builds **both** images in lockstep:
  `…-backend:production` and `…-front:production`.

One reusable builder ([publish-docker-image.yml](.github/workflows/publish-docker-image.yml))
takes a build `context` and image `tags`; the per-app workflows call it with path
filters. [verify.yml](.github/workflows/verify.yml) typechecks, tests and builds both
apps on every push and PR. GitHub only reads workflows at the repo root, so both
apps' pipelines live in `.github/workflows/`.
Every caller of the builder grants `packages: write` itself — without it the run ends
in `startup_failure`. verify.yml also runs `prettier --check` over the whole tree, so
format before pushing (`npx prettier . --write`). [code-review.yml](.github/workflows/code-review.yml)
(Gemini) skips itself while no `GEMINI_API_KEY` secret is set. A red workflow mails the
repo owner on every push — keep all of them green.

On a server, deploy the same `docker-compose.yml` with real values in `.env`
(`KEY`, `SECRET`, `DB_PASSWORD`, `ADMIN_PASSWORD`, the public URLs) and a reverse
proxy in front for TLS.

**This project ("carousel") on Dokploy** (apps.bajour.ch, project _Bajour_,
environment _production_): compose service `carousel`, built from `docker-compose.yml`
on `main` via the GitHub provider `dominik-asche`; a push to `main` redeploys
automatically. Domains (Let's Encrypt): `carousel.apps.bajour.ch` → `carousel-front:3000`,
`carousel-admin.apps.bajour.ch` → `carousel-directus:8055`. The environment (secrets,
`ANTHROPIC_API_KEY`) is kept in Dokploy, never in the repo. Renaming a service in the
compose file means updating the Service Name of its domain in Dokploy in the same change.

## Things to know before editing

- **Not an npm workspace.** No hoisting, no shared `node_modules`. Always `cd` into
  `apps/directus` or `apps/front` first. The root `npm install` only installs the
  pre-commit tooling — never add app dependencies to the root `package.json`.
- The extension bundle is a **third** npm package with its own `node_modules`:
  `apps/directus/extensions/app`. Its `package-lock.json` is committed and
  `npm run build` installs it with `npm ci` — so a dependency change means running
  `npm install` inside the bundle and committing the lockfile, or the build fails.
- Directus is pinned to **11.x** on purpose. `directus-sync` (schema-as-code) has no
  Directus 12 release, and the bundled `ts-typegen` module declares
  `host: ">= 10.10.0 < 12.0.0"`. Check both before bumping the major.
- The pre-commit hook is installed at the git root (`.husky/`).
- Never commit any `.env`. The root `.env` configures Docker; `apps/directus/.env`
  and `apps/front/.env.local` configure local development.
