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
- **Calm type and shape.** Page titles 34–46px with light tracking (no tight, giant headlines); corners 6, 8
  and 12px (`--r-sm/md/lg`): soft, never fully square, never bubbly. On Home, white and soft-gray sections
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
- **Home as a story** (a draft at `/story/` until the owner has chosen; `view: story` in `content/_index.md`
  makes it Home). The owner asked for a page with a wow effect, so this one page leaves the quiet frame of
  the rest: the opening, Research, the covers, the book, the news, the podcast, the journal club, People
  and the place become one scroll.
  - **A step is a few words and one thing to look at.** That thing fills the window under the header and
    stays there while the words pass over it; then the next one fades in over it. Never two pictures that
    take turns within a step.
  - **Everything is tied to the scroll.** Nothing runs on a timer, and scrolling back runs it backwards.
    The live pictures follow the scroll with a short glide; from a mouse they also turn a few degrees.
  - **The things**, in order: the opening render (the right part of the window from 900px, a band under
    the header on a phone); the electrode film, which opens from that part to the whole window and is
    moved through by the scroll, never played, its words on a card; the question, large on black, and
    after it a second line in another voice, which the scroll writes out by hand, stroke by stroke (a
    single-line script, the one place on the site that is not set in Inter); three pictures that the browser draws itself
    (`assets/js/story/gl.js`): the FOCUS nuclei and tracts and a connectome that grows outward from the
    subthalamic nucleus, as one continuous camera turn, which then comes to rest for the circuits of four
    symptoms: they grow out of the subthalamic nuclei one after the other, with their names beside them;
    a Lead-DBS render; the journal covers, which fly in from the depth of the page and settle into a wall;
    the book, which comes to the middle of the window and opens to its title page; the three newest news
    posts as newspapers ("The Spark") that land on a desk; the podcast's logo, whose plug draws the cable
    out of the lamp before the lamp goes on, and its guests, who arrive one by one; the journal club's
    logo, which is put together (the cup, the coffee poured, the brain in the foam, the electrode, the
    lettering); the team photo, shown whole; and the campus, which is drawn building by building while
    the view comes round and closer.
  - **The scroll never has to be worked through.** The book opens and the scroll goes on: its size leaves
    the window's edges free, so one sees that the page continues. Who wants to read its Contents leafs
    with a click on a page, the arrow keys or the buttons under it; the cross there goes on to the next
    step.
  - **A guest can be heard.** A guest's portrait offers "Play episode" under the pointer. The episode
    then plays in a small player that stays at the foot of the window while the reader goes on, with
    the transcript, in which the sentence being said is marked and a click on a sentence plays from
    there. The sound is Spotify's player, loaded only after that click.
  - **The symptom circuits are pictures, not data.** Their atlas must not be published, so the page gets
    one picture of each tract from a single point of view and lays it over the connectome; the camera
    stands still while they are on show, because a picture fits one point of view only. Never serve
    those tracts as streamlines, and never from more than that one view (`scripts/story/README.md`).
  - **The news is not written twice.** The newspapers are made from the three newest posts when the site
    is built: headline, date, first picture and first lines. A new post replaces the oldest paper.
  - **Everything is fetched when the page opens**, in the order of the story (the film, the data of the
    live pictures, every picture), so nothing has to load as the reader arrives. With the browser's data
    saver on, each thing waits until it is near.
  - **On a phone** the words stand at the bottom of the window and their picture above them. The picture
    gets the room the words leave (a shorter band over longer words, fewer rows of guests), and the choice
    between the story and the plain page is made once for a width, since a phone's height changes while
    scrolling as the browser's bars come and go. At the end of a step the words go as they begin to
    move, before they would ride up over their picture.
  - **Black scenes.** The question and the three live pictures are black in both themes; the header turns
    black with them and back. Their words are light, and the picture is dimmed where the words stand.
  - **Say what a picture is.** Each live picture has a caption that names its source, and for the
    connectome that it is a sample. Colors are the atlases' own; the connectome is colored by direction.
    `scripts/story/README.md` lists what is done to the data.
  - **Without scripts, under reduced motion, and in a window too low** (under 560px high on a desktop, a
    phone on its side) the story is a plain page: each text beside its picture, the live pictures as
    stills, the handwritten line whole, the book as a row of pages that scrolls sideways, the newspapers
    side by side, the logos whole, the campus as a drawing from its final view. The same stills stand where a browser has no WebGL 2 (`assets/css/story.css`,
    `assets/js/home-story.js`).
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
    (12px). In the dark theme pictures are dimmed a little, so a figure drawn on white reads as a quiet
    light plate.
  - **Captions** are centered under the picture, 14px, muted, no wider than the text. In Markdown the
    caption is the image title: `![What it shows](media/file.jpg "Caption")`.
  - **Small pictures stay small.** A picture the old site set beside the text (portrait, cover, logo) is
    part of the column up to 1199px (at most 300px wide) and stands in the right margin from 1200px.
    Where the right margin is taken by small pictures, the figures beside it keep to the column.
  - A click on a picture opens the image viewer whenever the viewer has more to show than the page.
- **Research pages** lead with figures (`assets/css/research.css`).
  - **The overview** is the title, two sentences in ink and four areas in two groups, all on one grid of
    twelve columns (24px between them). Every figure is the same plate: 4:3, 12px corners, soft gray on
    the page's white and white on the gray band, its caption (13px, gray) 12px under it. A picture fills
    the plate; a figure drawn on white or an upright one is shown whole inside it (`drawing: true` is
    turned around in the dark theme; `drawing: light` stays a light plate there). The research areas are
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
    white is shown whole in the same soft-gray frame, and the dark theme turns its lightness around). The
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
  Deeper pages show a small breadcrumb. The footer is dark and short: address and email, three social
  icons, and the lab-members, imprint and privacy links. It does not repeat the header menu.
- **Links stay in the text.** No stacks of "Learn more about X" under a paragraph that already links X.
- **Community** is one row per series under a hairline: the picture in the left third (a flyer as the sheet it is, opening in the image viewer; a logo as it is, with no plate except the light one the dark theme needs), and in the right two thirds a small kicker, the title, one line, the facts as property rows and, for the journal club, its three newest sessions. No cards.
- **Jobs** is built like a subject page: the title, one sentence (no open positions) and the wide group photo with its credit; then sections with the heading in the left third under a hairline and the content in the right two thirds (one column under 1024px). Like the Hsu lab's page it is practical and short: one paragraph on the lab (linking Research rather than repeating it), then how to apply with a short list of what to send. Open positions are ruled rows that run to the page's right edge (title, a gray line, an arrow). The address to write to is shown as the address itself, underlined. No status chip, no button, no cards.
- **Publications** is one list in two parts on one grid: a narrow column at the left (240px: the picture, the year, the journal) and the paper at the right, so every title on the page starts on the same line. Type leads, pictures accompany. Selected papers: a row each, the paper's own picture at the left (3:2, 8px corners; a journal cover is shown whole on the soft-gray frame), then the title (20–24px, its capitals on the top of the picture), the authors and the journal and year; a plain link at the heading's right jumps to the full list. All papers: one row per year (the year in 22px, how many papers, a plus) that opens and closes; the newest year is open. A paper is the journal in gray italics at the left, the title in ink and the authors as "Horn A" in gray, under a hairline; the lab's own people stand in ink at the same weight, nothing is bold. Above the years one row of two plain fields: the filter box and the topics as a native select; both search every year, and a year then says "2 of 32". "Open all years" is a text link under the list. On a phone it is one column: the first five selected papers keep a small picture at the left and a "Show 4 more" text button shows the rest; the topics stand beside the "All papers" heading and the filter box under them; in a paper the journal moves under the authors. No cards, no chips, no grid of pictures in the lists, no paper without a picture among the selected, no icons, no arrow after each title.
- **Publications, the covers and the Metrics view.** The journal covers (`data/covers.yaml`) stand as a small wall at the right of the title: two rows of 58–64px covers, the wall's foot on the line of the view switch, from 1200px; under that they are one row above the switch that scrolls sideways. A cover opens the image viewer; the wall is one Tab stop. A cover names the article it belongs to (`article` in the data): under the pointer, or with the keyboard on it, a box beside the cover shows the article's title, authors, year and the issue, with a link to the article (the pointer can go into the box, the Tab key too, Escape puts it away); a finger gets no box, and for everyone the image viewer prints the article with its link under the cover. The same holds for the covers on Home and in the story. The switch (Selected, All, Metrics; `?view=all`, `?view=metrics`) is the page's only tab control. Metrics is four parts on the page's grid, each heading in the left column under a hairline: three figures in display size (papers, citations, h-index); citations and papers per year as two bar charts; the citation network; the ten most-cited papers as ruled rows. Under them one line names the source and its date (OpenAlex).
  - **One data colour.** Charts and network use `--data` (#00789a, dark theme #3ea9c4: the Netstim teal moved to where it passes the palette checks on both grounds) and gray; numbers and labels stay in ink. Bars are at most 24px wide with a 4px round top, on hairlines with few labels: the highest and the newest bar carry their number, the running year is lighter and the note under the charts says so. A bar gives its number under the pointer and by the arrow keys. The charts are drawn from a real table on the page, which a text button unfolds and which is what shows without scripts.
  - **The network** is one canvas on the gray plate: a dot per paper, placed by its year (left to right; newest at the top on a phone) and sized by its citations; small gray dots are the most-cited papers of others that cite the lab's. Lines are faint; a dot under the pointer or a tap brings its lines and its neighbours forward and shows the paper in a card, a click holds the card with one link (to the paper's row in the list, or to the citing paper). The topic select tints the papers of one topic. The dots settle once and then stand still (at once under reduced motion); nothing moves by itself afterwards. No second colour, no legend box beyond the two keys, no zoom, no physics toy.
- **A person's own page** (Andreas Horn) is not a CV dump: the name and one role line; the portrait at the left with the email address and the profile links under it as two icon rows, the biography beside it at reading size. Then sections with the heading in the portrait's column under a hairline that crosses the page: the awards first, as large ruled rows; positions and education along a rail (a filled dot for a position still held); publications and press as plain ruled rows. Every list keeps its years in one narrow column; a row that links ends in an arrow (↗ to another site), nothing in the lists is underlined. No cards, no icons for profile sites.
- **Logos** (funders) sit centered without boxes: a small line and the current funders, then a second small line and the past funders smaller and lighter. They are gray at rest and take their color on hover and focus; each links to the funder.

## Mechanics

- Hover styles only inside `@media (hover: hover)`. Transitions only on `transform`, `opacity` or `filter`.
  No gradients, no remote CSS. Reduced motion has its own branch.
- Every page works at 320px without sideways scrolling, and in the dark theme (`[data-theme="dark"]`,
  set by the button in the header, following the system until changed).
- Images come from `assets/media/` through `layouts/_partials/picture.html` (WebP sizes); decorative images
  get `alt=""`, figures get a real alt text and a caption.
- Hugo concatenates the CSS of the page's family (`layouts/_partials/page-family.html`), minifies and
  fingerprints it; scripts are ES modules from `assets/js/bundles/`. All page-load files use SRI.
- Menus, search, the image viewer and the person dialog are native dialogs with visible focus, focus
  wrapping and scroll locking. Controls are at least 44px tall on touch screens.
- Third-party players (YouTube, Vimeo, Spotify, Libsyn) load only after a click; the CSP in the
  `.htaccess` allows only those frame hosts.
