// The podcast player of the Home story (layouts/_partials/home-story.html, assets/css/story.css). A guest of
// the podcast step is a link to the episode's page at the podcast's own site. With this script, choosing a
// guest plays the episode here instead: a small player stays at the bottom of the window while the reader
// goes on through the page, and shows the transcript, marking the sentence that is being said.
//
// The sound is Spotify's own player in a frame. Nothing of it is loaded before the reader's click (the
// site's rule for everything that comes from another site; the privacy page says so). The frame is talked
// to with the messages that Spotify's embed script uses (that script itself is not loaded: the site runs
// no scripts from elsewhere): it says `ready`, then `playback_update` with the position in ms about once a
// second; it takes `play`, `resume` and `seek` (seconds).
//
// What an episode is (its title, its Spotify id, its transcript with the start of every sentence) comes
// from a file of the site's own, written by scripts/story/podcast_episodes.py. If that file cannot be read,
// the link does what it does without scripts: it opens the episode's page.
const SPOTIFY = 'https://open.spotify.com';
const HOLD = 5000; // ms: after the reader has scrolled the transcript, it does not follow for this long

// `template` holds the player's markup (the page's template wrote it, with the site's own icons)
export function createPlayer(template) {
  let dock = null;
  let frame = null;
  let from = null; // the link that opened the player: closing gives the keyboard back to it
  let asked = 0;
  let sentences = []; // the transcript's sentences in order: their start and their element
  let now = -1;
  let held = 0;
  const part = name => dock.querySelector(`[data-player-${name}]`);
  const send = (command, more) => frame?.contentWindow?.postMessage({ command, ...more }, SPOTIFY);

  const close = () => {
    asked++;
    frame?.remove();
    frame = null;
    dock.hidden = true;
    from?.focus({ preventScroll: true });
  };
  // mark the sentence said at a time, and keep it in view
  const follow = seconds => {
    let low = 0;
    let high = sentences.length;
    while (high - low > 1) { const mid = (low + high) >> 1; if (sentences[mid].at <= seconds) low = mid; else high = mid; }
    if (!sentences.length || low === now) return;
    sentences[now]?.el.classList.remove('is-now');
    now = low;
    const { el } = sentences[now];
    el.classList.add('is-now');
    const lines = part('lines');
    if (performance.now() - held < HOLD || dock.classList.contains('is-folded')) return;
    const top = el.getBoundingClientRect().top - lines.getBoundingClientRect().top + lines.scrollTop;
    lines.scrollTo({ top: top - lines.clientHeight * 0.3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const build = () => {
    dock = template.content.firstElementChild.cloneNode(true);
    document.body.append(dock);
    const lines = part('lines');
    part('close').addEventListener('click', close);
    part('fold').addEventListener('click', () => {
      const folded = dock.classList.toggle('is-folded');
      part('fold').setAttribute('aria-expanded', String(!folded));
    });
    for (const kind of ['wheel', 'touchmove', 'keydown']) lines.addEventListener(kind, () => { held = performance.now(); }, { passive: true });
    // a click on a sentence plays from there
    lines.addEventListener('click', event => {
      const at = event.target.closest('[data-at]')?.dataset.at;
      if (at === undefined) return;
      held = 0;
      send('seek', { timestamp: Number(at) });
      send('resume');
    });
    dock.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    addEventListener('message', event => {
      if (!frame || event.origin !== SPOTIFY || event.source !== frame.contentWindow) return;
      const { type, payload } = event.data ?? {};
      if (type === 'ready') {
        send('load_complete_ack');
        send('play');
      }
      if (type === 'playback_update' && payload) follow(payload.position / 1000);
    });
  };

  // play the episode of a guest's link
  const open = async link => {
    const ticket = ++asked;
    let episode = null;
    try {
      const answer = await fetch(link.dataset.storyEpisode);
      if (answer.ok) episode = await answer.json();
    } catch { /* the link itself is the way out */ }
    if (!episode?.spotify) { location.href = link.href; return; }
    if (ticket !== asked) return;
    if (!dock) build();
    from = link;
    const face = link.querySelector('img');
    part('face').src = face?.currentSrc || face?.src || '';
    part('guest').textContent = link.dataset.storyGuest;
    part('episode').textContent = episode.title;
    part('page').href = episode.url;
    // the transcript: a paragraph for each turn, a span for each sentence
    const lines = part('lines');
    sentences = [];
    now = -1;
    held = 0;
    const turns = (episode.turns ?? []).map(turn => {
      const p = document.createElement('p');
      p.className = turn.host ? 'story-player__turn story-player__turn--host' : 'story-player__turn';
      const who = document.createElement('strong');
      who.textContent = turn.host ? lines.dataset.playerHost : turn.name;
      p.append(who);
      turn.say.forEach((words, n) => {
        const span = document.createElement('span');
        span.dataset.at = turn.at[n];
        span.textContent = words;
        p.append(' ', span);
        sentences.push({ at: turn.at[n], el: span });
      });
      return p;
    });
    lines.replaceChildren(...turns);
    lines.scrollTop = 0;
    lines.hidden = part('fold').hidden = !turns.length;
    // a narrow window: the transcript stays folded until asked for
    const folded = !turns.length || matchMedia('(max-width: 899px)').matches;
    dock.classList.toggle('is-folded', folded);
    part('fold').setAttribute('aria-expanded', String(!folded));
    frame = document.createElement('iframe');
    frame.src = `${SPOTIFY}/embed/episode/${encodeURIComponent(episode.spotify)}?utm_source=iframe-api`;
    frame.title = `Spotify: ${episode.title}`;
    frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    part('frame').replaceChildren(frame);
    dock.hidden = false;
    part('close').focus({ preventScroll: true });
  };
  return { open };
}
