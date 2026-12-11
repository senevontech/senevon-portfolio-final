# Hero video: Higgsfield prompts and settings

Story (one locked camera, ~24 s): an empty lot at night → a square building rises →
its facade is clad in dark LED panels → the facade lights up and **SENEVON INC** glows →
the sun rises and the whole city turns to day, while SENEVON INC keeps glowing.

Two versions with the same story: **Desktop 16:9** and **Mobile 9:16**.

---

## Why keyframes first

Video models drift when one prompt has to carry five story beats, and text like
"SENEVON INC" often comes out misspelled. So:

1. Make **4 still keyframes** with an image model, all with the exact same camera and city.
2. Animate **3 clips** between them using **Start frame + End frame** (image-to-video).
3. Join the clips. Clip 1 ends on the frame clip 2 starts on, so the cuts are invisible.

This also gives perfectly aligned night and day stills, which we can use for the
two-layer hover effect and as the poster image while the video loads.

---

## Step 1: Keyframes (image generation)

Settings
- Model: the most photoreal image model in Higgsfield (one that renders text well).
- Aspect ratio: **16:9** for desktop, **9:16** for mobile. Generate each set separately; don't crop.
- Highest resolution available (2K or 4K).
- Make K1 first. For K2–K4 use **image edit / reference** with K1 attached, and start
  the prompt with the "keep" line, so the camera and the city never change.

### Shared scene block (paste at the start of every keyframe prompt)

**Desktop 16:9**
```
Ultra-photorealistic cinematic still, shot on ARRI Alexa 35 with an 85mm lens, locked-off tripod.
The camera faces the main building perfectly straight on: lens axis at exactly 90 degrees to the
front facade, at the building's mid-height, from a rooftop across a wide avenue. Vertical lines
perfectly straight, no perspective tilt, symmetrical composition.
The main building is a 12-storey cube with a perfectly square front facade and a flat roof,
standing alone in the exact center of the frame and filling about 40% of the frame width.
It is surrounded by a dense modern downtown: taller towers on the left, right and behind it,
each carrying huge LED billboard screens showing abstract glowing color gradients in teal,
magenta and amber. The surrounding towers and their screens are softly out of focus and veiled
in light atmospheric haze, so they feel distant. Wide avenue in the foreground at the bottom of
the frame. Natural film grain, realistic materials, physically accurate light.
```

**Mobile 9:16**: same block, with the composition sentence replaced by:
```
The main building is a 12-storey cube with a perfectly square front facade and a flat roof,
standing in the exact center of the frame and filling about 80% of the frame width, with tall
open sky above it and the avenue below it.
```

### K1: Night, empty site
```
[shared scene block]
Deep blue night. The main building does not exist yet: in its place is a construction site with
an exposed concrete foundation, rebar sticking up, one tower crane, stacked steel beams and a few
bright work lights. Wet asphalt on the avenue reflects the colored LED screens of the surrounding
towers. Light car-light streaks on the avenue.
```

### K2: Night, finished building, LED skin OFF
```
Keep the exact same camera, framing, lens, lighting and surrounding buildings as the reference
image. Change only the construction site:
The cube building is now fully built, 12 storeys, crane and scaffolding gone. Its entire front
facade is covered edge to edge by a seamless grid of matte black LED panels, completely switched
off, no light at all, reading as a dark square silhouette against the glowing city.
```

### K3: Night, LED facade ON with the text
```
Keep the exact same camera, framing, lens, lighting and surrounding buildings as the reference
image. Change only the facade of the main building:
The black LED facade is switched on. Across the whole facade, giant letters spell
"SENEVON" on the first line and "INC" on the second line, centered, clean bold geometric sans-serif,
filling most of the facade width, glowing bright white with a soft bloom and slight halation.
The light spills onto the wet avenue below. Spelling must be exactly S-E-N-E-V-O-N and I-N-C.
```

### K4: Morning, city in daylight, text still glowing
```
Keep the exact same camera, framing, lens, buildings and facade text as the reference image.
Change only the time of day:
Early morning just after sunrise. The sun is low on the left of the skyline (desktop) / just
above the skyline (mobile), warm golden light rakes across the city from the side, long soft
shadows, clear pale-blue sky with a few thin clouds, light morning haze. Street lights are off and
the surrounding LED screens look faded in the daylight, but the giant "SENEVON" / "INC" letters on
the main building still glow brightly, clearly visible against the daylight.
```

Check each keyframe before moving on: same camera, same buildings, correct spelling.

---

## Step 2: Video clips (image-to-video, Start + End frame)

Settings (all clips)
| Setting | Value |
|---|---|
| Mode | Image-to-video, **Frames** (Start frame + End frame) |
| Model | **MAGI-2** or **Happy Wan** (both take start+end frames and long durations). Alternatives: Seedance 2.0, Kling with start/end frame |
| Aspect ratio | 16:9 (desktop) / 9:16 (mobile). Must match the keyframes |
| Resolution | 1080p |
| Camera motion | **Static / none**. Don't pick any camera preset |
| Audio | Off (the hero video plays muted) |
| Prompt enhance | Off, if the option exists |
| Variations | 2–4 per clip, keep the best |

Add this line to the end of every video prompt:
```
Static locked-off camera, no camera movement, no zoom, no pan, no shake. Photorealistic, natural motion.
```
Negative prompt (if the model has the field):
```
camera movement, zoom, pan, handheld shake, warped buildings, bent vertical lines, misspelled text,
extra letters, flicker on the main facade text, cartoon, CGI look, low detail
```

### Clip 1: K1 → K2 (10 s): construction time-lapse
```
Night-time construction time-lapse of the main building, filmed from a fixed tripod. Starting from
the bare foundation, the cube rises floor by floor: a steel frame climbs upward, concrete slabs are
poured, work lights flicker and move, the tower crane swings beams into place, tiny worker lights
move across the floors. When the 12th floor is complete, black LED panels are fitted across the
front facade row by row from bottom to top until the facade is fully covered and dark. The crane is
removed. Around it, the city keeps living at normal speed: LED screens on the surrounding towers
change colors, car-light trails stream along the wet avenue.
```

### Clip 2: K2 → K3 (6 s): the facade lights up
```
Real time, night. The finished building stands still and completely dark for two seconds. Then the
LED facade powers on: a thin line of light scans from the bottom of the facade to the top, the
pixels flicker to life, and the giant letters "SENEVON" and "INC" ignite and settle into a bright,
steady white glow with soft bloom. The glow spills onto the wet avenue. The surrounding city stays
unchanged.
```

### Clip 3: K3 → K4 (8 s): sunrise
```
Dawn time-lapse from a fixed tripod. The sky shifts from deep night blue to violet, then orange,
then clear morning blue as the sun rises over the skyline. Golden sunlight sweeps across the
buildings from the side, shadows shorten, street lights switch off and the surrounding LED screens
fade in the daylight. The giant "SENEVON" and "INC" letters on the main building stay perfectly
steady and keep glowing brightly the whole time.
```

### Optional: one single clip instead of three
If you want to try it in one go (MAGI-2 or Happy Wan, **24 s**, Start = K1, End = K4):
```
One continuous shot from a fixed tripod, perfectly frontal to the main building. Night: on an empty
construction site a cube building rises floor by floor in time-lapse, steel frame, concrete floors,
crane swinging, until 12 storeys stand complete. Black LED panels cover the front facade row by row
until it is fully dark. The dark building holds for two seconds. Then the facade powers on with a
bottom-to-top scan and giant glowing letters "SENEVON" / "INC" light up in bright white with soft
bloom. A few seconds later dawn arrives in time-lapse: the sky turns violet, orange, then clear
blue, the sun rises over the skyline and golden light floods the whole city, while the "SENEVON INC"
letters keep glowing. Surrounding towers carry distant, softly blurred LED screens. Static
locked-off camera, no camera movement. Photorealistic.
```
Expect more retries with this route; the three-clip route gives more control.

---

## Step 3: Join and export

- Join clip 1 + 2 + 3 in any editor (CapCut, Premiere, DaVinci). Trim the duplicate frame at each joint.
- Export **two** files per version, and send them to me as they are; I'll compress for the web:
  - Desktop: 1920×1080, H.264 MP4, high quality
  - Mobile: 1080×1920, H.264 MP4, high quality
- Also send K1–K4 stills for both versions (used as poster images and for the hover layer).

Text tip: if "SENEVON INC" keeps coming out wrong, generate K3/K4 with the facade simply glowing
(no letters). I can then place crisp, real text on top in the website. It stays sharp on every screen,
is readable by search engines, and can be changed at any time.
