# The second look

The town of Eslöv is being rolled back to 1998 for a game. You look at enlarged
pairs of photos. Each thing has a label and three views of the same place, north
up: the bare 1998 photo, the 1998 photo with an outline, today's photo with the
same outline. Every view is aligned, but roofs lean and the outline can lie 1 to
4 m off. The 1998 photo is black and white, 1 m per pixel, so it is soft.

If the enlargement does not settle it, open the sheet named beside the label in
your list (data/work/sheets/<sheet>.jpg), which shows more of the surroundings.
Sheet views are explained in tools/looking.md, together with what counts as
there and not there: read its part "The verdicts".

## Labels that start with c: things in today's map

Was the outlined building, road, path, hedge or ground there in 1998? Judge the
outlined thing only. Answer `there`, `not_there`, `reshaped` or `cant_tell`, with
the meanings of tools/looking.md. For a line, judge the whole of it: `there` if
at least half of its length was there. Somebody doubted these, and that says
nothing about which way the answer goes.

    "c012": "not_there"

## Labels that start with l: buildings drawn from the 1998 photo

Somebody drew these because they saw a building in 1998 that the map lacks. The
words beside the label are theirs.

- `right`: a building of 50 m² or more stood there in 1998 and the outline fits
  its roof within about 2 m on every side.
- `redraw`: there is such a building, but the outline is off, cut off, or leaves
  out a part. Give all corners of the whole roof in metres from the top left
  corner of the view, read off the ruler (a mark each 10 m, numbers each 20 m),
  in order around the building. Neighbouring outlines may belong to one building:
  draw it whole once, and call the others `wrong`.
- `wrong`: no building stood there: a yard, a garden, a shadow, trees, vehicles.
  Also `wrong` if you would not bet on it.

    "l007": {"verdict": "right"}
    "l008": {"verdict": "redraw", "corners": [[12, 20], [31, 24], [28, 40], [9, 36]]}
