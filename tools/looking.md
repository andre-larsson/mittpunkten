# How to look through the sheets

The town of Eslöv is being rolled back to 1998 for a game. The map is today's.
You look at photo sheets and say, for every numbered thing, whether it stood
there in 1998.

## A sheet

Four views of the same square, all aligned, north up:

- top left: the 1998 photo, bare. Black and white, 1 m per pixel, so it is soft.
- top right: today's photo (2026), bare.
- bottom left: the 1998 photo with today's map drawn on it.
- bottom right: today's photo with today's map drawn on it.

Yellow is a building, blue a road or path, pink a hedge, fence or wall, green a
car park, playground or pitch. Grey things have no number: they belong to
another sheet, so leave them. A dot marks each end of a line. The ruler on the
edges is in metres from the top left corner of the view. Sheets differ in
scale: a view is about 94, 164 or 304 m across.

Outlines can lie 1 to 4 m beside the thing in the photo, because roofs lean and
the map was drawn from other photos. Find the thing in the bottom right view
first, see how far off the outline is there, then look at the same place in
1998. Always compare with the bare views: the lines and numbers hide things.

## The verdicts

- `there`: it stood there in 1998, at least most of it.
- `not_there`: the 1998 photo shows something else in that place: a field,
  bare ground, a lawn, a yard, or another building.
- `reshaped`: only for roads and paths. The road was there and joined the same
  places, but ran differently: a plain junction that is now a roundabout, a
  street or path that lay more than 5 m to the side.
- `cant_tell`: trees or deep shadow hide the place, or the photo is truly too
  soft. Use this only after a real look, and never as a guess.

**Buildings.** Look for a roof with the same shape and size in the same place,
with a shadow on its north or north-west side. Roof colours can have changed.
- One house of a terrace has no edges of its own: judge the terrace.
- If a different building stood there (other shape, size or direction), the
  verdict is `not_there`, and you draw the old one, see below.
- If it has been extended since: `there` if at least two thirds of today's
  outline stood then. If less did, it is `not_there`, and you draw the old part.
- Do not trust a yard: many halls were built on old gravel yards. A light flat
  surface without a shadow and without the building's edges is a yard, not a roof.
- A small shed on open ground with nothing to see is `not_there`. A small shed
  under trees or in dark shadow is `cant_tell`.

**Roads and paths.** Look for a strip that follows the same course. Judge only
the part of the line that lies on this sheet.
- If less than half of that part was there, it is `not_there`.
- A pavement or cycle lane right beside a street, or a crossing over it, is
  `there` if the street is there and has the same shape.
- A road hidden by tree crowns is `there` if it shows at both ends of the hidden
  part and in the gaps. If you see nothing of it, it is `cant_tell`.
- A new slip lane or a new path across old grass is `not_there`.
- A lane through a car park or a yard is `there` if the yard was in use then.
- A field edge, a ditch, a row of trees or the edge of an estate is not a path.
- A path in the open that shows no strip is `not_there`, however likely it seems.

**Hedges, fences and walls.** `there` if a line shows, or if the garden it goes
around was there and nothing speaks against it. `not_there` if the place was a
field or the plot was laid out differently.

**Car parks, playgrounds, pitches.** `there` if the ground was used that way or
was paved then.

## Buildings the map lacks

Report every building that stands in the 1998 photo and is not in the map, if it
is 50 m² or larger (about 7 × 7 m). In the map means that an outline of the same
building lies there, yellow or grey. An old building under the outline of a new
one is not in the map: report it. Most were torn down since. Some still stand
today and were never mapped: report those too, with `"today": true`. Give the four corners of the roof in metres from the top left
corner of the view, read off the ruler, in order around the building. A long or
bent building can have more corners. Leave out cars, lorries, trailers, piles
and shadows. If the edge of the sheet cuts the building, add `"cut": true` and
give the corners of the part that shows. Report only what you would bet on.

## A closer look

When you are not sure of a number, do not crop pictures yourself. Ask for all
the doubtful numbers of your sheets in one picture:

    python3 tools/closeup.py <out.jpg> s123:4,7 s124:1,2,9

It shows each one enlarged: 1998 bare, 1998 with the outline, today with the
outline. Up to about 16 numbers fit in one picture.

## The answer

A JSON file:

    {"s123": {"there": [1, 2, 5], "not_there": [3], "cant_tell": [4], "reshaped": [],
              "lacks": [{"corners": [[40, 12], [52, 14], [50, 24], [38, 22]], "today": false, "what": "barn"}]},
     "s124": {...}}

Every number of every sheet must be in exactly one of the four lists.
