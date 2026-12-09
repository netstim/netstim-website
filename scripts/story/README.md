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
pictures over the connectome that it draws itself and holds its camera still at that point of view while
they are on show. Do not add a script that writes the tracts as data, and do not render further views of
them for the site.

| What the page shows | File in `assets/media/` | Made by | From |
| --- | --- | --- | --- |
| The FOCUS nuclei and tracts, drawn live | `story-focus.bin` (1.1 MB) | `build_story_data.py focus` | the FOCUS atlas's web export (`focusatlas_website/public/atlas`): eleven nuclei on both sides, 32 streamlines of each of the 154 tract files |
| The connectome, drawn live | `story-connectome-a.bin` (0.8 MB, every window), `story-connectome-b.bin` (2.1 MB, added from 900px) | `build_story_data.py connectome` | Lead-DBS connectome "MGH Single Subject 760um (Wang 2021)": 16,000 + 44,000 of its 5,000,000 streamlines |
| The symptom circuits, laid over the connectome | `story-circuits.png` (1.1 MB: four pictures in one sheet) and `data/story_circuits.json` (the point of view, where the pictures lie in it, the tracts' names and colors) | `draw_circuits.py` | Lead-DBS atlas "DBS Symptom Network Mapping Atlas (Rajamani 2023)", folder `midline`: the tremor, bradykinesia, rigidity and axial tracts, every streamline drawn into a picture. No streamline is written |
| The stills of those three | `story-focus-still.jpg`, `story-connectome-still.jpg`, `story-circuits-still.jpg` | `render_stills.mjs` | the files above, drawn once by the page's own code |
| The Lead-DBS scene of the open-science step | `story-leaddbs-thalamus-cerebellum.jpg` | by hand | a scene from the lab's own Lead-DBS screenshots (`LEAD_Scene 2.png`), saved as a JPEG |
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

## What is done to the data

- **Nothing is redrawn by hand.** Streamlines, surfaces, building outlines and the logo's shapes are the
  sources' own. Coordinates stay in MNI152NLin2009bAsym millimetres.
- **The symptom circuits are pictures of every streamline**, seen through the page's own camera, as lines
  of light that add up (a line 2.3 px wide in a picture of 1024 px; lines farther from the camera are
  dimmer). Each picture also holds, for every point, when the first and the last line through it appear,
  so the page can let a tract grow out of the subthalamic nucleus as the streamlines it draws itself do.
- **The connectome is a sample.** 60,000 of 5,000,000 streamlines are drawn at random with a fixed seed.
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
  it can come in from outside the window. Where the electrode covered the cup, the coffee and the brain,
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
served here as files. Three things stay as conditions, whoever edits the story:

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
