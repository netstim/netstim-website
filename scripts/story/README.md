# What the Home story draws, and where it comes from

The Home story (`layouts/_partials/home-story.html`, a draft at `/story/`) shows several things that are
made from the lab's own data or from other people's material. None of them is made by the site build: each
is made once by a script in this folder, and the file it writes is committed in `assets/media/` (or
`data/`). Run a script again when its source changes. The one thing the build does make is the newspaper of the
news: its stories are the newest posts in `content/posts/`, so it changes with every new post.

**The symptom circuits are pictures, on purpose.** The atlas they come from (Rajamani 2023) must not be
published: no file with its streamlines or coordinates may be in this repository or on the site. So
`draw_circuits.py` reads the atlas where it is installed and writes only one picture of each tract, all
taken from a single point of view, from which the tracts cannot be rebuilt in space. The page shows these
pictures in front of an MRI, and its camera comes to rest at that point of view before they appear. Do not add a
script that writes the tracts as data, and do not render further views of them for the site.

| What the page shows | File in `assets/media/` | Made by | From |
| --- | --- | --- | --- |
| The brain, drawn live: nuclei and the electrode on a slice of an MRI, the FOCUS atlas, a normative connectome, what of it passes the electrode, and the symptom circuits, both in front of another slice | `story/near.bin`, `atlas.bin`, `atlas-right.bin`, `wiring.bin` (1.4 MB together), `story/*.webp` (0.3 MB) | `prepare_scene.py`, `prepare_wiring.py`, `other_side.py`, `blender_light.py`, `light_strands.py`, `pack_scene.py` (with `one_side.py`) | the FOCUS atlas's public web export (68 of its surfaces, and what is seen of the streamlines of both sides); the normative connectome dTOR-985, from 985 people of the Human Connectome Project (Elias et al. 2024, CC0): what is seen of the left half of its streamlines within the white matter, and 170 of those that pass the electrode's active contact; the white and gray matter of the MNI152 NLIN 2009b template as Lead-DBS has them, only to cut the streamlines; the 100 micron 7 T MRI of Edlow et al. 2019 (OpenNeuro ds002179, CC0); the electrode's materials of github.com/netstim/neurodevices; `story-circuits.png` |
| The symptom circuits | `story-circuits.png` (1.1 MB: four pictures in one sheet; the page gets a smaller one, `story/circuits.webp`) and `data/story_circuits.json` (the point of view, where the pictures lie in it, the tracts' names and colors) | `draw_circuits.py` | Lead-DBS atlas "DBS Symptom Network Mapping Atlas (Rajamani 2023)", folder `midline`: the tremor, bradykinesia, rigidity and axial tracts, every streamline drawn into a picture. No streamline is written |
| The first picture, from which the live one takes over (on a phone, and in a wide window), the stills for where it is not drawn, and one for each symptom | `story/start.webp`, `story/start-wide.webp`, `story/still-*.jpg`, `story-symptom-*.jpg` | `render_stills.mjs` | the same files, drawn once by the page's own code |
| Where Lead-DBS has been downloaded | `story-world.json` (22 kB, drawn year by year), `story-world.svg` (its last state) | `draw_world.py` | the Lead-DBS website's `data/downloads.json` (downloads by month and country) and its `world-110m.json` (Natural Earth, public domain) |
| The pages the book opens to | `data/book_contents.yaml` | `book_contents.py` | the book's PDF: its Contents, pages v to xii, as text |
| The campus drawing | `story-campus.svg` (the drawing from one view: without scripts), `story-campus.json` (the same buildings and streets as numbers, 40 kB: the page draws them itself while its view comes round, `assets/js/story/campus.js`) | `draw_campus.py` | OpenStreetMap: building outlines and heights on the hospital's grounds; the LFI building (13) and the Forum (42) are filled and named |
| The podcast's logo | `story-podcast-logo.svg` | `trace_logo.py` | the podcast's own logo file (a PNG from stimulatingbrains.org) |
| The podcast's guests | `podcast/NN-name.jpg` | by hand | each episode's picture on stimulatingbrains.org, cut to a square of 360px around the face (`NN`: the episode's number) |
| What the podcast player plays and shows | `podcast/NN-name.json`, beside each portrait (65 to 160 kB) | `podcast_episodes.py` | each guest's episode page on stimulatingbrains.org (`episode` in `content/_index.md`): the title, the episode's id at Spotify and the transcript with the start of every sentence |
| The newspaper's masthead, "The Adaptive Times" | `static/fonts/chomsky-masthead.woff2` | FontTools | [Chomsky 2.3](https://github.com/ctrlcctrlv/chomsky) by Fredrick Brennan, licensed under the SIL OFL |
| The lab's former masthead (archived) | `the-spark.svg` | `trace_spark.py` | the lab's own lettering (`thespark_logo.png`, black on a clear ground) |
| The journal club's logo, in parts | `story-latte-cup.svg`, `story-latte-name.svg` | `trace_latte.py` | the club's logo as it stands on its page (`5d84ece1bc6e-Stimulate_logo-2-1500x430.png` in `assets/media/`) |
| The letters of the question's handwritten line | `data/story_script.json` | `script_letters.py` | the single-line font "Hershey Script 1-stroke" (an SVG font of the Inkscape extensions) |

## The commands

When renaming the newspaper, use the new name from `content/_index.md` to subset
`dist/Chomsky.otf` with FontTools and Brotli. Check the fit on phones and desktops.

```sh
python3 -m fontTools.subset Chomsky.otf --text="The Adaptive Times" --flavor=woff2 --name-IDs='*' --output-file=static/fonts/chomsky-masthead.woff2
```

```sh
# the pictures of the symptom circuits (Python 3 with numpy, scipy and Pillow; about a minute).
# A second argument saves a preview of the four pictures in their colors.
python3 scripts/story/draw_circuits.py ".../leaddbs/templates/space/MNI152NLin2009bAsym/atlases/DBS Symptom Network Mapping Atlas (Rajamani 2023)"

# the brain (numpy, scipy, h5py, nibabel, Pillow, torch; Blender 4.5: five minutes on a Mac Studio, and two each for the
# connectome and for its light). The connectome is dTOR-985_Quarter.zip (2.9 GB) of doi.org/10.6084/m9.figshare.24172989
python3 scripts/story/prepare_scene.py WORK ".../focusatlas_website/public/atlas" ".../Synthesized_FLASH25_in_MNI_v2_100um.nii.gz"
python3 scripts/story/prepare_wiring.py WORK ".../dTOR-985 Quarter (Elias 2024)/data.mat" ".../leaddbs/templates/space/MNI152NLin2009bAsym"
blender -b --factory-startup -P scripts/story/blender_light.py -- ../neurodevices/tools/render WORK
python3 scripts/story/light_strands.py WORK
# the atlas's right half in the same way, as in a mirror (its Blender run needs WORK's scan.png too)
python3 scripts/story/other_side.py WORK WORK-right && cp WORK/scan.png WORK-right/
blender -b --factory-startup -P scripts/story/blender_light.py -- ../neurodevices/tools/render WORK-right
python3 scripts/story/light_strands.py WORK-right
python3 scripts/story/pack_scene.py WORK WORK-right
# and its stills, after any of those or scene.js or shot.js changed
# (Node with Playwright, as for the checks in .github/scripts: `npm install && npx playwright install chromium`)
node scripts/story/render_stills.mjs

# the book's Contents (Python 3 and Poppler's pdftohtml)
python3 scripts/story/book_contents.py ".../Horn_Connectomic_DBS.pdf"

# the campus: the drawing and the same as numbers (Python 3, nothing else)
curl -o campus.osm "https://api.openstreetmap.org/api/0.6/map?bbox=6.9085,50.9200,6.9250,50.9290"
python3 scripts/story/draw_campus.py campus.osm

# the three logos (Python 3 with numpy, scipy, Pillow and matplotlib; they share tracing.py)
python3 scripts/story/trace_logo.py StimBrains_Logo_Vertical_Portfolio-1.png
python3 scripts/story/trace_spark.py thespark_logo.png
python3 scripts/story/trace_latte.py assets/media/5d84ece1bc6e-Stimulate_logo-2-1500x430.png

# the podcast player's episodes, after a guest was added or a transcript corrected (Python 3 with PyYAML;
# reads the guests' `episode` addresses from content/_index.md and fetches those pages)
python3 scripts/story/podcast_episodes.py

# where Lead-DBS has been downloaded (Python 3 with numpy; both files from github.com/netstim/lead-dbs-website)
python3 scripts/story/draw_world.py downloads.json world-110m.json

# the handwriting's letters (Python 3, nothing else)
curl -O "https://gitlab.com/inkscape/extensions/-/raw/master/svg_fonts/HersheyScript1.svg"
python3 scripts/story/script_letters.py HersheyScript1.svg
```

Each script's first lines say exactly what it does to its source and name the numbers that can be changed
(how many streamlines, how closely a line follows the original, the point of view of the circuits, the
direction the campus is seen from, which buildings are filled and named).

The point of view of the circuits is in `draw_circuits.py`, in `scene.js` (both `VIEW`) and at the end of the camera's way in
`shot.js` (`WAY`): change them together, and render the stills again.

## The brain

The brain is one picture, larger than the window, behind the words (on a phone) or beside them (in a wide window). The words are a page and
move over it. `assets/js/story/journey.js` draws it live on one canvas that stays in the window (`story-stage`); `shot.js` says what is seen
and from where at any place on the way down, `scene.js` draws it. These rules hold it together:

- **The finger or the wheel moves the page, one to one.** All words move with it, the whole way, and nothing snaps or stops. The picture is not a
  part of the screen in which it is stuck, with the words in what is left: it is everywhere, and the words can be read anywhere on it.
- **Brain from edge to edge, all the way down.** A phone's window is twice as high as it is wide. What is as wide as it leaves a third
  of it black, and then the brain is something in the upper half of the screen again. So from the electrode on everything is as large
  as the window is high (`broad` in `journey.js`), and goes beyond its sides. The first screen is the measure for all others.
- **One take.** There is one brain and one camera, which never cuts. It comes up with the page from under the name, looks at the whole
  brain from the front and above, goes down into it with the electrode, closer and closer to its end, draws back and round to the side
  while the atlas grows out of that place, a little further round while the connectome comes, and to rest where the circuits' pictures were
  taken from. At the end the light page comes up over it. Whatever comes grows out of what is there, and what goes makes way for it:
  nothing is taken away to begin anew.
- **The slice goes where the atlas comes.** The slice of the MRI on which the page opens stays under the electrode; the question dims it
  (it is night then, but not nothing). Then the atlas's tracts grow out of the target, up and also down through the slice, which opens
  before them, from the electrode on, and is gone. So the atlas stands free and one sees all of its bundles. (In December 2026 it stood
  on the slice for a while, which hid its lower half and most of its colours.) The connectome stands alone, as one knows it. The same MRI's upright
  plane comes behind it only where it goes, from the electrode on (`settle` in `shot.js`): all around it, the slice stuck out and looked
  like a mistake, as it is nearer than most of the strands and so larger. The electrode stays where it is from the first chapter to the last.
- **The atlas on both sides, all else on the left.** Seen from the front the atlas is the strongest picture there is, and it is each side's own data: the right half
  is no copy of the left (`other_side.py`). The electrode, the connectome, what of it passes the contact and the circuits are on the left, so that what follows happens in
  one place.
- **Fibers are traced**, as tractography does it: a trace sets out from the electrode's contact, runs along the streamlines, and goes
  over from one to those beside it, for which it takes longer. When it gets where is worked out before (`traced` in `light_strands.py`;
  `When` in the files); the page lets it run, a small light at its tip. Every set takes a second and more at least (`TRACES`
  in `journey.js`), so that one sees it also after a quick flick, and each waits for the one before it. Of the circuits there are only
  pictures; a map says for each place when a line gets there (`arrival` in `pack_scene.py`, from what `draw_circuits.py` noted).
- **The scroll says how far the story is, and the picture follows as if it had weight** (`weight.js`, as on lead-dbs.org): it sets off softly, is never
  faster than `FASTEST`, and arrives softly. In Low Power Mode an iPhone lets the page draw only thirty times a second, while the browser moves the words sixty times:
  so what has to go with the finger exactly are words, and the picture's own moves are slow ones.
- **The camera goes on evenly.** Of its way (`WAY` in `shot.js`) it does as much for every bit of the scroll as moves the picture by the
  same amount (`pass`), and only a few places hold it (`CLOSEST`, `VIEWS`, `REST` in `journey.js`). Tied to the chapters, as it was
  before, it stood while one read, went ten times as fast after the question and hardly moved from there on: that felt as if the page
  caught and let go. The names of the circuits go with it.
- **The words and what they are about come together** (`STARTS`, `WHOLE` in `journey.js`). A picture is traced while its heading comes in,
  and is whole while one still reads: neither has to wait for the other. When it was drawn first and the words came afterwards, one
  scrolled through both, eight windows for five short texts. As a heading comes in, the last lines of the chapter before are about to go
  (`--over` in `story.css`). The connectome's words end with the networks that a stimulation site connects to, so that one comes with
  them (`SITE`), and the circuits come with theirs.
- **Something goes on as long as a picture is there.** One thing leads to the next while one scrolls: when the connectome is whole, the
  site's network sets out in it, and when that is there, the circuits do. The camera goes round all the time (from 127 to 66 degrees while
  the connectome is there). And for who stops to read, a wave of light runs from the electrode through the strands (`spreading` in
  `shot.js`). Before, the finished connectome just stood there for most of its chapter.
- **On a phone the picture nearly rests while one reads**, and goes on between two texts (`STOPS` in `journey.js`), and the texts are about as far apart as
  each other. That is what makes the story of lead-dbs.org easy to read; the page itself is not held.
- **On a phone the words and the picture make room for each other** (`EDGE`, `OVER` and `FREE` in `journey.js`). There is no place beside
  the picture, and words that pass over it hide it. So they push it up before them as they come, and stand under it in the middle of the
  window; at its lower end, and from the atlas on just under it (`edges`), they go, each text as one and softly (`words.js`), and with it the picture comes back down and has the whole window
  until the next words push. Before, a text was switched off as a whole: it "just is gone at
  some point". In a wide window, where the words stand beside the picture, they go in the same way just under the header.
- **The words bring their own shadow** (`::before` in `story.css`), dark enough to read them on every part of the picture, soft at its ends,
  and only as high as what is there of them. It is part of the page and so goes with them exactly. (As a part of the stage it left a black
  strip behind Safari's bar, on the light page too.) The rest of the picture keeps its light. The words have no boxes.
- **The light page follows the last words at once** (`--under` of the last step in `story.css`): all four circuits stand there with their
  names while one reads about them, and as these words go, its heading comes in. When it waited until they had gone, one scrolled through a
  finished picture for half a window.
- **Things come and go with the light, or behind a front** that sets out from the electrode, not as empty shells: the outlines of nuclei
  that are half gone look like a mistake, and so do black shapes in front of something lit.
- **The connectome as tractography is best known**, from the pictures of the Human Connectome Project: the left half seen from the middle
  of the brain, with the corpus callosum and the pons cut through, the folds of the white matter, and its fibers side by side.
- **No fur.** All streamlines as they are, thin and with their ends all over the cortex, look like hair, however they are lit. What
  makes a connectome of them is what is left out (`prepare_wiring.py`).
- **Cables, not glow.** Tracts and streamlines are round, solid and crisp (`MADE` in `scene.js`), with the light and the shadow that
  the others leave them. The atlas's get thinner and darker towards their ends (`uTaper`, `uTips`): cut off blunt, its fans looked like
  bristles. Of three versions that were shown side by side in December 2026 (light that adds up, that with fine cables in it, and this one) people liked this one best.
- **No glare on the tracts.** The circuits' brightest lines keep their colour and do not turn white, the light that runs through them is faint, and the electrode is darker
  there: as bright as in the first chapters it looked like a reflection on them.
- **What is stimulated is a body in space** (`body` in `scene.js`), so that a part of it lies in the target and only what comes out of that is in front of it. The target is
  clearer meanwhile. The field grows at one contact, goes, and grows at the next; it does not slide along the electrode.
- **The colours mean something.** Nuclei and tracts have those of the FOCUS atlas, some of them clearer (`CLEARER` in
  `blender_light.py`; `uClear` in `scene.js`), as the pallidum is almost gray there. The connectome is coloured by direction: left to
  right red, front to back green, up and down blue. Amber is what passes the stimulated site, red what is stimulated. The
  symptoms' circuits have their atlas's own colours.
- **Only what can be seen is there.** `light_strands.py` leaves out every piece of a strand, and every triangle, that is hidden from
  everywhere on the camera's way. If `shot.js` moves the camera beyond `WAYS`, there will be holes: change both.
- **The question's second line is written by hand while it goes by** (`PEN` in `journey.js`): the scroll says how far, and the pen
  is never faster than a hand, so that one sees it write also after a quick flick.
- **Nothing that moves may be missed.** The pen sets down only when the place of its first row is well in the window, and every drawing of the light
  page begins when most of it is there, clear of Safari's bar (`watched` in `follow.js`; `arrive` in `home-story.js`). The line was half
  written before one saw it, and the campus four fifths built.
- In a low window (a phone on its side) and in a wide one the picture stands at the right and the words beside it. Without WebGL, without
  scripts and with less motion every chapter has a still.

What is data and what is not:

- The nuclei are the FOCUS atlas's, evened out (a finer surface, Laplacian smoothing that keeps the volume). The parts of the
  thalamus, all ivory in the atlas, are a little darker and lighter here, to be told apart. Of its 77 tracts the page shows 54: not
  the 12 that end in the striatum, which hides them (`HIDDEN` in `light_strands.py`), nor 11 that run within the nuclei, so that one
  would see but a few ends of them (`STUB`, `FEW`).
- The MRI is its axial plane at z = -15 mm and its sagittal one at x = -4 mm, without the gel around the brain and with the coil's fall
  in brightness evened out. It is the brain of one person, and the folds of the connectome are those of the template: they are not
  the same ones. The sagittal plane lies behind everything, also behind strands that are farther to the left than it is.
- The connectome is normative, as the page's words say: dTOR-985, in its quarter with 2,955,000 streamlines. It is a selection, made to
  look as tractography is known, and shows where fibers run, not how many: of every streamline only what lies in the white matter of
  the template, its deep nuclei or the brainstem, to the left of x = 0.6 mm; of that, pieces of 9 mm or more that run as most others
  do in the same place and do not point at the reader (but for the great crossings, the corpus callosum above all); and of those the
  longest and most orderly, 0.3 mm apart. Short streamlines get their place first where the white matter ends, as it is they that
  go around the folds. What hangs about almost alone is left out. None is made up or moved; the kinks of the tracking are smoothed.
- Amber are 170 of the 10,197 streamlines that pass within 3 mm of the electrode's active contact: a sample of those of 40 mm or more, no
  two of them side by side all along, without strays, as far as they lie in the white matter (`prepare_wiring.py`).
- The symptom circuits are the pictures of `draw_circuits.py`, but only the lines of the left side: from there the two sides' tracts
  cross in the picture, each leaning its own way, and by that way each line is followed down to the side it comes from (`one_side.py`).
  No line is drawn that is not in the pictures, but where both sides' lines cross, a few may have gone to the wrong one, and what lies
  beyond the border of a bundle is left out. Whoever has the atlas can draw the left side by itself, and exactly (`side` in
  `draw_circuits.py`). Each line is set off from what is around it (`crisp` in `pack_scene.py`), which changes how bright it is but not
  where it runs. The bundles of tremor and of axial symptoms, much thinner than the other two, are drawn a third brighter.
- The electrode is a Medtronic B33005 in its real measures, of which only the end is shown. Its place in the left subthalamic
  nucleus and its angle are typical, not a patient's. In the last two chapters it is drawn 16 mm nearer than it is, so that the
  strands around it do not hide it.
- **What is stimulated, the traces and the waves illustrate.** The volume that goes from contact to contact and changes its shape (`TRIES`
  in `shot.js`) is drawn, not simulated. The order in which fibers are traced is made for the eye, and says nothing about signals.

## The light page

After the brain comes what the lab makes and who it is, on a light page (`assets/css/story.css`, "THE LIGHT PAGE").

- **Its name first.** In the dark the picture leads, as each comes out of the one before, and the heading under it says what one has
  seen. On the light page every chapter stands for itself: its name (a heading, a masthead or a logo), a sentence, what there is to
  see, the links. The two smaller ones, the podcast and the journal club, share a row in a wide window; there the picture comes first (their
  logos), and the name and the words are one text under it. The podcast's guests take turns at the end of its cable.
- **No boxes.** Every chapter stands on the page itself, in no tile and on no ground of its own, or the few that have one look like
  something else. Only the news has an outline, because it is a newspaper's front page. The logos stand free: Stimu-Latte's without
  its tan ground and with an electrode that ends (`is-stirrer` in `trace_latte.py`), as nothing cuts it off there.
- **One column** on a phone. Names, words and links begin at the left edge, and what there is to see is as wide as the column, or as the
  window. The links look the same everywhere.
- **The covers drift** on a phone. Their two rows pass each other at about an eighth of the page's own speed (`--drift` in `story.css`), so that
  one can look at them; at almost half of it they were too quick. When the reader is at them the newest cover stands where the words
  begin, and two older ones before it keep both rows running from edge to edge. Safari fetches a lazy picture only once it has come in
  from the side, so all of them are asked for well ahead (`fetchCovers` in `home-story.js`).

## In a wide window

It is the same page, from 900px on (and 541px high). What is different:

- **The page has room at its sides**: 9% of a laptop's window (`--gut` in `base.css`, for all pages) and 12.5% of a large screen
  (`--container` in `story.css`). Only the brain runs over it.
- **On a large screen all of it is larger** (`--container` and `--px` in `story.css`): from 1700 by 1000 or so on the page gets wider with the
  window, and with it its header, type, book and covers. In a page of 1280 px the name stood in the middle of a window of 2800, beside nothing.
- **The words stand beside the brain**, at the left, on a third of the page, and **all of the brain is there**: every picture but the close look
  at the target has as much room as there is between the words and the page's margin, and is as large as that allows (`frame` in
  `journey.js`; how far each reaches, in mm: `reaches` in `shot.js`, measured with a script on the page's own drawing). The first one's still
  is placed in the same way in `story.css`. Before, they were as large as the window is high, and ran over its right edge in some windows.
- **In the close look the light closes in on the target** (`beside` in `shot.js`), so that the slice ends in the dark and not at the window's
  edge. While the question is asked the camera comes a seventh closer than on a phone.
- **The circuits' names grow out of their tracts**: a dot where each points to, the line from there, and at its end the name. They stand on
  the picture from the start; their chapter begins higher than its words need, or they would come up with the page.
- **Names and labels are large enough to read from a desk**: the circuits' about 28 px in a window of 1440 px, the campus's 23, nothing
  under 13 but the pages of the book.
- **The circuits come one after the other** (`TURN` in `shot.js`, `FOUR` in `journey.js`), each with its name, while one reads about them
  beside it: the one network is split into four. Each has the light to itself until the next sets out. On a phone the words would pass over them then, so there they
  come nearly together, before their words.
- **A mouse turns the brain a few degrees** (`lean`), until the camera rests where the circuits were pictured.
- **It is drawn at twice the pixels of a plain screen**, or the edges of cables would be steps (`MOST`, `ratio` in `journey.js`). A computer
  that cannot keep up gets fewer.
- **Few sizes**: a chapter's name is a heading (`--head` in `story.css`), the same in the dark and on the light page, its sentence smaller and in gray
  (`--say`). The labels of the numbers and the years under the map have that size too. When every name was 50 px and every kind of text had a
  size of its own, none of them stood out; when name and sentence had one size, the names in the dark looked like captions. Three lines are
  large: the institute's name, the question, and the invitation at the end, "Get in touch".
- **What has a colour shines** (`glow` in `scene.js` and `shot.js`): the fibers and the stimulated field give some of their light to the dark around
  them. What is gray, the MRI, does not. It is only light in the picture, no data; a computer that cannot keep up does without it.
- **The first screen has no header** (`is-story-start` in `story.css` and `home-story.js`), as its logo says the same as the large line. It comes
  when that line has gone up to where it is; and at once to a mouse at the window's upper edge and to the keyboard. As on superlogical.com.
- **What the lab does** (`hero.text`) is on the first screen of a wide window. A phone's first screen has no room for it, and the question's text says the
  same there. (For a day it came right after the first screen: five lines without a heading, on the brain.)
- **One button**: "Join the lab", on the first screen and at the end (`primary: true` in `content/_index.md`). All else are links.
- **A hairline between two chapters** of the light page. No boxes.
- **They share edges.** On the light page the words begin at the upper edge of what stands beside them, and do not hang in its middle.
- **Lead-DBS is one picture that runs**: the map fills year by year, a line under it says how far it is, and the two numbers at the left
  count up with it (`world.js`; they are the sums of the same data). When the map, the
  year, the numbers and a quote stood in four corners, they had nothing to do with each other.
- **On the light page the words stand at the left and what there is to see beside them**, as in Andreas Horn's version, so that a laptop's
  window has room for all of a chapter. Only the covers and the front page are as wide as the page. Before, the pictures stood under their
  words, as wide as the page: one never saw all of a drawing while it was drawn.
- **There the scroll only sets things off, and they play by themselves** (`play` and `seen` in `follow.js`, `perform` in `illustrate.js`): a
  mouse's wheel moves the page in steps, and what goes along with it jerks. They play once more when they have gone out at the window's
  foot. They are drawn live and not films: as smooth, sharp at every size, and one can click what is in them. (On a phone, where a thumb
  moves the page evenly, they still go along with it; so does the brain, whose camera follows the scroll softly, everywhere.)
- **There is more to look at:** all covers, all guests, three more headlines, and the book with all its leaves.
- **One thing at a time.** Between two chapters there is more than a quarter of the window's height, so that each has it to itself for a while.
  What moves does so when all of it can be seen: the book shows its cover before it opens, the cup is empty until it is whole in the window.
- **The covers are a wall,** all of them at once, in two rows, so that the window has room for it. They come out of the depth of the page one
  after the other, a little turned, and settle in their places (`story-fly` in `story.css`). That is Andreas Horn's idea,
  told more quietly: in his version they flew across the whole window, which was held for it.
- **The journal club's cup** is filled as it comes up, and stirred when one points at it (`stir.js`): the coffee, the brain in its foam, the electrode that stirs it.
- **The people** are one large photo of all of them, as wide as the page leaves beside the words; a click opens it in the image viewer. (Six photos, the
  lab's life beside it, took the eye off the people; a small one alone looked lost. Those of the lab's life are on the People page.)
- **The names on the campus** come when their buildings have risen, in one row above the drawing, and all of it is finished when it stands in
  the middle of the window. (Should the drawing be wider than 900 px, a name of its lower half stands under its building: campus.js.)

## What is done to the data

- **Nothing is redrawn by hand.** Streamlines, surfaces, building outlines and the logo's shapes are the
  sources' own. Coordinates stay in MNI152NLin2009bAsym millimetres.
- **The symptom circuits are pictures of every streamline**, seen from the page's own point of view, as lines
  of light that add up (a line 2.3 px wide in a picture of 1024 px; lines farther from the camera are
  dimmer). Each picture also holds, for every point, when the first and the last line through it appear,
  so the page can let a tract grow out of the subthalamic nucleus as the streamlines it draws itself do.
- **Colors.** The FOCUS structures and the symptom tracts have their atlases' own colors. The connectome
  is colored by direction (red left–right, green front–back, blue up–down).
- **The campus** is a plan seen at an angle. A building is as high as OpenStreetMap says (`height`, or
  `building:levels` × 3.5 m); buildings with neither are drawn 7 m high (the script prints how many).
  Roofs are flat.
- **The logo's cable** is the one shape that is not outlined but followed: a point walks along the middle
  of the line from the lamp to the plug, and the cable becomes one line of the cable's own width, so the
  page can draw it from one end to the other. The script compares that line with the cable in the file
  and stops if they differ. Where the cable crosses the badge, the badge is drawn whole under it.
- **The book's pages** are its Contents as text, line for line; the page sets them in the site's own type,
  not the book's.
- **The journal club's logo** is followed shape by shape like the podcast's, but in parts (the cup, the
  coffee, the brain in the foam, the lettering letter by letter), so that the page can bring them in one
  after the other. One part is not followed but measured and drawn anew: the electrode, a straight strip
  with its stripes and contacts, which the script also lengthens beyond the picture's upper edge so that
  it can come in from outside the picture. (On Home, where the logo has no ground to cut it off, it ends
  a little above the cup.) Where the electrode covered the cup, the coffee and the brain,
  their shapes are closed under it.
- **The handwriting** is a font of single lines, so that a pen can follow each letter. The script draws a
  curve through each line's points, drops lines that only double another to thicken it, and puts a
  letter's dot last. The font's acknowledgement is written into the data file and must stay there.
- **The podcast's transcripts** are the podcast's own, taken as they stand on its site with the start of
  every sentence. A turn of the podcast's side of the conversation is marked as the host's without a
  name (the owner's wish): the player labels it "Host".
- **The campus as numbers** is the drawing's own content before it is projected: each building's outline
  in metres east and north of the middle of the grounds, and its height. It holds nothing that
  OpenStreetMap does not publish.

## Rights

The owner has confirmed (December 2026) that the rights to what the story showed then are in order: the
FOCUS atlas, parts of which are served to every visitor as files; the
book's Contents as text; the guests' portraits from the podcast's site. Added after that, and not part of
that confirmation: the episodes' transcripts, which are the podcast's own (the lab runs it) and are
served here as files; and the connectome, dTOR-985, which is in the public domain (CC0) and is credited with the picture
all the same. Three things stay as conditions, whoever edits the story:

- Of the Rajamani et al. atlas only pictures are served (see above). That does not change.
- OpenStreetMap data is under the ODbL: the page credits "© OpenStreetMap contributors" under the campus.
  Keep that line. It covers the drawing and the numbers alike.
- The Hershey fonts are free to use with their acknowledgement, which is the `notice` in
  `data/story_script.json`. Keep it in the file.

The podcast's sound is not on this site: it plays from Spotify in a frame that is loaded only after the
reader's click (the privacy page says so). Spotify plays the whole episode there, without an account (the
owner checked, December 2026). Playwright's own Chromium build, which the repository's checks use, gets
a one-minute "Preview" instead: that build lacks Chrome's licensed media parts. It says nothing about
the page.
