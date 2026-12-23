# Places where the roads ran differently in 1998

The town of Eslöv is being rolled back to 1998 for a game. The map is today's.
Each picture shows one place, four views of the same square, north up: 1998 and
today bare on top, the same with today's roads and paths drawn below. The lines
that are in the game now are blue with numbers. Grey lines and grey or yellow
outlines are other things of the map. The ruler is in metres from the top left
corner of a view. The 1998 photo is black and white, 1 m per pixel.

For each place say what must change so that the roads and paths are those of 1998:

- `drop`: the numbers of lines that were not there, or ran somewhere else.
- `roads`: the roads and paths that the 1998 photo shows and that no line which
  stays covers. Give each its `kind` and its `line` along the middle of the road,
  in metres from the top left corner of a view, with a point at each bend and at
  each junction. Kinds: primary, secondary, tertiary (main roads, wide with
  markings), unclassified, residential (streets), service (drives, yards), track
  (farm tracks), cycleway, footway, path.

How to go about it:

- A roundabout that was a plain junction: drop the ring and the short curved
  slip roads that feed it, and draw the 1998 roads through the junction, from the
  end of one line that stays to the end of the next. Lines must meet: end a new
  road exactly on the end point or on the middle line of the road it joins.
- A dual carriageway that was one road: keep the carriageway that lies on the
  1998 road, or drop both and draw one.
- A street that lay more than 5 m to the side: drop it and draw it as it ran.
- A line that is there for most of its length stays. Only a line whose main part
  lies wrong is dropped. A long line that is wrong on this picture may be right
  outside it: then leave it, and say so in your notes.
- Do not draw wheel tracks in fields, garden paths, or lanes inside yards and
  car parks. Lines that fit within 4 m stay as they are.
- If nothing needs to change, answer `{}` for that place.

The answer is one JSON file with every place:

    {"j00": {"drop": [3, 4], "roads": [{"kind": "primary", "line": [[0, 41.5], [38, 47], [82, 60]]}]},
     "j01": {}}

Look at what you drew, new roads blue, dropped lines red, kept lines yellow, and correct it:

    python3 tools/shapes.py roads <out.jpg> <answer.json> j00
