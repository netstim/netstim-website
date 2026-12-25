# What the Home story draws, and where it comes from

The Home story (`layouts/_partials/home-story.html`, a draft at `/story/`) shows several things that are
made from the lab's own data or from other people's material. None of them is made by the site build: each
is made once by a script in this folder, and the file it writes is committed in `assets/media/` (or
`data/`). Run a script again when its source changes. The one thing the build does make is the newspapers
of the News step: they are the three newest posts in `content/posts/`, so they change with every new post.

**The symptom circuits are pictures, on purpose.** The atlas they come from (Rajamani 2023) must not be
published: no file with its streamlines or coordinates may be in this repository or on the site. So
`draw_circuits.py` reads the atlas where it is installed and writes only one picture of each tract, all
taken from a single point of view, from which the tracts cannot be rebuilt in space. The page lays these
pictures over the connectome (on a phone, over an MRI) and holds its camera at that point of view while they are on show (on a phone
the camera comes to rest there before they appear). Do not add a script that writes the tracts as data, and do not render further views of
them for the site.

| What the page shows | File in `assets/media/` | Made by | From |
| --- | --- | --- | --- |
| The FOCUS nuclei and tracts, drawn live from 900px | `story-focus.bin` (1.1 MB) | `build_story_data.py focus` | the FOCUS atlas's web export (`focusatlas_website/public/atlas`): eleven nuclei on both sides, 32 streamlines of each of the 154 tract files |
| The connectome, drawn live from 900px | `story-connectome-a.bin` (0.8 MB), `story-connectome-b.bin` (2.1 MB) | `build_story_data.py connectome` | Lead-DBS connectome "MGH Single Subject 760um (Wang 2021)": 16,000 + 44,000 of its 5,000,000 streamlines |
| The symptom circuits, laid over the connectome | `story-circuits.png` (1.1 MB: four pictures in one sheet) and `data/story_circuits.json` (the point of view, where the pictures lie in it, the tracts' names and colors) | `draw_circuits.py` | Lead-DBS atlas "DBS Symptom Network Mapping Atlas (Rajamani 2023)", folder `midline`: the tremor, bradykinesia, rigidity and axial tracts, every streamline drawn into a picture. No streamline is written |
| The phone's picture of the brain, drawn live: nuclei and the electrode on a slice of an MRI, the FOCUS atlas, a normative connectome, what of it passes the electrode, and the symptom circuits, both in front of another slice | `story/near.bin`, `atlas.bin`, `wiring.bin` (0.9 MB together), `story/*.webp` (0.3 MB) | `prepare_scene.py`, `prepare_wiring.py`, `blender_light.py`, `light_strands.py`, `pack_scene.py` (with `one_side.py`) | the FOCUS atlas's public web export (39 of its surfaces, 3,428 of its streamlines); the normative connectome dTOR-985, from 985 people of the Human Connectome Project (Elias et al. 2024, CC0): what is seen of the left half of its streamlines within the white matter, and 170 of those that pass the electrode's active contact; the white and gray matter of the MNI152 NLIN 2009b template as Lead-DBS has them, only to cut the streamlines; the 100 micron 7 T MRI of Edlow et al. 2019 (OpenNeuro ds002179, CC0); the electrode's materials of github.com/netstim/neurodevices; `story-circuits.png` |
| Its first picture, its stills for where it is not drawn, and one for each symptom | `story/start.webp`, `story/still-*.jpg`, `story-symptom-*.jpg` | `render_stills.mjs --phone` | the same files, drawn once by the page's own code |
| The stills of the first three | `story-focus-still.jpg`, `story-connectome-still.jpg`, `story-circuits-still.jpg` | `render_stills.mjs` | the files above, drawn once by the page's own code |
| The Lead-DBS scene of the open-science step | `story-leaddbs-thalamus-cerebellum.jpg` | by hand | a scene from the lab's own Lead-DBS screenshots (`LEAD_Scene 2.png`), saved as a JPEG |
| Where Lead-DBS has been downloaded (the phone's open-science step) | `story-world.json` (22 kB, drawn year by year), `story-world.svg` (its last state) | `draw_world.py` | the Lead-DBS website's `data/downloads.json` (downloads by month and country) and its `world-110m.json` (Natural Earth, public domain) |
| The pages the book opens to | `data/book_contents.yaml` | `book_contents.py` | the book's PDF: its Contents, pages v to xii, as text |
| The campus drawing | `story-campus.svg` (the drawing from one view: the plain page), `story-campus.json` (the same buildings and streets as numbers, 40 kB: the live page draws them itself while its view comes round, `assets/js/story/campus.js`) | `draw_campus.py` | OpenStreetMap: building outlines and heights on the hospital's grounds; the LFI building (13) and the Forum (42) are filled and named |
| The podcast's logo | `story-podcast-logo.svg` | `trace_logo.py` | the podcast's own logo file (a PNG from stimulatingbrains.org) |
| The podcast's guests | `podcast/NN-name.jpg` | by hand | each episode's picture on stimulatingbrains.org, cut to a square of 360px around the face (`NN`: the episode's number) |
| What the podcast player plays and shows | `podcast/NN-name.json`, beside each portrait (65 to 160 kB) | `podcast_episodes.py` | each guest's episode page on stimulatingbrains.org (`episode` in `content/_index.md`): the title, the episode's id at Spotify and the transcript with the start of every sentence |
| The newspapers' masthead, "The Spark" | `the-spark.svg` | `trace_spark.py` | the lab's own lettering (`thespark_logo.png`, black on a clear ground) |
| The journal club's logo, in parts | `story-latte-cup.svg`, `story-latte-name.svg` | `trace_latte.py` | the club's logo as it stands on its page (`5d84ece1bc6e-Stimulate_logo-2-1500x430.png` in `assets/media/`) |
| The letters of the question's handwritten line | `data/story_script.json` | `script_letters.py` | the single-line font "Hershey Script 1-stroke" (an SVG font of the Inkscape extensions) |
| The film the scroll moves through | `story-electrode-scrub.mp4`, `story-electrode-scrub-wide.mp4` | `ffmpeg` (the command is in `content/_index.md`, above `story:`) | the Research page's Lead-DBS animation, seconds 2 to 25.5 |

## The commands

```sh
# the two data files (Python 3 with numpy, scipy and h5py)
python3 scripts/story/build_story_data.py focus      --focus  ".../focusatlas_website/public/atlas"
python3 scripts/story/build_story_data.py connectome --source ".../leaddbs/connectomes/dMRI/MGH Single Subject 760um (Wang 2021)/data.mat"

# the pictures of the symptom circuits (Python 3 with numpy, scipy and Pillow; about a minute).
# A second argument saves a preview of the four pictures in their colors.
python3 scripts/story/draw_circuits.py ".../leaddbs/templates/space/MNI152NLin2009bAsym/atlases/DBS Symptom Network Mapping Atlas (Rajamani 2023)"

# the stills, after any of those changed or assets/js/story/gl.js draws differently
# (Node with Playwright, as for the checks in .github/scripts: `npm install && npx playwright install chromium`)
node scripts/story/render_stills.mjs

# the phone's pictures (numpy, scipy, h5py, nibabel, Pillow, torch; Blender 4.5: five minutes on a Mac Studio, and two each for the
# connectome and for its light). The connectome is dTOR-985_Quarter.zip (2.9 GB) of doi.org/10.6084/m9.figshare.24172989
python3 scripts/story/prepare_scene.py WORK ".../focusatlas_website/public/atlas" ".../Synthesized_FLASH25_in_MNI_v2_100um.nii.gz"
python3 scripts/story/prepare_wiring.py WORK ".../dTOR-985 Quarter (Elias 2024)/data.mat" ".../leaddbs/templates/space/MNI152NLin2009bAsym"
blender -b --factory-startup -P scripts/story/blender_light.py -- ../neurodevices/tools/render WORK
python3 scripts/story/light_strands.py WORK
python3 scripts/story/pack_scene.py WORK
# and their stills, after any of those or scene.js or shot.js changed
node scripts/story/render_stills.mjs --phone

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

Change the point of view of the circuits in `draw_circuits.py` only (`VIEW`): the page reads it from
`data/story_circuits.json`, which that script writes, so the pictures and the page's camera cannot disagree.
Then render the stills again.

## The phone's story of the brain

On a phone the brain is one picture, as large as the window, behind the words. The words are a page and move over it.
`assets/js/story/journey.js` draws it live on one canvas that stays in the window (`story-stage`); `shot.js` says what is seen and from
where at any place on the way down, `scene.js` draws it. These rules hold it together:

- **The finger moves the page, one to one.** All words move with it, the whole way, and nothing snaps or stops. The picture is not a
  part of the screen in which it is stuck, with the words in what is left: it is everywhere, and the words can be read anywhere on it.
- **One take.** There is one brain and one camera, which never cuts. It comes up with the page from under the name, looks at the whole
  brain from the front and above, goes down into it with the electrode, closer and closer to its end, draws back while the atlas grows out
  of that place, and then the connectome, and comes to rest where the circuits' pictures were taken from. At the end the light page
  comes up over it. Whatever comes grows out of what is there, and what goes makes way for it: nothing is taken away to begin anew.
- **One side.** The electrode, the atlas, the connectome, what of it passes the contact and the circuits: all of it is on the left, so
  that everything happens in one place. (Until December 2026 the electrode and the circuits were on the right, the other two on the
  left. In a picture without cuts one would have to jump.)
- **Fibers are traced**, as tractography does it: a trace sets out from the electrode's contact, runs along the streamlines, and goes
  over from one to those beside it, for which it takes longer. When it gets where is worked out before (`traced` in `light_strands.py`;
  `When` in the files); the page lets it run, a small light at its tip. Every set takes some two seconds at least (`TRACES` in
  `journey.js`), so that one sees it also after a quick flick, and each waits for the one before it. Of the circuits there are only
  pictures; a map says for each place when a line gets there (`arrival` in `pack_scene.py`, from what `draw_circuits.py` noted).
- **The scroll says how far the story is, and the camera follows**, a little behind the finger, softly and never faster than a camera
  would (`LAG`, `SOFT`, `FASTEST`). In Low Power Mode an iPhone lets the page draw only thirty times a second, while the browser moves
  the words sixty times: so what has to go with the finger exactly are words, and the picture's own moves are slow ones.
- **Between two chapters the picture is alone, or nearly**, and that is where it changes (`measure` in `journey.js`): from when the last
  line leaves the middle of the window until the next heading comes in at its foot. Whoever still reads about one thing must not find
  the next one there already. Then the heading stands under a picture that is complete.
- **It gets darker behind the words** (`DARK`), and light again when they have gone by. The words have no boxes.
- **Things come and go with the light, or behind a front**, not as empty shells: the outlines of nuclei that are half gone look like a
  mistake, and so do black shapes in front of something lit.
- **The connectome as tractography is best known**, from the pictures of the Human Connectome Project: the left half seen from the middle
  of the brain, with the corpus callosum and the pons cut through, the folds of the white matter, and its fibers side by side.
- **No fur.** All streamlines as they are, thin and with their ends all over the cortex, look like hair, however they are lit. What
  makes a connectome of them is what is left out (`prepare_wiring.py`).
- **Cables, not glow.** Tracts and streamlines are round, solid and crisp (`MADE` in `scene.js`), with the light and the shadow that
  the others leave them.
- **The colours mean something.** Nuclei and tracts have those of the FOCUS atlas, some of them clearer (`CLEARER` in
  `blender_light.py`; `uClear` in `scene.js`), as the pallidum is almost gray there. The connectome is coloured by direction: left to
  right red, front to back green, up and down blue. Amber is what passes the stimulated site, red what is stimulated. The
  symptoms' circuits have their atlas's own colours.
- **Only what can be seen is there.** `light_strands.py` leaves out every piece of a strand, and every triangle, that is hidden from
  everywhere on the camera's way. If `shot.js` moves the camera beyond `WAYS`, there will be holes: change both.
- **The question's second line is written by hand while it goes by** (`PEN` in `journey.js`): the scroll says how far, and the pen
  is never faster than a hand, so that one sees it write also after a quick flick.
- In a low window (a phone on its side) the picture stands at the right and the words beside it. Without WebGL, without scripts and with
  less motion every chapter has a still, above its words.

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

## The phone's light page

After the brain comes what the lab makes and who it is, on a light page (`assets/css/story.css`, "The phone's page has two halves").

- **Its name first.** In the dark the picture leads, as each comes out of the one before, and the heading under it says what one has
  seen. On the light page every chapter stands for itself: its name (a heading, a masthead or a logo), a sentence, what there is to
  see, the links.
- **No boxes.** Every chapter stands on the page itself, in no tile and on no ground of its own, or the few that have one look like
  something else. Only the news has an outline, because it is a newspaper's front page. The logos stand free: Stimu-Latte's without
  its tan ground and with an electrode that ends (`is-stirrer` in `trace_latte.py`), as nothing cuts it off there.
- **One column.** Names, words and links begin at the left edge, and what there is to see is as wide as the column, or as the window.
  The links look the same everywhere.
- **The covers drift.** Their two rows pass each other at about an eighth of the page's own speed (`--drift` in `story.css`), so that
  one can look at them; at almost half of it they were too quick. When the reader is at them the newest cover stands where the words
  begin, and two older ones before it keep both rows running from edge to edge. Safari fetches a lazy picture only once it has come in
  from the side, so all of them are asked for well ahead (`fetchCovers` in `illustrations.js`).

## What is done to the data

- **Nothing is redrawn by hand.** Streamlines, surfaces, building outlines and the logo's shapes are the
  sources' own. Coordinates stay in MNI152NLin2009bAsym millimetres.
- **The symptom circuits are pictures of every streamline**, seen through the page's own camera, as lines
  of light that add up (a line 2.3 px wide in a picture of 1024 px; lines farther from the camera are
  dimmer). Each picture also holds, for every point, when the first and the last line through it appear,
  so the page can let a tract grow out of the subthalamic nucleus as the streamlines it draws itself do.
- **The wide window's connectome is a sample.** 60,000 of 5,000,000 streamlines are drawn at random with a fixed seed.
  Streamlines shorter than 18 mm are left out, and longer ones are somewhat likelier to be drawn, so the
  picture shows the long bundles more clearly than an even sample would. The caption on the page says
  that it is a sample.
- **Streamlines are thinned.** Each keeps a subset of its own points: the drawn line stays within 0.35 mm
  of the original (connectome) or 0.08 mm (FOCUS tracts).
- **Colors.** The FOCUS structures and the symptom tracts have their atlases' own colors. The connectome
  is colored by direction (red left–right, green front–back, blue up–down). The page draws the lines as
  light that adds up, so dense bundles are brighter; brightness carries no value.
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
  it can come in from outside the window. (On a phone, where the logo has no ground to cut it off, it ends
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
FOCUS atlas and the Wang et al. connectome, parts of which are served to every visitor as files; the
book's Contents as text; the guests' portraits from the podcast's site. Added after that, and not part of
that confirmation: the episodes' transcripts, which are the podcast's own (the lab runs it) and are
served here as files; and the phone's connectome, dTOR-985, which is in the public domain (CC0) and is credited under the picture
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
