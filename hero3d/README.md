# Hero film (Blender)

The landing-page hero (`web/components/hero/ScrollHero.tsx`) scrubs a 120-frame film as you
scroll. The film and its hover layer are rendered from a procedural Blender scene built here.
No Blender add-on is needed: everything runs from the command line.

```
./render_all.sh            # build the city, render both variants and all passes, grade (~15 min, RTX 4060)
python export.py           # write the frames and hover layer into web/public/hero/scroll/
```

Then bump `FILM` in `ScrollHero.tsx` so browsers fetch the new frames.

| File | What it does |
|---|---|
| `make_tex.py` | LED facade texture for the Senevon tower, from `web/public/logo/logo-light.png` → `tex/led.png` |
| `build_city.py` | Builds the city (≈31k buildings, street grid, LED screens, the tower) → `city.blend` |
| `render.py` | Renders one variant/pass: `story` (120 frames), `lit` (final frame, every light on), `id` (final frame, building-id map) |
| `post.py` | Bloom, the orange grade (fades in with the material stage), tone curve → 8-bit PNG |
| `export.py` | WebP frames, poster JPEGs, `glow.webp`, `zones.png`, `zones.json` |

## The story

Stage values are set per frame by `render.py` and read by the shaders as scene properties,
so nothing recompiles between frames. Boundaries match `STAGE_AT` in `ScrollHero.tsx`.

1. **Blueprint**: white wireframe city, wide establishing view.
2. **Spark**: an orange spark runs outward from the tower base along the street grid.
3. **Signal**: orange neon climbs every building.
4. **Material**: materials and lights sweep outward from the tower; the orange grade fades in.
5. **Presence**: the tower's LED facade powers on with the Senevon logo; the camera settles.

## Hover layer

On the final frame, hovering a building lights its windows, LED screens and the street lights
around it. `render.py` renders the final frame twice (at rest and with `power = 1`) plus a
building-id map (Raw view, `bid` encoded in R and G). `export.py` stores the difference as
`glow.webp` and the ids (only buildings ≥ 120 px on screen, grown 10–12 px into the street)
as `zones.png`. The browser cuts out a building's slice of the glow and adds it on top.

`_previous_film/` holds the film this replaced.
