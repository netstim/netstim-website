#!/usr/bin/env python3
"""Fetch what the Home story's podcast player needs for each guest it shows: the episode's title, its
address at Spotify and its transcript with the time of every sentence (assets/media/podcast/*.json).

    python3 scripts/story/podcast_episodes.py            every guest in content/_index.md with an `episode`
    python3 scripts/story/podcast_episodes.py 83 74      only these episodes

A guest in `story.podcast.guests` (content/_index.md) names its `episode`: the episode's page at
stimulatingbrains.org. That page holds the podcast's own player with the transcript, a paragraph for each turn
of a speaker and a span for each sentence with its start in seconds. This script reads it and writes one
file beside the guest's portrait, with the portrait's name: for media/podcast/83-eduardo-moraud.jpg it is
media/podcast/83-eduardo-moraud.json. The page's template (layouts/_partials/home-story.html) finds it by that
name, and the player (assets/js/story/player.js) loads it when the reader chooses "Play episode".

The file: `title` and `number` of the episode, its `url`, `spotify` (the episode's id there), and `turns`: for
each turn who speaks (a guest's `name`, or `host: true` for the podcast's side of the conversation, which
the player labels with a word of its own and not with a name: the owner's wish), the start of each of its
sentences in seconds (`at`) and the sentences (`say`). An episode whose page has no transcript gets a
file without `turns`: the player then plays it without one.

Run it again when a guest is added or an episode's transcript was corrected. Needs PyYAML and the network.
"""
import html
import json
import pathlib
import re
import sys
import urllib.request

import yaml

ROOT = pathlib.Path(__file__).resolve().parents[2]
AGENT = "Mozilla/5.0 (compatible; site-build)"


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": AGENT})
    with urllib.request.urlopen(request, timeout=60) as answer:
        return answer.read().decode("utf-8", "replace")


def text(markup):
    """The words of a piece of markup, without the time that the podcast's page prints before some sentences."""
    markup = re.sub(r'<span class="sb-time">.*?</span>', "", markup, flags=re.S)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", markup))).strip()


def episode(url):
    page = fetch(url)
    title = text(re.search(r"<title>(.*?)</title>", page, re.S).group(1))
    title = re.sub(r"\s*[–-]\s*Stimulating Brains$", "", title)
    number = re.match(r"#(\d+)", title)
    spotify = re.search(r'data-spotify-uri="spotify:episode:(\w+)"', page) or re.search(r"open\.spotify\.com/(?:embed/)?episode/(\w+)", page)
    if not spotify:
        raise SystemExit(f"{url}: no Spotify episode found on the page")
    turns = []
    for kind, speaker, body in re.findall(r'<p class="sb-turn sb-turn-(\w+)" data-speaker="([^"]*)">(.*?)</p>', page, re.S):
        sentences = [(float(start), text(words)) for start, words in re.findall(r'<span class="sb-chunk"[^>]*data-start="([\d.]+)"[^>]*>(.*?)</span>\s*(?=<span class="sb-chunk"|$)', body.strip(), re.S)]
        sentences = [(start, words) for start, words in sentences if words]
        if sentences:
            who = {"host": True} if kind == "host" else {"name": html.unescape(speaker)}
            turns.append({**who, "at": [start for start, _ in sentences], "say": [words for _, words in sentences]})
    out = {"title": title, "number": int(number.group(1)) if number else None, "url": url, "spotify": spotify.group(1)}
    if turns:
        out["turns"] = turns
    return out


def main(only):
    front = yaml.safe_load((ROOT / "content" / "_index.md").read_text().split("---")[1])
    for guest in front["story"]["podcast"]["guests"]:
        if not guest.get("episode"):
            continue
        target = (ROOT / "assets" / guest["image"]).with_suffix(".json")
        if only and not any(target.name.startswith(f"{number}-") for number in only):
            continue
        data = episode(guest["episode"])
        target.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
        sentences = sum(len(turn["say"]) for turn in data.get("turns", []))
        last = data["turns"][-1]["at"][-1] / 60 if sentences else 0
        print(f"{target.name}: {data['title'][:60]} | {len(data.get('turns', []))} turns, {sentences} sentences, {last:.0f} min, {target.stat().st_size // 1000} kB")


if __name__ == "__main__":
    main(sys.argv[1:])
