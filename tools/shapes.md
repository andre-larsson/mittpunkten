# Things that were there in 1998, but looked different

The town of Eslöv is being rolled back to 1998 for a game. The map is today's.
It is settled which things stood in 1998. Your question is a different one: did
they have the size and shape that the map draws?

## The pictures

Each thing has a label and three views of the same place, north up: the bare
1998 photo, the 1998 photo with the map's outline in yellow, today's photo with
the same outline. The 1998 photo is black and white, 1 m per pixel, so it is soft.

Outlines can lie 1 to 4 m beside the roof in both photos, because roofs lean and
the map was drawn from other photos. That is no change. Compare shapes, not
places: shift the outline in your mind until it fits as well as it can.

The outline can also differ from today's building, because the map is not
perfect. That does not matter. Only the 1998 roof against the outline counts.

## What counts as changed

- `smaller`: a part of the outline had no roof in 1998: a wing, an extension, a
  lean-to, a joined garage. The part must be at least 4 m deep and at least a
  tenth of the outline.
- `larger`: the 1998 roof went on for at least 4 m outside the outline, as one
  building with it, and that part is not another outlined building.
- `different`: the 1998 roof has clearly another shape or direction.
- `not_there`: nothing of it stood there. This was checked before, so say it only
  when you are certain.

The same words go for car parks, playgrounds and pitches: the paved or worn
ground against the outline.

What does not count: a roof that is lighter or darker, a shadow over a part of
the roof (roofs have a bright south side and a black north side), a tree hanging
over a corner, a neighbour in a terrace, a patio, a car. If trees or shadow hide
the part in question, it is not changed. Most things have not changed. Report
what you would bet on.

## Drawing the 1998 shape

    python3 tools/shapes.py look <out.jpg> a0012 a0040 ...        up to 8 labels, large, with a ruler in metres

Read the corners of the 1998 roof off the ruler, in metres from the top left
corner of the view (a mark each 10 m, numbers each 20 m), in order around the
building. Draw the whole building as it was, not only the part that changed. Keep
to the corners of the yellow outline where the building has not changed: the
command prints them. If the photo shows the unchanged part shifted by 2 m from
the yellow outline, keep the yellow outline's position and shift your new part with it.
Simple shapes with right angles, no more corners than needed.

Then look at what you drew, blue on the 1998 photo, and correct it:

    python3 tools/shapes.py draw <out.jpg> <answer.json> a0012 a0040 ...

## The answer

    {"pages": ["p000", "p001"],
     "changed": {"a0012": {"verdict": "smaller", "outer": [[20.1, 14.0], [31.5, 14.2], [31.3, 25.0], [20.0, 24.8]]},
                 "a0040": {"verdict": "not_there"}}}

`pages` lists every page you have looked at. Everything on them that is not under
`changed` counts as having the map's shape.
