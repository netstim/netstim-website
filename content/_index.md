---
title: Home
url: /
aliases:
- /about/
- /about-us/
- /internal/
- /internal/onboarding/
- /internal/links/
- /internal/events/
- /internal/events/categories/
- /internal/events/categories/imaging-meeting/
- /internal/events/categories/workshops/
- /internal/events/locations/
- /internal/events/locations/bonhoefferraum/
- /internal/events/locations/charite/
- /internal/events/locations/multifunktionsraum/
- /events/categories/imaging-meeting/
family: home
view: story
wordpress_id: 11
date: '2017-12-27T10:18:06+00:00'
modified: '2025-10-14T21:15:43+00:00'
# The home page (layouts/home.html), top to bottom: the opening (who we are, with photos that change), research,
# the publications as journal covers (data/covers.yaml), news (the newest posts, automatic) beside the book, community,
# and the funders. Keep every text to one line or two; `lede` is the short line under a section heading.
# The opening (`hero`): `title` and `place` are the page's heading: the name as the large line, the place
# under it in gray (a `tagline`, a short line in ink above the sentences, is possible but left out on purpose);
# `text` is one or two sentences, 30 to 40 words; `links` are two at most. `photos` are the pictures of the
# one frame, shown in turn in the order written here and changing every few seconds: write them as team,
# render, team, render, so the people and the work alternate. Without scripts the first one is shown.
# Use real, sharp photos and the lab's own renders (2000px wide or more; no slides, posters or logos; nobody
# who is a patient); every one needs an `alt`. The frame shows the middle of a photo; `focus: right` keeps
# the part right of the middle in view instead (another position needs its `.home-frame__slide--…` rule in
# assets/css/home.css).
hero:
  # TEMPORARY, until one is chosen. statement: the words first, then every photo in turn in a 3:2 frame.
  # picture: the picture first, in a tall frame (about square); a photo marked `tall: false` is left out of
  # it, because that frame would cut people off. duet: only the photos marked `people: true`, in a 3:2
  # frame, with the silent video `loop` as a smaller frame over its lower right corner.
  layout: picture
  title: Institute for Network Stimulation
  place: University Hospital Cologne
  text: We map the circuits that deep brain stimulation acts on to relieve neurological and psychiatric symptoms, and build the open-source Lead-DBS toolbox so other labs can do the same.
  links:
  - {label: Join the lab, url: '@root@jobs/', primary: true}
  - {label: Meet the team, url: '@root@people/'}
  photos:
  # TODO(netstim): which study these two Lead-DBS scenes come from (LEAD_Scene3 and LEAD_Scene6c in the
  # lab's render folder), so the alt texts can name the structures and a credit can be given.
  - image: media/opening-leaddbs-tracts.jpg
    alt: Lead-DBS render of two electrodes among colored fiber tracts and deep brain nuclei, over a section of the brain
    focus: right
  - image: media/research-dbs-tracts.jpg
    alt: Lead-DBS fiber tract reconstruction over intersecting BigBrain slices showing red and blue pathways associated with deep brain stimulation response
  - image: media/opening-leaddbs-coronal.jpg
    alt: Coronal Lead-DBS render of bilateral electrodes among colored fiber tracts and deep brain nuclei over a histological brain section
  - image: media/research-leaddbs-step-connectivity.jpg
    alt: Bilateral DBS electrodes with modeled stimulation fields and surrounding white-matter tracts in Lead-DBS
  # duet only: a silent MP4 in assets/media/ (H.264, no sound track, about 4 MB at most), its still, and
  # `start`, the second of the video that the still shows (playing begins there, so nothing jumps).
  loop:
    video: media/research-leaddbs-electrode.mp4
    image: media/research-leaddbs-electrode-poster.jpg
    start: 12
    alt: Animation of a DBS lead positioned in the subthalamic nucleus with one active stimulation contact
# Home uses the scrollable story (layouts/_partials/home-story.html), selected by `view: story` above.
# The earlier /story/ address stays available for existing links. To preview the previous sections view
# without changing the home page, build with HUGO_PARAMS_HOMEVIEW=sections.
# The brain is told in the dark: one picture, drawn live and as large as the window, goes on while the words move over it
# (on a phone) or beside it (in a wide window): assets/js/story/journey.js. It opens with `hero` above (its title and place, and in a wide
# window its text and links); then come the first `steps` here. After them a light page comes up with what the lab makes and who it is:
# Lead-DBS (the step with `figures`), the journal covers (`covers` below), the book (`book` below, which opens to its Contents:
# data/book_contents.yaml), the news (`news` below: the newest posts as the front page of a newspaper, taken from the posts at every
# build), the podcast and the journal club (`podcast` and `latte` here), the place (`place` here) and the
# people (`people` below, with the first of its photos, and in a wide window those of its `wall`).
# A step has a `title`, a `text` of one or two sentences (state only what the Research pages say), optionally one or two `links` (label,
# url), and one of:
#   nothing     its words alone: the picture goes on from the one before (the electrode)
#   question    `true`: large. `tagline` is a second line that is written by hand as it goes by
#   live        focus, connectome or circuits: what the live picture shows (assets/js/story/shot.js; scripts/story/README.md says where its
#               data come from, and that the circuits are pictures, because that atlas must not be published). `image`, its still, is
#               shown without scripts, with less motion and where a browser cannot draw (scripts/story/render_stills.mjs makes it), `alt`
#               says what there is to see, and `caption` where it is from (behind an "i").
#   figures     Lead-DBS in one picture: where it is used, and how often (see the step below)
# `names`: words of the text that say what the picture shows in amber (what passes the stimulated site); they take that colour as it comes on.
story:
  # the opening's picture (media/story/start.webp, and start-wide.webp for a wide window: scripts/story/render_stills.mjs)
  opening:
    alt: A human brain seen from the front and above, as a slice of a 100 µm MRI, in its middle the subthalamic nuclei, red nuclei, substantia nigra and pallidum in the colors of the FOCUS atlas, and a DBS lead coming down to the left subthalamic nucleus
  steps:
  - title: An electrode, deep in the brain
    text: Deep brain stimulation delivers continuous electrical stimulation to deep brain nuclei through implanted electrodes, to relieve neurological and psychiatric symptoms.
  - title: Where, precisely, should we stimulate?
    tagline: … to treat which symptom?
    text: That is the central question of our research. We map which brain circuits are activated by brain stimulation and which symptoms they modulate.
    question: true
    links:
    - {label: Deep Brain Stimulation, url: '@root@research/deep-brain-stimulation/'}
  # TODO(netstim): the text of this step is a draft; the numbers are those of focusatlas.org.
  - title: Precision Anatomy First
    text: FOCUS, our atlas of the human subcortex, delineates 180 gray and white matter structures and 77 fiber tracts, anchored in a 100 µm MRI of a human brain.
    live: focus
    image: media/story/still-focus.jpg
    alt: "The left half of the FOCUS atlas in its own colors, seen from the middle of the brain: caudate nucleus, fornix and thalamus, bundles fanning out to the cortex, and others running down to the cerebellum and the brainstem"
    caption: The left half of the FOCUS atlas (Friedrich et al., 2026). The brain slice shown before it is from a 100 µm MRI (Edlow et al., 2019).
    links:
    - {label: FOCUS atlas, url: 'https://focusatlas.org/'}
  - title: A wiring diagram of the brain
    text: Connectomes chart the brain’s connections from diffusion MRI. Normative ones, averaged over large cohorts, show which networks a stimulation site connects to, even without a patient-specific connectivity scan.
    names: networks a stimulation site connects to
    live: connectome
    image: media/story/still-connectome.jpg
    alt: Tractography of the left half of the brain seen from its middle, colored by direction, with the corpus callosum in red, the cingulum in green and the brainstem in blue; it makes way for the streamlines, in orange, that pass a stimulated site in the left subthalamic nucleus, in front of an MRI
    caption: The left half of dTOR-985, a normative connectome of 985 people (Elias et al., 2024). A selection of its streamlines within the white matter, colored by direction. In orange, streamlines that pass within 3 mm of the stimulated contact. MRI from Edlow et al., 2019.
    links:
    - {label: Normative Connectomes, url: '@root@research/normative-connectomes/'}
  - title: Circuits behind individual symptoms
    text: Comparing stimulated networks across patients has linked distinct circuits to individual symptoms of Parkinson’s disease.
    live: circuits
    image: media/story/still-circuits.jpg
    alt: Four colored fiber bundles running from a DBS lead in the left subthalamic nucleus to the cortex, the brainstem and the cerebellum, in front of an MRI of a brain cut near its middle
    caption: Tracts of the left side linked to the relief of four symptoms by subthalamic stimulation (Rajamani et al., 2024). MRI from Edlow et al., 2019.
    links:
    - {label: Research overview, url: '@root@research/'}
  - title: Open science as our contribution to the community
    text: We bring these methods together in Lead-DBS, a free open-source toolbox developed since 2012 with contributors from over 20 institutions.
    # Figures from the Lead-DBS website, alongside the original introduction.
    # Source (github.com/netstim/lead-dbs-website): the downloads and countries of
    # its data/downloads.json, the people named in its data/contributors.json (update the numbers and the
    # caption when those are updated).
    # where it has been downloaded, from the same downloads.json (scripts/story/draw_world.py)
    world:
      data: media/story-world.json
      image: media/story-world.svg
      alt: World map of the 124 countries Lead-DBS has been downloaded from, brighter where there were more downloads, most of them in the United States, China and Germany.
    figures:
    - {key: downloads, value: '39,403', label: downloads}
    - {key: countries, value: '124', label: countries}
    - {key: contributors, value: '56', label: contributors}
    caption: 'Downloads from November 2015 to November 2026. Contributors are those named in the toolbox.'
    links:
    - {label: Lead-DBS, url: '@root@research/lead-dbs/'}
    - {label: Resources, url: '@root@resources/'}
  # The newspaper uses a typeset masthead. Set logo: media/the-spark.svg for the lab's original mark.
  news:
    masthead: The Spark
  # The book's step: its words are `book` below; `editor` and `imprint` stand on the title page that the
  # cover opens to.
  book:
    editor: Edited by Andreas Horn
    imprint: Academic Press, 2022
    contents: The Contents of the book, pages v to xii
  # The podcast's step. Its text and address are the card of the same `title` in content/community.md.
  # `logo` is the podcast's logo redrawn as a vector (scripts/story/trace_logo.py): the scroll runs the
  # cable from the lamp to the plug, and the lamp goes on. `guests`: some of the people interviewed for the
  # podcast, newest first; `image` is the episode's own picture from stimulatingbrains.org, cut to a square
  # of 360px around the face (assets/media/podcast/). They take turns at the end of the logo's
  # cable, one at a time (assets/js/story/guests.js).
  podcast:
    title: Stimulating Brains
    link: stimulatingbrains.org
    logo: media/story-podcast-logo.svg
    # A guest: `name`, portrait (`image`) and `episode`, the episode's page at stimulatingbrains.org. With
    # an episode the guest can be played on this page: the player's words are `player` below, and what it
    # plays and shows comes from a file beside the portrait that scripts/story/podcast_episodes.py writes
    # (run it after adding a guest).
    player:
      play: Play episode
      label: Podcast player
      transcript: Transcript
      host: Host
      close: Close the player
      note: The audio plays from Spotify.
      page: Episode page
    guests:
    - {name: Eduardo Moraud, image: media/podcast/83-eduardo-moraud.jpg, episode: 'https://stimulatingbrains.org/83-eduardo-moraud-making-dbs-respond-to-everyday-movement/'}
    - {name: Doris Wang, image: media/podcast/82-doris-wang.jpg, episode: 'https://stimulatingbrains.org/82-doris-wang-adaptive-dbs-the-rhythm-of-walking-and-restoring-human-movement/'}
    - {name: Theodore Schwartz, image: media/podcast/81-theodore-schwartz.jpg, episode: 'https://stimulatingbrains.org/81-theodore-schwartz-gray-matters-brain-surgery-from-the-inside-the-history-and-the-future-of-neurosurgery/'}
    - {name: Michael Okun, image: media/podcast/80-michael-okun.jpg, episode: 'https://stimulatingbrains.org/80-michael-okun-the-parkinsons-plan-prevention-care-and-the-future-of-parkinsons-disease/'}
    - {name: Karl Friston, image: media/podcast/79-karl-friston.jpg, episode: 'https://stimulatingbrains.org/79-karl-friston-the-origins-of-spm-and-the-making-of-modern-human-brain-mapping/'}
    - {name: Keith Mullett, image: media/podcast/78-keith-mullett.jpg, episode: 'https://stimulatingbrains.org/78-keith-mullett-medtronic-pain-and-the-prehistory-of-modern-dbs/'}
    - {name: Mary Elizabeth Sutherland, image: media/podcast/77-mary-elizabeth-sutherland.jpg, episode: 'https://stimulatingbrains.org/77-mary-elizabeth-sutherland-nature-editorial-judgment-and-the-future-of-scientific-publishing/'}
    - {name: Ludvic Zrinzo, image: media/podcast/74-ludvic-zrinzo.jpg, episode: 'https://stimulatingbrains.org/74-ludvic-zrinzo-beyond-technique-precision-evidence-humanity-functional-neurosurgery/'}
    - {name: John Rolston, image: media/podcast/72-john-rolston.jpg, episode: 'https://stimulatingbrains.org/72-john-rolston-closed-loop-stimulation-seizure-epilepsy/'}
    - {name: Harold Sackeim, image: media/podcast/71-harold-sackeim.jpg, episode: 'https://stimulatingbrains.org/71-harold-sackeim-the-founding-editor-of-brain-stimulation-and-a-founding-figure-in-modern-electroconvulsive-therapy/'}
    - {name: Todd Herrington, image: media/podcast/68-todd-herrington.jpg, episode: 'https://stimulatingbrains.org/68-todd-herrington/'}
    - {name: Roxanne Lofredi, image: media/podcast/66-roxanne-lofredi.jpg, episode: 'https://stimulatingbrains.org/66-roxanne-lofredi-striatal-recordings-and-the-stopping-triangle-how-dbs-advances-our-clinical-and-neuroscientific-knowledge-2/'}
    - {name: Nanthia Suthana, image: media/podcast/60-nanthia-suthana.jpg, episode: 'https://stimulatingbrains.org/60-dr-nanthia-suthana-pushing-boundaries-memory-enhancement-virtual-reality-and-trauma-therapy-in-neuroscience/'}
    - {name: Ali Rezai, image: media/podcast/58-ali-rezai.jpg, episode: 'https://stimulatingbrains.org/58-ali-rezai-long-lasting-effects-of-focused-ultrasound-for-addiction/'}
    - {name: Harith Akram, image: media/podcast/56-harith-akram.jpg, episode: 'https://stimulatingbrains.org/56-harith-akram-connectomic-dbs-sweetspots-and-building-a-supercomputer/'}
    - {name: Phil Starr, image: media/podcast/54-phil-starr.jpg, episode: 'https://stimulatingbrains.org/54-phil-starr-using-cortical-signals-to-guide-dbs-how-lesions-may-produce-brain-signals-and-open-collaborations-in-the-field/'}
  # The journal club's step. Its words are the Community page's card of the same title (said once, there).
  # Its picture is the club's logo, redrawn as vectors in parts (scripts/story/trace_latte.py): with the
  # scroll the electrode comes into the cup, and the brain appears in the foam. `alt` describes the logo;
  # `link` is the label of the link to the club's page.
  latte:
    title: Stimu-Latte
    link: The journal club
    cup: media/story-latte-cup.svg
    name: media/story-latte-name.svg
    alt: "Logo of Stimu-Latte, the monthly post-doc journal club: a cup of coffee with a brain in the milk foam and a DBS electrode as the stirrer. The latest in brain stimulation, freshly poured."
  # The last step: where the institute is. `drawing` is made by scripts/story/draw_campus.py from
  # OpenStreetMap's building outlines; the page credits OpenStreetMap under it, beside the `link`. The script writes a
  # second file beside it with the same name (.json): the buildings as numbers, from which the live page
  # draws the campus itself while its view comes round and closer.
  # The drawing marks and names the institute's two buildings (MARKS in the script): nothing else has to say it.
  place:
    drawing: media/story-campus.svg
    alt: Line drawing of the buildings of the University Hospital Cologne campus seen from above at an angle, with the LFI building (13) and the Forum (42) marked
    link: {label: How to find us, url: '@root@how-to-find-us/'}
research:
  title: Research
  lede: Trying to figure out where in the brain to stimulate.
  link: {label: Research overview, url: '@root@research/'}
  cards:
  - title: Deep Brain Stimulation
    text: Mapping which brain circuits DBS electrodes reach and how they relieve symptoms.
    image: media/home-card-dbs.jpg
    url: '@root@research/deep-brain-stimulation/'
  - title: Normative Connectomes
    text: Average human brain wiring diagrams built from large MRI cohorts.
    image: media/home-card-connectome.jpg
    url: '@root@research/normative-connectomes/'
  - title: Lead-DBS
    text: Open-source toolbox developed since 2012 for electrode reconstruction and network modeling.
    image: media/home-card-leaddbs.jpg
    url: '@root@research/lead-dbs/'
people:
  title: People
  subtitle: Get in touch
  # (the story has two chapters of this: the people, with `lab` as their sentence, and at its end the invitation, `subtitle` and `text`, with
  # the campus; `lab` is the first sentence of Lab life on the People page, data/lab_life.yaml)
  lab: Good science takes serious focus, good coffee, and people you actually enjoy spending the day with.
  text: Whether you’re interested in joining the lab, starting a collaboration, or talking brain stimulation and open tools, we’re always glad to hear from you.
  links:
  - {label: Join the lab, url: '@root@jobs/', primary: true}
  - {label: Meet the team, url: '@root@people/'}
  photos:
  # two or more, so the frame on Home has pictures to change between; the story shows the first only
  - image: media/team-2026-arch.jpg
    alt: The Netstim team outdoors under a mirrored arch sculpture on the hospital campus
  - image: media/lab-life-dbs-summit.jpg
    alt: Lab members sitting together with coffee between sessions at the 3rd DBS Expert Summit
  # five photos of the lab's life, beside and under the first one of `photos` in a wide window (4:3; no children)
  wall:
  - image: media/lab-life-dbs-summit.jpg
    alt: Lab members sitting together with coffee between sessions at the 3rd DBS Expert Summit
  - image: media/portrait-pepsi-1.jpg
    alt: Pepsi, the lab's dog, on a meadow with a crown of daisies
    focus: top
  - image: media/lab-life-office-party.jpg
    alt: Lab members gathered around the office Christmas tree with cake
  - image: media/lab-life-weihnachtsmarkt.jpg
    alt: Lab members with Pepsi the dog under ornaments and lights at a Cologne Christmas market
  - image: media/lab-life-karneval.jpg
    alt: Netstim lab members in Karneval costumes in the Neurology corridor at University Hospital Cologne
# the journal covers themselves are the rows of data/covers.yaml
covers:
  title: Publications
  lede: A few things that we've figured out along the way.
  link: {label: All publications, url: '@root@publications/'}
news:
  title: News
  lede: What the group has been up to lately.
  count: 4
  link: {label: All news, url: '@root@news/'}
book:
  label: The book
  title: Connectomic Deep Brain Stimulation
  lede: We edit the standard book on connectomic DBS that details the methods we use in the lab.
  image: media/4cb5be70722a-Connectomic-Deep-Brain-Stimulation-1249x1536.png
  url: '@root@book/'
  link: About the book
community:
  title: Community
  lede: Where we talk brain stimulation out loud.
  link: {label: Community overview, url: '@root@community/'}
  # the cards themselves are in content/community.md
# Funders: their own logos in one tone, as outlines (assets/media/funders/, made from the funders' files by
# scripts/funder_logos.py). `width` is the logo's width on the page in px: raise it for a thin logo, lower it for
# a heavy one, until the row looks even. `alt` is read aloud; `name` is set beside a logo that does not say it.
funding:
  title: Funded by
  past_title: Previously
  current:
  # (from the foundation's 2026 call for applications)
  - {src: media/funders/schilling.svg, width: 68, name: Hermann and Lilly Schilling Foundation, url: 'https://www.deutsches-stiftungszentrum.de/stiftungen/schilling-stiftung'}
  - {src: media/funders/dfg.svg, width: 100, alt: German Research Foundation (DFG), url: 'https://www.dfg.de/'}
  # The foundation's logo under its new name (until 2026 it was the Helmut Horten Foundation), from a screenshot.
  # TODO(netstim): the foundation's own file of this logo, once its new site is up.
  - {src: media/funders/horten.svg, width: 280, alt: Horten Health Foundation, url: 'https://www.helmut-horten-stiftung.org/en/'}
  past:
  - {src: media/funders/nimh.svg, width: 152, alt: 'National Institute of Mental Health (NIMH), National Institutes of Health', url: 'https://www.nimh.nih.gov/'}
  - {src: media/funders/dystonia.svg, width: 152, alt: Dystonia Medical Research Foundation, url: 'https://dystonia-foundation.org/'}
  - {src: media/funders/bih.svg, width: 106, alt: Berlin Institute of Health, url: 'https://www.bihealth.org/'}
  - {src: media/funders/stiftung-charite.svg, width: 176, alt: Stiftung Charité, url: 'https://www.stiftung-charite.de/'}
  - {src: media/funders/thiemann.svg, width: 88, alt: Thiemann Foundation for Parkinson’s Disease Research, url: 'https://thiemannstiftung.de/'}
  - {src: media/funders/ffor.svg, width: 150, alt: Foundation for OCD Research (FFOR), url: 'https://www.ffor.org/'}
  - {src: media/funders/jpnd.svg, width: 98, alt: EU Joint Programme – Neurodegenerative Disease Research (JPND), url: 'https://neurodegenerationresearch.eu/'}
---
