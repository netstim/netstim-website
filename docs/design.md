# Design

A quiet university-lab site. Inter (self-hosted), ink `#2f3437`, action blue `#2b5c8a`, the Netstim mark in
its own blue and teal. The tokens live in `assets/css/base.css`; `check-design.py` guards the palette.

## Rules

- **No template look.** No black hero cards, giant tightly tracked headlines, pill-button pairs, walls of
  big words, logos floating on large coloured plates, or 3D effects. Real photos and real figures instead.
  There are two exceptions. The book: its cover is shown as a real object (`.book3d`: front, page edges,
  back, a slight turn, a soft shadow), on Home and on /book/. And Home as a story (below), which the owner
  asked to be the one page that surprises.
- **Say it once.** A sentence lives on one page. Other pages link to it.
- **Few words.** Plain sentences, American spelling, no hype. A section on Home is a title, a picture and
  one line.
- **A warm, very light gray ground.** Every page and its header stand on `--bg` (#f8f8f6), not on white, so that what is
  white (covers, figures, the book) stands out; bands, plates and fields are one step darker (`--surface`).
- **Calm type and shape.** Page titles 34–46px with light tracking (no tight, giant headlines); corners 6, 8
  and 12px (`--r-sm/md/lg`): soft, never fully square, never bubbly. On Home, the page's ground and soft-gray sections
  alternate (Research, the covers, and Community sit on the gray band).
- **The Home opening** leads with the lab's name. The name (the page's heading) is the large line, 34–44px
  on a phone and up to 62px on a desktop, with the place under it in gray; then one or two sentences in ink (`hero.text`)
  and the two links. No tagline: the owner found a field line between the name and the sentences added nothing. The name is the one
  place where the site sets type this large (weight 540, never tracked out). The pictures are real photos and the
  lab's own renders in one frame, where the people and the work take turns by a slow crossfade every few
  seconds (`assets/js/main/banner.js`). `hero.layout: picture` puts the frame first: on a phone a square
  from edge to edge right under the header, the words after it; from 768px a 4:3 frame in the right column
  of the page container (12px corners on all sides), aligned with the header and sections below, with the
  words beside it at mid-height. A small
  pause button sits in the frame's lower right corner; nothing changes under reduced motion or without
  scripts, where the first picture stands. No words on the pictures, no zoom, no arrows or dots. Photos
  must belong together (the same people and light, the lab's own renders on their light ground); stage-lit
  congress photos do not go beside them.
  Until the owner has chosen, `hero.layout` also offers `statement` (the words first, then a 3:2 frame with
  every photo in turn: edge to edge on a phone, at the left with the sentences at its right on a desktop)
  and `duet` (the team photos in a 3:2 frame with the silent Lead-DBS loop as a smaller frame over its
  lower right corner).
- **Home as a story** (`view: story` in `content/_index.md`; the earlier `/story/` address remains available).
  The owner asked for a page with a wow effect, so this one page leaves the quiet frame of the rest. It has two
  halves: the brain, told in the dark in one live picture, and a light page that comes up over it with what the
  lab makes and who it is. It is one page for a phone and a desktop; `scripts/story/README.md` gives the rules in
  full ("The brain", "The light page", "In a wide window"). In short:
  - **The page flows.** All words move with the finger or the wheel, one to one. Nothing is pinned, snaps, or has to
    be worked through. On a phone what is drawn goes along with the scroll, and back with it. In a wide window only the
    brain does, softly; what is on the light page is set off by the scroll and plays by itself.
  - **One picture of the brain**, on a phone as large as the window and behind the words, in a wide window beside them and whole.
    It never cuts: the electrode goes in, the question lights what is stimulated, the FOCUS atlas grows out of that
    place, then the connectome, then what of it the electrode reaches, then the circuits of four symptoms. The
    question's second line is written by hand once the first has been read, and both go together (a single-line script, with the masthead of "The Spark"
    the only type on the site besides Inter and the serif of the news). A mouse turns the brain a few
    degrees. On a phone the picture keeps its place over the words and does not go up and down with the chapters. From the atlas on one sees the whole of it there too, between the header and the words. Its words
    never lie on it: they go line by line under its lower end. Fibers and the field shine a little into the dark around them; the MRI does not. Every picture is traced while its words come in, and the light page follows the last words at once.
  - **On the light page every chapter is told in one way:** its name, a sentence, one thing to look at, a link. In a
    wide window the words stand at the left and the thing beside them, from the same upper edge on. A hairline with a short dark
    beginning stands between two chapters, on a phone too; only the journal covers and the news are as wide as the page. No tiles, no grounds of
    their own; only the news has an outline, because it is a front page. The two smaller things, the podcast and the journal club, share one row:
    the picture first (their own logos, as they are), and under it
    name and words as one text. Play is in the logos themselves: the podcast's cable is plugged into one of its guests, who take turns, and lights its lamp
    (sixteen portraits at once, as a grid or a ring, were clutter); the club's cup can be stirred.
  - **Few sizes.** A chapter's name is a heading (`--head`), the same in the dark and on the light page, over its small gray
    sentence (`--say`). (In the dark they once had one size: beside so large a picture the names looked like captions.)
    Large are only the institute's name, the question, the two numbers of Lead-DBS and the invitation at the end.
  - **The chapters come in the order of the menu**, which is also what other labs' sites do: research (the dark half and
    Lead-DBS), publications and book, people, news, community. The page ends with the invitation, "Get in touch",
    beside the campus, whose two names say where the lab is, and small over the footer with the funders.
  - **Links have an arrow and no line**; the line comes under the pointer. Links within a text keep theirs.
  - **One button**, "Join the lab". And no header on the first screen, whose large line says what its logo
    says: it comes with the scroll, the mouse or the keyboard.
  - **The book can be read.** In a wide window it opens to its Contents, and who wants to read on leafs with a click
    on a page, the buttons under it or the arrow keys. On a phone it is one page at
    a time, as wide as the column, its lines set again in a type that can be read there; a swipe turns it too.
  - **A guest can be heard.** A guest's portrait offers "Play episode" under the pointer. The episode
    then plays in a small player that stays at the foot of the window while the reader goes on, with
    the transcript, in which the sentence being said is marked and a click on a sentence plays from
    there. The sound is Spotify's player, loaded only after that click.
  - **The symptom circuits are pictures, not data.** Their atlas must not be published, so the page gets
    one picture of each tract from a single point of view and shows it in front of an MRI; the camera
    comes to rest there first, because a picture fits one point of view only. Never serve
    those tracts as streamlines, and never from more than that one view (`scripts/story/README.md`).
  - **The news is not written twice.** The front page is made from the newest posts when the site
    is built: headline, date, first picture and first lines. A new post becomes its lead.
  - **The first screen does not wait.** It opens on a still, from which the live picture takes over where it lies; the
    rest of the brain (1.2 MB) is fetched while one reads, everything on the light page as it comes near.
  - **Say what a picture is.** Each has its source behind an "i". Colors are the atlases' own; the connectome is
    colored by direction. `scripts/story/README.md` lists what is done to the data.
  - **Without scripts, with less motion and without WebGL 2** every chapter has its still, the handwritten line is
    there whole, the book is its cover, and the campus a drawing from its final view.
- **Home on a phone** keeps each section short: Research is three compact rows (the words at the left, the
  figure as a small square at the right) and not three full-width pictures; the news rows have their
  pictures at the left.
- **Reading pages** (`article: true` in front matter, and every news post) are one centered column of 672px.
  Section headings are modest (22–26px).
  - **Figures stand out of the column.** A picture, slideshow or video is up to 840px wide (84px beyond
    the text on each side), centered on the text. With less room it takes what the page has; on a phone
    it is the column, inside the page margin. An audio player stays in the column.
  - **A picture is never scaled up.** It is shown at its `width` and no larger, so a small one stays
    small and centered. An upright picture gets a smaller `width` so that it is not taller than about
    680px (Markdown images do this themselves). The size is known before the file loads; the text does
    not jump.
  - **A picture keeps its own ground.** No plate, frame or white backing is added. Corners are rounded
    (12px).
  - **Captions** are centered under the picture, 14px, muted, no wider than the text. In Markdown the
    caption is the image title: `![What it shows](media/file.jpg "Caption")`.
  - **Small pictures stay small.** A picture the old site set beside the text (portrait, cover, logo) is
    part of the column up to 1199px (at most 300px wide) and stands in the right margin from 1200px.
    Where the right margin is taken by small pictures, the figures beside it keep to the column.
  - A click on a picture opens the image viewer whenever the viewer has more to show than the page.
- **Research pages** lead with figures (`assets/css/research.css`).
  - **The overview** is the title, two sentences in ink and four areas in two groups, all on one grid of
    twelve columns (24px between them). Every figure is the same plate: 4:3, 12px corners, soft gray on
    the page's ground and the page's ground on the gray band, its caption (13px, gray) 12px under it. A picture fills
    the plate; a figure drawn on white or an upright one is shown whole inside it (`drawing: true`, see
    `docs/editing.md`). The research areas are
    rows: the text in columns 1–5, on the line of the page title, and the plate in columns 7–12; the text
    is top-aligned, the capitals of the title on the top of the plate. Rows are not mirrored. The methods
    and software stand on a soft-gray band under a heading: two abreast, six columns each, so the second
    starts on the line of the plates above; plate, title, question, text and links of the two share
    their lines, and the text keeps to five columns. An area has the same parts everywhere: the title
    (32px in a row, 26px in the pair), the open question in medium weight (20px), one short paragraph
    (17–18px) and one line of links (the subject page, or a topic of the Publications page). Nothing
    else: no labels above titles, no paper or people lists (those are on the subject pages and on
    People), no video stills. From 700px to 1023px a row is six columns of text and six of plate. On a
    phone everything is one column in the order title, question, plate, caption, text; an upright figure
    gets a square plate, and the links are ruled rows with the arrow at the right. It does not repeat
    Home's three card pictures.
  - **A subject page** opens with the title, one sentence and one wide picture (16:7; a flat drawing on
    white is shown whole in the same soft-gray frame). The
    picture may be a silent loop instead (Lead-DBS): a self-hosted MP4 with a still, muted, playing only
    while it is on screen, with a round pause button in its corner; a visitor who asks for reduced motion
    gets the still and the button. One loop on a page at most. Below, each
    section's heading stands in the left third under a hairline that crosses the page, and its text (at
    the reading measure), pictures, lists and tables in the right two thirds; under 1024px it is one
    column. The page ends with its key papers, its people and the other subject pages as ruled links.
  - Short sections, lists and a table instead of long paragraphs. Every picture is the lab's own figure
    with a caption; nothing is drawn to stand in for one. Prefer the lab's large Lead-DBS renders (sharp,
    1600px or wider, a calm background) to screenshots and slides; a caption says what the picture shows
    and names a paper only when that is certain.
- **Metadata has its own look.** Dates, places, times and roles get an icon (`layouts/_partials/icon.html`)
  and a muted label, not a sentence.
- **Navigation:** a solid 72px header (60px on a phone) that lines up with the page: the logo (46px) over
  the content's left edge, five items in 16px ink at the right. An item with pages under it (`children:` in data/nav.yaml) opens a sheet: the header's
  surface drawn down across the window, the pages in 24px under the menu, the page dimmed below. No
  arrows for a mouse (they show on touch screens and on keyboard focus); the current section is
  underlined in the Netstim teal; on a phone the items are groups that unfold. No tab bars, no floating menu cards.
  The header has no line under it, also when the page scrolls. A section page links its own pages in
  the page (the Research themes; one quiet line under the Publications title, front matter `also:`).
  Deeper pages show a small breadcrumb. The footer is one line on the page's own
  ground: the name, a hairline, the email, the profiles, Imprint and Privacy as words, the year (three short lines on a
  phone). No dark block, no icons. It does not repeat the header menu.
- **Links stay in the text.** No stacks of "Learn more about X" under a paragraph that already links X.
- **Community** is one row per series under a hairline: the picture in the left third (a flyer as the sheet it is, opening in the image viewer; a logo as it is, with no plate), and in the right two thirds a small kicker, the title, one line, the facts as property rows and, for the journal club, its three newest sessions. No cards.
- **Jobs** is built like a subject page: the title, one sentence (no open positions) and the wide group photo with its credit; then sections with the heading in the left third under a hairline and the content in the right two thirds (one column under 1024px). Like the Hsu lab's page it is practical and short: one paragraph on the lab (linking Research rather than repeating it), then how to apply with a short list of what to send. Open positions are ruled rows that run to the page's right edge (title, a gray line, an arrow). The address to write to is shown as the address itself, underlined. No status chip, no button, no cards.
- **Publications** is one list in two parts on one grid: a narrow column at the left (240px: the picture, the year, the journal) and the paper at the right, so every title on the page starts on the same line. Type leads, pictures accompany. Selected papers: a row each, the paper's own picture at the left (3:2, 8px corners; a journal cover is shown whole on the soft-gray frame), then the title (20–24px, its capitals on the top of the picture), the authors and the journal and year; a plain link at the heading's right jumps to the full list. All papers: one row per year (the year in 22px, how many papers, a plus) that opens and closes; the newest year is open. A paper is the journal in gray italics at the left, the title in ink and the authors as "Horn A" in gray, under a hairline; the lab's own people stand in ink at the same weight, nothing is bold. Above the years one row of two plain fields: the filter box and the topics as a native select; both search every year, and a year then says "2 of 32". "Open all years" is a text link under the list. On a phone it is one column: the first five selected papers keep a small picture at the left and a "Show 4 more" text button shows the rest; the topics stand beside the "All papers" heading and the filter box under them; in a paper the journal moves under the authors. No cards, no chips, no grid of pictures in the lists, no paper without a picture among the selected, no icons, no arrow after each title.
- **Publications, the covers and the Metrics view.** The journal covers (`data/covers.yaml`) stand as a small wall at the right of the title: two rows of 58–64px covers, the wall's foot on the line of the view switch, from 1200px; under that they are one row above the switch that scrolls sideways. A cover opens the image viewer; the wall is one Tab stop. A cover names the article it belongs to (`article` in the data): under the pointer, or with the keyboard on it, a box beside the cover shows the article's title, authors, year and the issue, with a link to the article (the pointer can go into the box, the Tab key too, Escape puts it away); a finger gets no box, and for everyone the image viewer prints the article with its link under the cover. The same holds for the covers on Home and in the story. The switch (Selected, All, Metrics; `?view=all`, `?view=metrics`) is the page's only tab control. Metrics is four parts on the page's grid, each heading in the left column under a hairline: three figures in display size (papers, citations, h-index); citations and papers per year as two bar charts; the citation network; the ten most-cited papers as ruled rows. Under them one line names the source and its date (OpenAlex).
  - **One data colour.** Charts and network use `--data` (#00789a: the Netstim teal moved to where it passes the palette checks) and gray; numbers and labels stay in ink. Bars are at most 24px wide with a 4px round top, on hairlines with few labels: the highest and the newest bar carry their number, the running year is lighter and the note under the charts says so. A bar gives its number under the pointer and by the arrow keys. The charts are drawn from a real table on the page, which a text button unfolds and which is what shows without scripts.
  - **The network** is one canvas on the gray plate: a dot per paper, placed by its year (left to right; newest at the top on a phone) and sized by its citations; small gray dots are the most-cited papers of others that cite the lab's. Lines are faint; a dot under the pointer or a tap brings its lines and its neighbours forward and shows the paper in a card, a click holds the card with one link (to the paper's row in the list, or to the citing paper). The topic select tints the papers of one topic. The dots settle once and then stand still (at once under reduced motion); nothing moves by itself afterwards. No second colour, no legend box beyond the two keys, no zoom, no physics toy.
- **A person's own page** (Andreas Horn) is not a CV dump: the name and one role line; the portrait at the left with the email address and the profile links under it as two icon rows, the biography beside it at reading size. Then sections with the heading in the portrait's column under a hairline that crosses the page: the awards first, as large ruled rows; positions and education along a rail (a filled dot for a position still held); publications and press as plain ruled rows. Every list keeps its years in one narrow column; a row that links ends in an arrow (↗ to another site), nothing in the lists is underlined. No cards, no icons for profile sites.
- **Funders** are their own logos in one full tone (ink, the past ones too), as outlines and at sizes that look alike, so that ten marks of ten houses are one quiet row; `scripts/funder_logos.py` makes them from the funders' files. They stand small over the footer. From 1100px there are two rows, "Funded by" and "Previously", each beside its word. Under that all of them are one line, which goes softly over the window's edges and passes by at 26px a second; the finger or the pointer on it holds it, it can be pulled along, and the keyboard brings each logo to the margin. With less motion or without scripts it scrolls sideways. No faded logos, no grid, no boxes. Each links to the funder.

## Mechanics

- Hover styles only inside `@media (hover: hover)`. Transitions only on `transform`, `opacity` or `filter`.
  No gradients, no remote CSS. Reduced motion has its own branch.
- Every page works at 320px without sideways scrolling. The site has one light theme; only the first half of
  the Home story is dark, and brings its own colors.
- Images come from `assets/media/` through `layouts/_partials/picture.html` (WebP sizes); decorative images
  get `alt=""`, figures get a real alt text and a caption.
- Hugo concatenates the CSS of the page's family (`layouts/_partials/page-family.html`), minifies and
  fingerprints it; scripts are ES modules from `assets/js/bundles/`. All page-load files use SRI.
- Menus, search, the image viewer and the person dialog are native dialogs with visible focus, focus
  wrapping and scroll locking. Controls are at least 44px tall on touch screens.
- Third-party players (YouTube, Vimeo, Spotify, Libsyn) load only after a click; the CSP in the
  `.htaccess` allows only those frame hosts.
