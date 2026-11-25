---
name: motion-graphics
description: Make premium, Apple-style motion graphics videos in code (product launches, feature explainers, release notes, logo stings) as HTML pages driven by a seek(t) timeline, rendered frame-perfect to MP4 with synthesized UI sound and music. Covers finding the one idea, rebuilding the product's real UI exactly, story structure, motion and type craft, and a review loop of stills, a 480p preview and a frame grid before the final render. Use when asked for a "motion graphics video", "launch video", "feature video", "product video", "animated explainer", "release video", "a video like Apple or Linear make", or any animated video built from UI and type rather than filmed footage.
---

# Motion graphics

A good product video makes one point so clearly that someone scrolling with the sound off gets it in two seconds. Most bad ones fail before any animation is written: they try to say five things, they show a guessed version of the UI, and they decorate instead of telling a story. So this skill is mostly about what to decide first, and then a reliable engine for the part that is code.

Everything is code. Each video is one HTML page. Every frame is a pure function of time, `seek(t)`, so a render is exact and repeatable, and changing one moment never breaks the rest. `scripts/render.mjs` screenshots each frame in a headless browser and encodes the MP4 with ffmpeg.

## Quick start

```
mkdir my-video && cd my-video
printf '{"type":"module"}' > package.json && npm i playwright@1.60.0 && npx playwright install chromium
S=<path to this skill>
cp $S/templates/starter.html video.html && cp $S/scripts/render.mjs .
open video.html                                   # plays live; video.html?t=3.2 freezes at 3.2 s
node render.mjs video.html --snap=1,2.4,5,7       # full-size stills of key moments, in out/
node render.mjs video.html --preview              # 480p draft + out/*-grid.jpg contact sheet
node render.mjs video.html --music=bed.mp3 --music-start=12.2   # 1080p final
```

Set `FFMPEG=/path/to/ffmpeg` if it is not on the PATH. `--size=1080x1920` for vertical. Three.js scenes work too (the renderer serves the folder over a local server so ES modules load); see [reference.md](reference.md).

## The page contract

| Hook | What it does |
|---|---|
| `window.DURATION`, `window.FPS` | Length in seconds and frame rate (60 for UI motion). |
| `window.seek(t)` | Sets every element for time `t`. No state carried between frames, no `Date.now()`, no `Math.random()` without a seed. |
| `window.CUES` | Sound cues `[{t, k}]`. `k` is one of `click tap key tick pop snap chime thud swell`. The renderer synthesizes them, so sound is always in sync with the picture. |
| `window.boot()` | Loads fonts and assets, then sets `window.READY = true`. |
| `#stage` | The element that gets captured. |

## Step 1: decide the one point (before any code)

Write these down and show them to the person before building:

1. **The point, in one sentence a stranger understands.** "Your agents keep working in the cloud, so nothing runs on your machine." Not three features. One.
2. **What makes it true and different.** Check this against the product, not the marketing. If the difference you want to show is not actually unique (for example "it keeps running when the laptop is closed", when the local version does that too), the whole video teaches something false. Find the honest difference first.
3. **The before and the after.** A change is only visible against what it replaces. Most videos that "don't come across" are missing the before.
4. **The single image that carries it.** One visual metaphor the eye understands without reading: cards lifting off a laptop and forming a cloud, a board where the cursor fails to drag a card because the work moves it. This image is the video. Everything else supports it.
5. **A beat sheet with timestamps.** 20 to 35 seconds total. Example: 0 to 3 s before, 3 to 8 s the change happens, 8 to 18 s the payoff grows, 18 to 24 s the title, 24 to 28 s the ending.

When the person rejects a version, ask whether the problem is the idea or the execution. Adding decoration to the same shot (glass boxes, glows, extra captions) rarely fixes a video that does not land. Changing the structure or the point of view usually does.

## Step 2: get the real UI, exactly

- **Rebuild the UI from the product's source code or real screenshots, never from memory.** Read colours, fonts, sizes, radii, icon set and copy from the code (theme files, component styles, translation strings). Write them into a short `ui-spec.md` and build from that. A person who uses the product will spot one wrong colour or a made-up label instantly, and it makes the whole video feel fake.
- **Use the product's own words** for every label, button and status. If the app says "Needs input", the video says "Needs input".
- **It must not look like a screen recording.** Frame it tight, crop to the part that matters, scale it up, give it depth. Real UI, cinematic camera.
- **Never invent a claim.** Every number, feature and status in the video must be true for the version that is out today. Check what is shipped versus still in beta.

## Step 3: craft rules

**Story**
- One scene per idea, and the last thing in one scene becomes the first thing in the next (a card shrinks into the title, a dot becomes the logo). Never a camera tour around one static screen.
- Show, don't caption. If a sentence on screen is doing the explaining, the picture is not working yet.
- End on the product's own mark: icon, name, URL. Simple and confident.

**Type and copy**
- One big title plus at most one plain sentence. Big enough to read on a phone at arm's length (title 100 px or more at 1080p, body text 36 px or more).
- The title is written by the feature's own mechanic: typed if it is about typing, ticked in if it is about tasks, flipped in on a split-flap board if it is about status.
- No slogans and no narrator sentences ("Close it. Turn it off. Leave it at home."). They read as AI-written. Prefer the product's own wording, or the person's own words.

**Motion**
- Quick moves that settle slowly: quint in-out by default, a small overshoot (`back`) for things that land.
- A slow camera push-in under everything, and a small bump on the key moment.
- Nothing just fades in from nowhere. Things arrive from somewhere, turn into something, or are caused by something visible.
- Hold the important frame long enough to read: about 1 second per 4 words of text.

**Look**
- Dark ground, one accent colour that matches the brand, a soft glow that follows the action. Restraint reads as premium.
- If the brand says no blue or no glow, follow the brand. The brand's rules beat this skill's defaults.

**Sound**
- Small UI sounds on real events (a click when something is clicked, a soft thud when the title lands). No whooshes, no risers on every cut.
- Music: start the track at an offset so a strong beat lands on the key moment (`--music-start`). The renderer loops a short track and fades it out over the last 1.5 s. Listen to the whole thing before sending: music must run to the end.
- Ask the person to pick the track. Music taste is personal, and "it feels like pop" is a common reason a good video gets rejected.

## Step 4: review loop (in this order, every time)

1. **Stills** of 4 to 6 key moments with `--snap`. Fix composition, type size and UI accuracy here, where each try takes seconds.
2. **480p preview** with `--preview`. Watch it start to finish for timing. Then open the grid (`out/*-grid.jpg`) and check every cell for text running under other elements, anything cut off at the frame edge, and empty dead frames.
3. **Phone check.** Look at a still at 400 px wide. If the title is hard to read, it is too small.
4. **Show the preview to the person and wait for a yes.** Never render the final before that. A 1080p render takes minutes, a preview takes seconds.
5. **Final** at 1080p, then watch it once more with sound.

Keep every version: copy the page to `video.v3.html` before a big change, so "go back to the one from yesterday" takes a second.

## Common ways it goes wrong

| Symptom | Usually the cause |
|---|---|
| "I don't get what it's about" | No before, or more than one point, or the message is in small captions instead of the picture. |
| "This could be a different feature" | The single image is not specific to this feature. Find what only this feature does. |
| "Looks fake" | UI guessed instead of read from code, or it looks like a screen recording. |
| "Looks AI-made" | Slogan copy, generic gradients, everything centred and fading. |
| Jumps or flicker | State carried between frames, or unseeded randomness. Every frame must be a function of `t` only. |
| Text cut off on one frame | Only visible in the grid. Always look at the grid. |
| Audio ends early or is mono | Music shorter than the video, or a mono mix. The renderer loops music and writes stereo. |

More detail, including 3D scenes, real UI on device screens, exporting for each platform, and the sound palette, is in [reference.md](reference.md).
