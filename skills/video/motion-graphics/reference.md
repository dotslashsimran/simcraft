# Motion graphics reference

## Style directions

Pick one in the brief (or take the brand's own) and hold it in every scene. The craft rules in SKILL.md apply to all of them; this is how each one usually gets there.

| Direction | Looks like | Palette and type | Motion | Watch out for |
|---|---|---|---|---|
| Minimal product | Calm UI close-ups, soft light, lots of air | The product's own colours, one accent; the product's font | Smooth, slow camera, quick moves that settle | Grey, empty frames: fill the frame and light it |
| Bold and colourful | Big solid colour fields, huge type, shapes | 3 to 5 saturated colours that work as backgrounds; a heavy display font | Snappy, cuts on the beat, shapes wiping between scenes | Too many colours at once: one background colour per scene |
| Playful | Rounded shapes, characters, stickers, squash and stretch | Warm, friendly colours; a rounded font | Bouncy springs and overshoot | Bounce on everything: keep it for things that land |
| Editorial and data | Charts, maps, numbers, grids, annotation | Paper or ink tones with one highlight colour; a serif or grotesk | Precise: lines drawing on, numbers counting up | Unreadable charts: one number or comparison per scene |
| Retro (pixel, VHS, 80s, early web) | The look of an era | That era's real palette and fonts | That era's motion: stepped frames, scanlines, hard cuts | Pastiche everywhere: keep the content readable |
| Cinematic 3D | Real depth, lighting, camera moves | Mostly dark with lit subjects | Long smooth camera moves | Render time and blur: check sharpness on stills |
| Kinetic type | The words are the picture | One or two fonts, strong contrast | Words move with the voice or the beat | Too much text: each word needs time to be read |

When a brand has a guide, the brand wins over this table.

## 3D scenes (three.js)

Use 3D when depth is the point: a laptop lid closing, cards lifting off a screen, a camera pulling back to reveal scale. Otherwise CSS 3D transforms on the DOM (as in the starter) are faster to build and sharper.

- Install three in the video folder (`npm i three@0.170.0`) and import it with an import map pointing at `./node_modules/three/build/three.module.js`. `render.mjs` serves the folder over a local server, so ES modules and textures load.
- Render on demand: `seek(t)` sets every object from `t`, then calls `renderer.render(scene, camera)` once. Never run your own animation loop while rendering.
- Create the renderer with `preserveDrawingBuffer: true`, so the screenshot sees the last frame.
- Use `polygonOffset` or a few millimetres of distance between stacked flat surfaces (a screen on a laptop lid), or they flicker at a distance.
- Hundreds of copies of the same thing (agents, cards, particles) go in one `InstancedMesh`.

## CSS 3D (often enough, and sharper than WebGL)

A laptop lid closing, cards lifting off a screen and a phone tilting in can all be done with CSS 3D transforms on real HTML, which keeps text perfectly sharp.

- Any `filter` (blur, brightness) or `opacity` below 1 on a container flattens `preserve-3d` under it. Blur only flat layers (a background plate, a flat card stack), never the 3D laptop itself.
- Cards that fly off a tilted screen: put them inside the screen's 3D container at first, so they inherit its tilt, and animate their own `translateZ` outward. Do not try to match the angle by hand.
- Put `perspective` on the stage and `transform-style: preserve-3d` on **every** container between the stage and the 3D object. One missing container flattens all depth under it.
- When two elements sit at the same depth, the one later in the HTML draws on top. Order the HTML on purpose, or give them a few px of `translateZ` apart.
- A rotated element's back face shows its content mirrored. Hide it with `backface-visibility: hidden`, and put a separate element on the back (for example a lid sticker rotated 180deg).
- Laptop recipe: a deck (`rotateX(90deg)` lying flat) and a lid hinged at its bottom edge (`transform-origin: 50% 100%`). Lid open is `rotateX(-105deg)` relative to the deck's plane, closed is `rotateX(-180deg)`; check the sign on a still before animating. Give the lid a 10 px bezel, 18 px radius, a 1 px lighter edge, and a soft elliptical shadow on the ground under the deck.
- Phone recipe: a rounded rectangle (radius about 14 percent of the width), a 12 px dark bezel, a 1 px lighter outer edge, the screen content clipped inside with `overflow: hidden`, and a long soft shadow. Tilt it slightly (`rotateY(-12deg) rotateX(6deg)`) so it reads as an object.

## Real UI on a 3D screen

1. Build the UI as plain HTML and CSS from the UI spec, in a separate file, sized to the device screen (for example 1440x900 for a laptop, 1179x2556 for a phone).
2. Draw it into a canvas each frame, and use that canvas as a `CanvasTexture` on the screen mesh. Set `texture.needsUpdate = true` after drawing. Use `texture.colorSpace = THREE.SRGBColorSpace`, or the colours wash out.
3. Keep the UI's own timeline (status changes, typing) as functions of `t` too, so the screen and the 3D camera stay in sync.
4. Icons: use the product's real icon set (check its package.json). Drawing icons by eye is the first thing a user notices.

## Platforms

| Where | Size | Notes |
|---|---|---|
| X, LinkedIn, YouTube | 1920x1080 | Keep it under 45 s. The first 2 s must already show the product. |
| Reels, TikTok, Shorts | 1080x1920 | Keep the subject in the middle. The top and bottom fifth hold captions and buttons. |
| Instagram feed | 1080x1350 | Re-encoded to 30 fps. |
| Chat apps | 1080p, under 15 to 30 MB | Re-encode with `-crf 23` or a two-pass bitrate if the final is too big. |

## Sound palette

The built-in cues are synthesized in `render.mjs`, so they never drift out of sync and have no licence issues. They suit UI and product videos. For other styles (whooshes, impacts, cartoon sounds, real foley), use your own recordings as file cues: `{t: 4.2, file: 'sounds/impact.wav', gain: 0.8}`. Keep a note of where each sound came from and its licence.

| Cue | Use it for |
|---|---|
| `click` | A cursor click on a button. |
| `tap` | A finger tap on a phone. |
| `key` | One per typed character. |
| `tick` | Small state changes, a counter going up. |
| `pop` | Something appearing: a card, a badge, a notification. |
| `snap` | A morph landing in place. |
| `chime` | Success: merged, approved, done. Use once or twice per video. |
| `thud` | The title landing, or the end mark. |
| `swell` | A soft low rise before a reveal. Give it a length: `{t, k: 'swell', d: 1.5}`. |

Mix: sound effects carry the rhythm when there is no music. With music, keep effects at about `--sfx-gain=1.6` and music at `--music-gain=0.6`, then adjust by ear. Effects that are too quiet make the video feel weightless.

## Working with a person's feedback

- Make several small, clearly different directions as stills before animating any of them. Picking between three stills is easy, while describing what is wrong with one video is hard.
- When feedback is vague ("not impressive", "doesn't come across"), restate the point of the video in one sentence and ask if that sentence is right. Often the video is fine and the point is wrong.
- Keep a short log of what was rejected and why, so you never bring back a rejected idea.
