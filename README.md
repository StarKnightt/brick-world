# Brick World

A cozy toy-brick town by a lake that builds itself around you, in a browser tab, made in three.js on
WebGPU. You drive a little red brick car along a table-top at golden hour, and just ahead of you
bricks drop out of the air and click into place: houses, trees, roads, a station, the train's track.
A small steam train runs round the edge, boats cross a lake of clear blue tiles, and little people
walk about and wave. The bricks, the people, the room behind the table, the music and every click are
all made in code. There are no image files, 3D models or audio recordings behind any of it.

![Shots from the film: a house assembling, the car up close, the park, the station, the harbour, a flight over the town and the whole table](media/reel.webp)

*Cuts from the film, which `tools/record.mjs` draws frame by frame from the running game. Nothing in
it is composited and nothing is retouched.*

<p align="center">
  <a href="https://starknightt.github.io/brick-world/"><img src="https://img.shields.io/badge/play_it-live-e9b96b" alt="Play it live"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-e9b96b" alt="MIT license"></a>
  <a href="https://github.com/StarKnightt/brick-world/stargazers"><img src="https://img.shields.io/github/stars/StarKnightt/brick-world?style=flat&color=e9b96b" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/prasenx"><img src="https://raw.githubusercontent.com/StarKnightt/StarKnightt/main/assets/support/bmc-button.png" alt="Buy me a coffee" height="44"></a>&nbsp;&nbsp;<a href="https://github.com/sponsors/StarKnightt"><img src="https://raw.githubusercontent.com/StarKnightt/StarKnightt/main/assets/support/github-sponsor.svg" alt="Sponsor on GitHub" height="44"></a>
</p>

**Play it: https://starknightt.github.io/brick-world/**

For a hands-off tour, [`?director=0`](https://starknightt.github.io/brick-world/?director=0) plays nine
shots in a loop, and adding `&hud=0` hides every piece of interface.

It runs on WebGPU and falls back to WebGL 2. It was built and measured on an RTX 4060. Phones get a
lighter setting by themselves. Browsers hold sound until your first tap or key.

## Running it locally

Open `index.html` in Chrome or Edge. It is one self-contained file that runs straight from disk, with
three.js bundled in.

To change it:

```
git clone https://github.com/StarKnightt/brick-world.git
cd brick-world
pnpm install
pnpm dev        # live development server
pnpm build      # rebuilds index.html
pnpm preview    # serves the built file on localhost
```

GitHub Pages serves the root `index.html`, so a change ships when the rebuilt file is pushed. The
build fails if the page asks for an external script or stylesheet.

![A house half built, with the next brick hovering just before it snaps down](media/01-first-bricks.webp)

## Controls

| Key or action | What it does |
|---|---|
| **W** / **S** or up / down | Drive and reverse |
| **A** / **D** or left / right | Steer |
| **Space** | Brake |
| Click, then move the mouse | Look around. The click locks the pointer and **Esc** frees it. If a browser refuses the lock, drag instead |
| **C** or the camera button | Cinematic tour. Press again, or touch the wheel keys, to take the car back |
| **N** | Next shot of the tour |
| **R** or the red button | Knock it all down and build it again |
| **M** or the green button | Sound on and off |
| **H** | Hide the interface |

On a touch screen, drag on the left side to drive (a stick appears under your thumb) and drag on the
right side to look. The three brick buttons do the rest.

| URL option | Effect |
|---|---|
| `hud=0` | No interface at all, for recording |
| `director=0..8` | Starts the tour at that shot; add `hold` to stay on it |
| `quality=high` / `medium` / `low` | Overrides the automatic setting |
| `webgl` | Uses the WebGL 2 path |
| `mirror=0` | Turns the lake's mirror off |
| `all` | Starts with the whole town already built |
| `cam=hero` | A fixed shot: `hero`, `wide`, `ground`, `away`, `motion` |
| `view=px,py,pz,tx,ty,tz,fov` | Any fixed camera |
| `debug` | Frame rate and draw counts in the console |

![Two finished houses with window boxes, a lamp by each door and flowers on the corner](media/02-two-houses.webp)

## The nine shots

| Shot | What happens in it |
|---|---|
| Over the table | A high flight across the finished town, the train running along the front |
| Fly down | From high above into the main street, whose houses finish as the camera arrives |
| First bricks | A macro of one house going up course by course, then its neighbour and the street furniture |
| Wheel height | Low and close behind the red car, each house going up just ahead of it |
| Lake road | The camera rides beside the red car while the street assembles ahead of it |
| Park | A fountain, then trees, benches and flower beds drop into the green, and two houses behind |
| Station | The platform and station building assemble, and the train rolls in |
| Harbour | The pier lays itself over the water and the lighthouse stacks up |
| Whole table | The camera climbs as a ring of building sweeps out across the table, and the train comes round the near side |

![The red car on the lake road, little people waving](media/03-lake-road.webp)

## What is in it

- **About 46,000 pieces:** some 15,500 bricks, plates, tiles, slopes and round parts, with 30,000
  blank studs on them, in 384 separate builds.
- **The town:** sixteen houses with no two alike, a café with a striped awning, a clock tower, a
  station and platform, a lighthouse, a windmill, a pier, a fountain, lamps, benches, fences, mail
  boxes and flower beds.
- **Trees** stacked from round green plates, firs from cones, reeds and rocks along the shore.
- **Traffic:** four town cars that stop for you, hang back when they are behind you, and hurry on when
  you tail them.
- **A steam train** with two coaches that is out on the line when you arrive, sets off with a whistle
  when you do, stops at the platform each lap and puffs white round pieces from its chimney.
- **A loading screen** where a little brick house goes up as the town gets ready.
- **Two boats**, one moored and one circling with a wake of white round pieces.
- **Little people** who walk, sit, wait for the train, wave, and hop out of the way of your bumper.
- **The room:** a sunlit window, a bookshelf, fairy lights, tubs of spare bricks and loose pieces on
  the wooden table.
- **Sound:** snapping clicks timed to each landing, a soft marimba tune, birds, room tone, the engine,
  the train and the lake, synthesised with Web Audio.
- About 5,000 lines of JavaScript in `src/`, blank and comment lines aside.

![Trees, a fountain and benches in the park](media/04-park.webp)

## How it works

### Bricks that fall on the GPU

Every part is one record of twenty numbers: where it ends up, its size and colour, and when it starts
to fall. The vertex shader does the rest. A part tumbles a little as it drops, squares itself up,
hangs for a beat just above its place, snaps down and gives one tiny bounce with a brief gleam. The
CPU only writes a record once. The landing times are known in advance, so each click is scheduled for
the frame its brick arrives.

Bevels stay the same width on any brick size because each corner of the mesh knows which way to
stretch. Studs are separate instances that remember where they sit on their brick, so they tumble with
it, and a stud hidden under a finished brick is dropped once that brick lands.

### What gets built when

The town is split into 384 builds. Each frame the builder looks for ones near the car or ahead of it,
favours what the camera can see, and lets only a few large ones run at once so a house is something
you watch and not a flash. Track is laid just ahead of the train.

![The train pulling into the finished station](media/05-station.webp)

### The lens

The look of a macro photograph comes from a depth of field with its own focus map: distance from the
subject, plus soft bands at the top and bottom of the frame, as a tilt-shift lens would give. The blur
is one gather at half resolution or less, where a sample only counts if its own blur is wide enough to
reach the pixel, so sharp bricks keep clean edges against a soft room. A light grade keeps shadows cool
against the warm sun.

![Low behind the red car, the room soft beyond it](media/09-wheel-height.webp)

### Light and water

One low sun casts the shadows, with the shadow map snapped to whole texels so edges do not crawl.
The room is built from simple shapes and rendered once into a cube map, which lights the plastic and
gives it something to reflect. The lake is a grid of clear tiles riding a slow swell, each slightly
off level, with small moving glints toward the sun and, on the high setting, a low-resolution planar
mirror.

![The moored boat and the pier, with pieces of the lighthouse on their way down](media/06-harbour.webp)

## Performance

Measured on 2026-12-08 on an RTX 4060 with a Ryzen 5 7600X, at 1920×1080 on the high setting, in
headless Chromium on WebGPU, on a desktop with other applications open. `pnpm perf` holds real keys
down for a 26-second lap of the road while the town builds:

| Drive lap | Result |
|---|---|
| Frames | 5,002 |
| Average | 193 fps |
| Median frame | 5.0 ms |
| 99th percentile | 10.0 ms |
| Worst frame | 25.1 ms |
| Frames over 20 ms | 1 |
| Draw calls / triangles | up to 318 / 7.0 million |

This browser tops out near 200 fps (an empty page also reads 5 ms), so the median is a ceiling of the
tool and not the cost of the game. What it does show is that frames arrive well inside the 16.7 ms a
60 fps screen allows. The widest shot of the tour draws the most: 444 draw calls and 8.9 million
triangles.

**The cinematic tour** (`node tools/perf.mjs --tour`) was timed twice, back to back, on 2026-12-08
with no game or recording running. Times are in milliseconds, first run / second run:

| Shot | Median | 99th percentile | Worst frame | Frames over 20 ms |
|---|---|---|---|---|
| Over the table | 5.1 / 5.1 | 15.0 / 15.0 | 25.0 / 20.0 | 2 / 0 |
| Fly down | 5.0 / 5.0 | 10.1 / 10.1 | 15.1 / 15.1 | 0 / 0 |
| First bricks | 5.0 / 5.0 | 5.1 / 5.1 | 10.0 / 10.1 | 0 / 0 |
| Wheel height | 5.0 / 5.0 | 5.1 / 5.1 | 20.0 / 25.0 | 0 / 1 |
| Lake road | 5.0 / 5.0 | 5.1 / 5.1 | 10.0 / 10.1 | 0 / 0 |
| Park | 5.0 / 5.0 | 10.1 / 10.1 | 15.0 / 15.1 | 0 / 0 |
| Station | 5.0 / 5.0 | 10.0 / 10.0 | 10.1 / 10.2 | 0 / 0 |
| Harbour | 5.0 / 5.0 | 5.2 / 5.2 | 14.9 / 10.1 | 0 / 0 |
| Whole table | 5.0 / 5.0 | 10.1 / 10.1 | 15.1 / 15.1 | 0 / 0 |

That is 2 frames over 20 ms out of 16,385 in the first run and 1 out of 16,396 in the second. The wide
flight over the town is the heaviest. Earlier timing runs had shown stalls as long as 1.5 s, some of
them while a game shared the card; neither of these runs had one.

![The whole table from above](media/07-whole-table.webp)

## What is not good enough yet

- **Loading can hold still for a moment.** In 11 loads of the live page in a headless test browser,
  the loading screen once stopped drawing for 1.3 s while the first shaders compiled. The other loads
  paused for 0.6 s at most. Why the long hold happens only sometimes is not known.
- **Phones were only emulated.** The touch controls and layouts were tested in Chromium's phone mode
  on the desktop card. No frame rate has been measured on a real phone.
- **Old stalls are not explained.** Some earlier timing runs of the tour stalled for up to 1.5 s. Two
  runs on an idle card did not repeat it, but the cause was never pinned down.
- Only Chromium on Windows was tested. Safari and Firefox were not.
- The room holds up only because it is out of focus. In the high shots it reads as soft blocks of
  colour.
- Real toy plastic has mould lines, scratches and slightly uneven gloss. Here only the roughness
  breaks up the highlights, so some large faces still look too clean.
- The little people are simpler than real toy figures and their walk is stiff. Faces are only readable
  close up.
- The water has no real refraction, and the mirror is soft and skips the studs.
- Steam is a handful of tumbling pieces, charming from a distance and plainly repeated up close.
- Nothing can be knocked over: walls stop the car, and that is all the physics there is.
- The town is one fixed layout. It rebuilds itself, but it does not grow somewhere new.

## The film

![High over the town, the train running along the front of the table](media/08-flyover.webp)

`pnpm video` records the nine shots as separate clips into `media/cinematic/`, and cuts a 60-second
film from them that ends on the reveal, with no screen recording. Each frame is drawn at 3840×2160 and scaled to 1920×1080 while the town
advances exactly 1/60 s, then encoded at 60 fps with NVENC. The game logs every sound it makes, and
the same synthesiser renders them again offline, so picture and sound stay in step. The video files
are not in the repository.

## Tools

The capture and test tools drive the real game in Chromium (headless, except `pnpm check`, which
opens a window) and stop if they are not on the NVIDIA GPU. They were written for Windows. Install their browser once with
`pnpm exec playwright install chromium`; recording also needs ffmpeg with NVENC on the PATH.

| Command | What it does |
|---|---|
| `pnpm check` | The [world-taste](https://github.com/StarKnightt/world-taste) check: fixed cameras set beside reference photos, in `.world-check/`. Needs a clone of it next to this folder, and your own photos in `refs/` |
| `pnpm perf` | Drives a lap with real key presses, times the frames, then tests walls, water and table edges |
| `pnpm video` | Records the clips and the cut |
| `node tools/media.mjs` | Cuts the pictures on this page from the clips |
| `node tools/storyboard.mjs` | A contact sheet of the tour's shots |
| `pnpm shot --shot "name\|query\|ms"` | Quick screenshots |

## Layout

```
index.html      the built game, one self-contained file
src/
  main.js       boot, frame loop, URL options
  game.js       the world put together: building, actors, cameras, sound cues
  bricks/       part geometry, colours, instance pools, the brick model format
  world/        layout, houses, nature, props, ground and track, the town
  build/        what falls when, and the pools it falls into
  actors/       car, traffic, train, boats, people
  camera/       chase camera and the tour director
  render/       renderer, materials, lights, room, table, lens
  audio/        the synthesised soundtrack
  ui/           controls and HUD
  capture/      frame-by-frame recording
  core/         maths and seeded random numbers
tools/          check, timing, screenshot, recording and build scripts
media/          the pictures on this page
```

## Zero assets

There are no texture, model or audio files, and no loader for any. The only network call in `src/` is
the recorder posting its own frames back to the tool that drives it. The pictures in `media/` are
output of the game, not input to it.

## How it was built

Claude Sonnet 5.5 built it in Claude Code from a short written brief, using the
[world-taste](https://github.com/StarKnightt/world-taste) skill for art direction. The declared world
is a toy-brick town by a lake of clear blue tiles on a wooden table, at golden hour. The direction was
a "tabletop macro golden hour", with the dials at realism 9, density 8 and life 8.

## Credits

Built with [three.js](https://threejs.org) (MIT), Vite and Playwright.

The reference photos were used only as local visual targets while building. They are not part of the
game, and `refs/` is not committed or shipped. All are from Wikimedia Commons (licence texts:
https://creativecommons.org/licenses/). The descriptions here are ours:

| Reference | Author | Licence |
|---|---|---|
| [Brick town hall and street](https://commons.wikimedia.org/?curid=166282508) | Tom Igodt | CC0 |
| [Evening street, tilt-shift](https://commons.wikimedia.org/?curid=127005558) | Cuong Tran | Public domain |
| [Miniature gate tower](https://commons.wikimedia.org/?curid=75476392) | joiseyshowaa | CC BY-SA 2.0 |
| [Brick city on a table](https://commons.wikimedia.org/?curid=32640144) | Andrew Lee | CC BY 2.0 |
| [Brick railway station](https://commons.wikimedia.org/?curid=145857011) | Thomas Quine | CC BY 2.0 |
| [Village, tilt-shift](https://commons.wikimedia.org/?curid=87837901) | Marsel Minga | CC0 |
| [Corner of a green plate, macro](https://commons.wikimedia.org/?curid=135527239) | Andrew Parlette | CC BY 2.0 |
| [Brick garden diorama](https://commons.wikimedia.org/?curid=197941100) | Adam Purves | CC BY 2.0 |
| [Loose coloured bricks](https://commons.wikimedia.org/?curid=6068229) | Alan Chia | CC BY-SA 2.0 |
| [Toy figure on a skateboard](https://commons.wikimedia.org/?curid=106397450) | Nelsnelson | CC BY-SA 4.0 |
| [Brick harbour model](https://commons.wikimedia.org/?curid=25932667) | Hopfare368 | CC BY-SA 3.0 |
| [Brick yacht, bow view](https://commons.wikimedia.org/?curid=17775507) | Bill Ward | CC BY 2.0 |
| [Brick passenger train](https://commons.wikimedia.org/?curid=12472058) | Josh Hallett | CC BY 2.0 |
| [Wooden toy railway](https://commons.wikimedia.org/?curid=47266870) | woodleywonderworks | CC BY 2.0 |
| [Brick garden diorama with figures](https://commons.wikimedia.org/?curid=197941108) | Adam Purves | CC BY 2.0 |

This project is not made by, affiliated with or endorsed by any toy maker.

## Licence

MIT. See [LICENSE](LICENSE).

Built by [Prasenjit Nayak](https://prasen.dev) ([@prasenx](https://x.com/prasenx)).
