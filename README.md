# Mittpunkten

A horror game set in Eslöv, a junction town in Skåne, in 1998. This is the
walking prototype: the real town as grey boxes in fog, to find out if it is
recognisable and if walking it feels right. One can also travel in time, to the Eslöv of
1957, 1973 and 2026.

Play it at https://a403.space/mittpunkten/. A push to `main` puts out a new version.

The [working story bible](STORY.md) collects the premise, characters, scenes and
open questions for the game. It contains spoilers, including possible endings.

## Run

    npm install
    npm run dev        # builds the map, then serves the page
    npm run build      # builds the map and the page into dist/
    npm test           # checks the map pack and the collision, and every year one can travel to
    npm run lint       # looks for mistakes in the code
    npm run shots      # screenshots of dist/ at each place, into shots/ (needs google-chrome)
                       # `npm run shots -- years`: the same spots in every year, into shots/years/
    npm run review     # the page for checking the 1998 layer against the old photo
    npm run rollback   # lays out the photo and guesses again (needs the photo, see below)
    npm run recent     # downloads a recent aerial photo, as a second background for the review page

## The town grid

A spot has the same name in the game, on the review page and in a conversation.
Squares of 200 m have a letter from west to east (A to Z) and a number from north
to south (1 to 27): `N15`. Each is split into 10 x 10 squares of 20 m, first digit
to the east, second to the south: `N15-37`. An area is two squares: `I7-58 to
J8-04`. The station is at the north-west corner of N15.

- Review page: the square under the mouse is in the top bar. G goes to a square,
  an area, a street or an id, K copies the place under the mouse, Ctrl+drag copies
  an area and marks nothing. `http://localhost:5198/#M11-87` opens at a square.
- Game: the readout shows the square, G goes to a square or a street.
- `node tools/where.mjs M11-87 Norregatan w1240529036` looks things up, with a link to the game and one to Street View.

The code is `src/grid.js`. The review page holds a copy, and `npm test` compares them.

### A closer look at one area

`npm run closer -- "I7-35 to J8-15"` fetches one area, at most 600 m across, from
Lantmäteriet's photos of 1973, 2004, 2006, 2007 and 2010 at full detail. It asks
for the Geotorget login. The review page then has a button for each of those years. For
what 1998 is too coarse to show: there in 1973 and in 2004 means there in 1998,
and missing in 2004 means that today's building is newer. The 1998 negative can be
ordered from Lantmäteriet ("skannad analog flygbild") and should be about twice as
sharp as the 1 m file.

What such a look finds goes into `data/years/1998-closer.json`, by hand, and
`guess.py` applies it. So far that is the allotments, I7-35 to J8-15: 37 huts
moved to where they stood, 11 that the map lacks, 10 that are newer confirmed. The
map of today traces the dark side and the shadow of those huts, 2 to 4 m off. The other
place is the building site at Kvarngränd, N14 and N15: the food shop stands in the photo of
1998, but in front of it are bare ground, heaps and two huts, so the car park, its lanes and
the entrance of today are left out (`gone`), and the ground is bare (`grounds`).

### More than photos: heights, ground, registers

`npm run detail` fetches the centre, I10 to R19 (2 x 2 km), and `npm run detail --
"M9-00 to N11-99"` another area of at most 2.4 km across. It asks for the Geotorget
login, and names the products that the account has no access to yet.

| What | From | For |
|---|---|---|
| Laser scans of 2018 and 2025 | Laserdata Nedladdning, skog | heights of buildings and trees |
| Ground heights, 1 m grid | Markhöjdmodell Nedladdning | where a road dips under the railway |
| Building register, land cover | Byggnader / Marktäcke Nedladdning, vektor | what a building is, what the ground is |
| Photos of 1957, 1973, 2004 | Ortofoto Nedladdning | what stood before and after 1998; colours |
| Infrared photo of 2007 | Ortofoto Nedladdning | plants against asphalt and gravel |

`npm run laser` fetches only the laser scans and the ground heights, for the eight parts of the town grid round
the centre: about 1.2 GB on the disk, the parts with the most houses first. It can be stopped and run again, and
what is done is kept. `npm run laser -- --list` says what there is and what is here already, without a login,
and `npm run laser -- "A10 to H19"` takes one part. `tools/heights.py` and `tools/newer.py`
measure the houses of every part that is here. The trees and the ground outside the centre are not measured yet.

It lands in `data/raw/detail/<area>/` (not in git). `.pts` is 8 bytes a point: x and
y from the south-west corner in steps of 4 cm, height in cm above `base` (uint16
each), class, and number in the pulse + 16 x how many. `.f32` is plain float32.
The laser reader is `tools/laser.mjs`.

`npm run old` fetches the photos of 1957 and 1973 for the whole town, half a metre to a pixel, about
200 MB. They are the same photos as in the table (Ortofoto Nedladdning), it asks for the same login, and
they land in `data/raw/old/` (not in git). A file that is finished is not fetched again.

`npm run measure` turns it into the 1998 town (the heights of houses for every part of the town that has laser scans, the rest for the centre only):

- `tools/heights.py` fits walls and a roof to the laser points over every building of
  the 1998 layer, and cuts a building with wings or steps into parts. Out:
  `data/years/1998-heights.json`. Fitted on 2018 and checked against the points of
  2025, the roofs are off by 0.4 m (median), 1 m at worst for nine in ten. They could be
  closer with a slope for every odd corner, but the eaves of a real block are level, and
  from the street that matters more.
- `tools/cover.py` says what every square metre of ground was, and finds the trees.
  The later photos and the 1998 one each give points; shadows are worked out from the
  heights and left out. Out: `data/years/1998-cover-<area>.gz`, `1998-trees.json`.
  `python3 tools/cover.py test` learns on the west half and checks on the east half.
- `tools/outer-trees.py` finds the trees of 1998 and 2026 outside the centre, where there is no laser scan. It learns in
  the centre what a tree looks like in both photos, and from the farmland what is none. A tree that stands in both years
  keeps its place and has grown. Out: `data/years/1998-trees-outside.json` and `2026-trees-outside.json`.
- `tools/outer-ground.py` says what the ground was in 1998 and 2026 outside the centre. It learns in the centre what grass
  and paving look like in both photos. Fields, water, railways and streets come from the map. Out: `data/years/1998-cover-town.gz`
  and `2026-cover-town.gz`, where the centre is left empty: the file of the centre comes first and says it better.
- `tools/facades.py` says what every building is, from the building register, and about
  when it was built, from the photos of 1957 and 1973. Out: `data/years/1998-uses.json`.
  99 larger houses that it could not settle were dated by eye, in `1998-ages-looked.json`.
  `python3 tools/facades.py --unsure` lists what is left to look at.
- `data/years/1998-laser.json` is a list, made by eye, of buildings that the other
  years speak against. `guess.py` puts them on the list of things to check.

- `tools/terrain.py` turns the ground heights into the ground of 1998. Two cuttings that
  were dug later are filled, and the ramp at the east end of the station tunnel gets its
  old course: `data/years/1998-crossings.json` says where and why. For 1957 and 1973 it also takes away
  earth banks that were heaped up later. Out:
  `1998-ground.gz`. Outside the centre the ground just levels out, which is invented.

What is a guess in there: the height of trees in 1998 (2018 less some growth), all of
the felled trees' heights, gravel against asphalt, and bushes (they are from 2018).
Buildings that are gone today have no measured height.

### Comments on the map

On the review page, M puts a comment on the thing or spot under the mouse, or on
the area that was just framed with Ctrl+drag. A click on a pin opens it. They are
in `data/comments.json`, apart from the 1998 layer. `node tools/comments.mjs`
lists the open ones, and `reply 3 "text"` answers one: the page shows the answer
on the pin. `http://localhost:5198/#comment-3` opens at a comment.

## Keys

| Key | Does |
|---|---|
| W A S D, arrows | walk and turn |
| Mouse | look (click to capture, Esc to release) |
| Shift | run |
| 1 to 9 | go to a place |
| [ and ] | see less far or further, from 25 m up to no fog at all. The slider at the top left does the same, and the page remembers it |
| P | coarse or fine pixels |
| F | fast travel |
| X | fly, and land again. One flies where one looks, Space goes up and C down, Shift faster |
| Wheel, + and - | faster or slower, in fast travel and in the air: 20, 40, 80 or 160 m/s |
| N | walk through walls |
| B | lower or raise the barriers at the level crossings |
| L | day or night |
| T | the date, the time and the light in Eslöv right now, on or off |
| Z | travel to the year before, on the same spot. Shift+Z goes to the year after. The buttons at the top left do the same |
| J | the next season: summer, autumn, winter, spring. Shift+J goes back. The clock goes on if T is on |
| Y | the next kind of weather: grey, clear, broken clouds, fog, rain, thunder, sleet, snow. Shift+Y goes back |
| U | the weather in Eslöv right now, on or off |
| K | sound on or off |
| M | the map: drag, zoom, click a spot and go there. The years show aerial photos. Places opens a list of all that has a name, and a click goes there. Its search finds streets too |
| V | the small map on or off |
| O | lay an aerial photo on the ground, then the next year, then none |
| H | hide or show the readout |
| R | back to the start |
| I | show or hide the list of keys. One can walk on while it is open |

Fast travel and flying are there to look around the town while it is being built. Who flies
goes through walls and roofs, but not into the ground, and lands outside the walls.

Without fog the whole town stands: 1023 tiles, and three to four million triangles. What is within 940 m has all
its detail. Further away there are no bushes and lamp posts, and the picture of the ground is coarser. The town comes a little at
a time, the nearest first (`work` in `src/world.js`). It needs a good graphics card.

The list on the map is `src/placelist.js`. It has the places to start from, and all names on the map of that year (`marks` in
`plan.json`; those from number `named` on are of things made by hand), so a new name is in it by itself. `viewSpot` in
`src/world.js` finds a spot outdoors, a few steps away, from which one looks at the thing.

On a phone, drag the left half of the screen to walk and the right half to look.

Chrome under Linux with a scaled display puts the hidden pointer back in the lower
right corner of the window instead of the middle, and then one cannot look right.
`mouse()` in `src/player.js` notices that and takes the mouse anew, in that browser
only. Firefox must not get this: it does not have the fault, and it shows "has control
of your pointer" each time a page takes the mouse.

A link can carry a spot: `#x=120&z=-40&yaw=90` is 120 m east and 40 m north of
the station, facing east. It can carry a year too: `#year=1973&x=120&z=-40`.

## How it is built

    data/raw/eslov.osm.json.gz   the frozen map extract (query.overpassql made it)
    tools/build-map.mjs          extract -> public/map/<year>/eslov.bin, for every year
    tools/years.mjs              puts together what is known about one year
    tools/style.mjs              tags -> heights, widths and colours: the file to tune
    tools/geo.mjs                plane geometry
    data/years/                  what differed in each year, see "The years"
    src/                         the page: three.js, no other libraries
    src/walls.js                 draws brick, windows, doors and shopfronts, and the shader for the walls
    src/looks.js                 the names of those, and of the trim and the frames, shared with the map build
    tools/fronts.mjs             what stands out from a front: a balustrade, dormers, a turret, small gables

The ground plane is x east and z south, in metres from the station. It is a
local projection, not SWEREF 99 TM.

Fields, areas and roads are flat paint. For each tile near the player the game paints
them in a fixed order into one picture, seen from above, and lays that picture over
the hills of the tile (`src/ground.js`). So flat layers cannot flicker, and a road
follows the ground without any work.

### Where roads meet the railway

`tools/build-map.mjs` follows every track. Where the ground drops away under it, it
puts a bridge: a deck, and the walls that carry it. The underpasses are simply the
measured ground. Who walks under a bridge stays below, who follows the track walks
over it (`floor` in `src/world.js`). Too steep a bank stops the player.

### The station

The hall, the tunnel under the tracks, the stair houses, the platforms and the roof on
the middle platform are made by hand, by `tools/station.mjs`. Where everything is, and
how anyone knows, is in `data/years/1998-station.json`: positions from the map and the
aerial photos, heights from the laser scans, looks from photos of 1914 to 2007 in the
archives of Riksantikvarieämbetet and Järnvägsmuseet. No picture is copied: the tiles,
doors and signs are drawn in code (`src/rooms.js`).

The light is worked out once, for every corner, when the map is built. A floor under
the ground counts for whoever is down there (`floor` in `src/world.js`), and where
stairs go down the ground has a hole.

### Stenberget, and the hotel at Stora torg

`tools/landmarks.mjs` makes them by hand, from `data/years/1998-landmarks.json`, which also
says how anyone knows.

- **Stenberget** (K15) is a hill of field stones from 1887, with a path that winds three turns
  and three quarters to the top. The path, the lawn and the steps in the south are measured from
  the laser scans, to about 10 cm in height. The lawn is higher than the streets, so the ground is
  left out under it and a low wall holds it. The stones are drawn in code.
- **The hotel** (M14) has a white front with a gable from 1987, 11 m deep. The walls and the gable are
  measured, the windows are counted in photos. The rest of the house is older and has ordinary walls.
- **The great stairs** in front of it were gone before the laser scan of December 2018. The
  planters and the blocks at the ends are placed after the aerial photos of 1998, 2004 and 2007, and the
  flights after photos of 2012 to 2017. The number of steps and the height of the terrace are guesses,
  good to about half a metre.

The sign says HOTELL ÖVERNATTEN, an invented name: *övernatta* is to stay the night. The figure
and the flags of the real one are left out. One can
walk up both, but not into the hotel.

### The houses that everybody knows

`tools/portraits.mjs`, `tools/towers.mjs` and `tools/houses.mjs` make these by hand from the ground up, from the same data file, which
also says how anyone knows. Their walls, roofs and spires are measured from the laser scans, and their looks come from
descriptions and photos that were looked at and not copied.

- **Eslövs kyrka** (K16) with its 60 m spire, four corner points, the turret on the ridge and the dials. The roof is
  green copper: it was that from 1956 until 2012, and slate before and after. The dials are lit from behind at night.
- **Medborgarhuset** (M16): the horn that lies down and gets lower and narrower to the south, the low part with the
  oval yard, and the white block with four storeys of offices.
- **Gamla vattentornet** (O16): six concrete pillars that spread towards the ground, thin walls between them, and a
  round tank on top. It is grey here, as in the plan of 1984; it was done up after 1999.
- **Nya vattentornet** (J18): a white drum, 20 m wide, on a narrower shaft in the wood.
- **The silo at the railway** (N12): bare concrete, five round cells to the west and a tower of 33 m.
- **The white silo** (O11) is gone today, so nothing of it is measured by laser. Its base is read off the photo of 2004,
  good to about 2 m, and its height from its shadow, about 29 m.
- **Lagerhuset** (N18), the timber grain store of 1918, as it was before it was made into flats in 2007: no balconies,
  small square windows. That the walls are a faded red in 1998 is a guess.
- **Spritfabriken** (N17): twelve houses of red and yellow brick, with the chimney, the wall and the gate. The houses are
  built like all others, from outlines and heights in the data file, because the map of today lacks some of them. The
  scan of 2018 has them; the one of 2025 shows new houses there.
- **The cinema** (M14), the only one in town: the corner at Köpmansgatan with the four glass doors, the canopy of sheet
  metal that swells out over the pavement, the red neon, the low front with film posters and the terrace over it. Only
  the front is made by hand. The neon says "Bio Grafen", an invented name: *biografen* is the cinema, and *grafen* is the count. The front follows a photo
  of 2009; that it looked the same in 1998 is a guess.
- **Rådhuset** (L16): red plaster, a hipped roof of red tiles with six copper dormers on each side, the bay window of
  dark wood and the door with a balcony, to the east.
- **The old cinema at Norregatan** (M13), shut since 1974: the yellow front with its curved gable and two columns, and
  the hall behind it, as in the photo of 1998. The library that is there today opened in 2000. The name on the front is
  left out, and that it was yellow in 1998 is a guess.
- **Österkyrkan** (O13) and **EFS-kyrkan** (L14): two chapels of brick from 1896 and 1902, one with pale pointed arches
  and a small spire, the other with white fields and a gable in steps.
- **Sjöhusgården** (I14), the thatched farmhouse with a café at Trollsjön, which burned down in 2002. Its two wings are
  read off old aerial photos, good to about 1 m, and its looks come from three postcards. They are older than a fire in
  1990, so that it looked the same in 1998 is a guess.
- **Folkhögskolan** (K15): red brick under pale tiles, with the yard to the west still open. It is built like all other
  houses, from the data file. Only the groups of windows in its two gables are made by hand.
- **The outdoor pools of Karlsrobadet** (I12): 50 m, 25 m and one to paddle in, with the ground made level round them.
- **The pool at Gröna torg**, round Granitblomman: a shallow pool with a low rim of stones that one can step over. The rim and
  the floor are measured by laser. It has water in 1998 and is dry in 2026. That it was filled in 1998 is a guess: it was in 2004 and 2007.
- **The stage by Trollsjön**: open to the east, where the benches stand, and one can walk up on it. Its place is from the aerial
  photos, its looks and heights from a photo of 2017.
- **The pavilion on Föreningstorget** (M12): a low hall with its corners cut and a raised part in the middle, measured in the laser
  scan of 2018. It came after 1973 and was gone in 2025. What it was is not known, and its walls, windows and doors are guesses.
- **Solglöd**, the painted gable at the corner of Kanalgatan and Västergatan (L13), from 1986: drawn anew and much simpler than the real one.
- **Trollsjögården** (H14), the care home: three wings of red brick with two floors round a courtyard with a pond. It is built like
  all other houses, from the data file; the dark red window bays and the roofs over the doors are made by hand. Its shape is from the
  aerial photos, its heights from the laser scans and its looks from a later photo of the courtyard. The sides to the street are a guess.
  In 1973 its forerunner stands on the same ground: eleven houses and links, read off the photo of that year, with heights from their
  shadows. The yellow brick, the windows and the doors are a guess.

The sizes of windows, doors and buttresses are read off photos, good to about half a metre. One cannot go inside.

`tools/sculptures.mjs` makes fourteen sculptures and fountains, and a pond. Five stood on the squares: Snäckfågel, Leda och svanen,
Vattenlek, Äventyret and Granitblomman. Leda och svanen follows a photo loosely. Granitblomman is measured in photos from
two directions, all the others in one photo each on the municipality's pages, so that their backs are guesses. The laser scans
have all of the five but Leda och svanen. Snäckfågel stands in another part of Stora torg in 2026, and Vattenlek is in store then.

Four of the other nine are placed by photos and laser scans: Begynnelse in Edelbergsparken, Vägskälet at the old courthouse, Sto
med föl at Karlsrobadet and Bollspelande pojkar in Kockska parken. Where the other five stood in 1998 is a guess: Prima Vera north of
the church, Flicka med snäcka and Ulla in Stadsparken, Trollsländan at Trollsjögården and Aniara at Sallerupskolan. All have their
real titles on the map. One with `what` and no `name` in the data file has no label, as the pond at Trollsjögården.

### What places are for

`tools/things.mjs` puts out what shows the use of a place: pumps, posts and a price sign
at the petrol stations, signs and awnings on the shops, swings, goals, bicycle racks, bus
shelters, phone boxes, letter boxes, parked cars. Where a petrol station, a
school or a shop is comes from the map and the building register. What stands there is a
guess, set out by rule, and every thing looks for a free spot of its own.

`data/years/1998-things.json` has what is named one by one: the petrol stations, the
signs on public buildings (`signs`, by the id that the review page shows), single things
on the street and rows of parked cars. Change it and run `npm run map`. The words and the
colours of the signs are in `src/roomlooks.js`. They say in plain words what a place is, which is
a default that an agent chose. The hotel and the cinema have names of their own (André, 2026-12-27: "no real
names on hotel/cinema, instead use invented parody names or names inspired by real location"). No source says where phone boxes and letter boxes stood in 1998:
`streetSays` in the same file tells what each spot rests on.

### The cemeteries

`tools/graves.mjs` lays out Eslövs kyrkogård and the two parts of Västra Sallerup from
`data/years/1998-graves.json`: which quarters had graves, which way their rows ran, the
hedges, the gravel, the broad paths and the trees. All of it is read by eye off the aerial
photo of 1998, good to about 2 m. A part that is not in the photo of 1957 has `stood`, the first year whose
photo shows it. The land south of Eslövs kyrkogård was a field then, and
the north-western quarter at Västra Sallerup was an empty lawn. Single stones do not show in
the photo, so how close they stand, their sizes and their colours are guesses, and they have
no names. Trees hide the old churchyard at Västra Sallerup, so its rows are a guess too.

### Shops

The building register only says "Verksamhet", any kind of business. So a house gets shop
windows only with some evidence: OpenStreetMap has or had a shop in it, or it has a
business and stands on a street where such places gather. `npm run shops` reads what
OpenStreetMap had in 2013, 2020, 2023 and 2026 (`data/raw/eslov-shops.osm.json.gz`) and
takes the oldest that is known of each place. Shop windows that nothing is known about
have no sign, and neither have shops that are first known after 2013, because many of them
may have opened long after 1998. No list of the shops of 1998 has been found. What you know yourself goes
into `shops` in `data/years/1998-things.json`: the id of the house and a word from
`src/roomlooks.js`, or `false` for a house without a shop.

### Garages and sheds

OpenStreetMap lacks most of them, the building register has them all.
`tools/outbuildings.py` finds the ones that are missing and judges from the aerial photos
and the houses around which of them stood in 1998. It learnt that from the small
buildings that were judged one by one, and agrees with nine in ten of those that stood
and eight in ten of those that did not. Their ids begin with `b`, and the review page
shows them like any other building. The order is `python3 tools/outbuildings.py`,
`npm run map`, `python3 tools/guess.py`, `npm run measure`.

### Level crossings

Norregatan and Smålandsvägen crossed the track on the level in 1998. Their barriers
are moving things (`src/gates.js`); B lowers and raises them. Norregatan had drop
barriers in the railway's handbook of 1959; that Smålandsvägen had any, and what
both looked like in 1998, is a guess.

## The Confidence Score

A town of the past is partly known and partly guessed. The map of the town (M) has a button
that shows which is which. Every house, road, part of a cemetery and thing on the street gets
a score from 0 to 100 from three questions: was it there (40 points), are its size and place
right (30), does it look right (30). Each answer is one of four levels, and the map says why:

| Level | Points | What it takes |
|---|---|---|
| Well supported | 100 | Two sources that agree, a measurement, or a person who has judged it |
| Fair | 67 | One good source: the aerial photo of 1998, the plan of 1984, a later photo |
| Weak | 33 | Today's map, or a photo that is not clear |
| Made up | 0 | Set out or drawn by rule |

A square of the grid and the town as a whole are the mean of what lies in them, by the ground
it covers. A thing on the street counts as 10 square metres.

The score is about the evidence. It is not the chance that a thing is right: nobody has yet
gone through a sample and counted how often each level is. The weights and the levels are a
choice. It also says nothing of what is missing from the game, and trees, bushes, lamps, the
railway and the ground have no score.

- `tools/confidence.mjs` works it out from the files of the 1998 layer, as a part of the map
  build, and writes `public/map/1998/confidence.json`. `src/score.js` shows it.
- `data/years/1998-confidence.json` has what was looked into one by one, with a reason for
  each answer. It wins over the rule. When somebody who remembers the town confirms a thing,
  raise its level there and write what they said.
- `npm run confidence` (after a map build) prints what costs the most points, the weakest
  squares, and the largest public houses whose looks are made up: what to look into next.

### What the names on the map stand for

A name on the map of the town can be clicked. A card tells what the place was, its Confidence
Score, and the sources, with links. `data/years/1998-places.json` has the text: `places` one by
one, and `words` for names that only say what a house is used for, a school or a kiosk. Those get
the name on the map of today added, with a link to it, and the remark that nobody has checked 1998.
Write nothing there that is not in one of the sources beside it. `tools/places.mjs` joins it with the
scores into `public/map/1998/places.json`, and `src/places.js` shows the card. The build warns of a name
that nobody has written about.

## The years

One can go to 1957, 1973, 1998 and 2026. Those are the years with an aerial photo that is sharp enough
to read. 1998 is where the game begins and the year that has been looked into. The others
are made from it, so most things are written down once:

| File in `data/years` | Says |
|---|---|
| `index.json` | which years there are, and where the game begins |
| `1998.json`, `1998-*.json` | the town of 1998. It holds for every year, unless one of the files below says something else |
| `moved.json` | houses that the map of today has in the wrong place, how far to move them or the right outline, and what shows it. It holds for all years |
| `lives.json` | when things came and went. `first`: the first photo that shows a thing which stood in 1998. `last`: the last one that shows a house which the map of today still has, though it is gone. `houses`, `roads`, `tracks`, `areas` (woods, ponds and fields): what is on no map of today, drawn from the photos. `grounds`: sand pitches and courts that the programs took for a lawn |
| `1998-ages.json` | the same as `first` for what stands outside the centre, as `tools/ages.py` found it. `lives.json` wins over it |
| `<year>-*.json`, `<year>-*.gz` | what was measured or read for that year alone. It wins over the file of 1998 with the same name |

`stood: [1957, 1973]` is the first and the last year that a thing was there, and `null` is "always". The files that are made
by hand (`1998-landmarks.json`, `1998-crossings.json`, `1998-things.json`, `1998-station.json`, `1998-graves.json`) use it too.

`tools/years.mjs` puts all this together, and is the only code that knows which file says what.
`tools/build-map.mjs` builds 1998 first, because a house keeps its colour from there in all years, and then the others side by
side. Each gets a folder, `public/map/<year>/`. `src/travel.js` loads one when it is asked for. Only the years one goes to are downloaded.

`lives.json` was drawn and written by eye over the photos of 1957 and 1973, and is edited by hand. A mistake
in an old year is nearly always put right there: add the id (`node tools/where.mjs` finds it) to `first`,
or a house to `houses`. Ground of the wrong kind goes in `grounds`, with an outline, the years, and the number of what it is, and a thing that had another
outline in an old year goes in `shapes`. Outside the centre, `tools/ages.py` first guessed how old everything is, and what it got wrong is corrected in
`lives.json`. A fence or a hedge got the age of the house beside it.

What stands on today's map and was not there in 1998 is left out in `1998.json`. For the ponds, lawns and ditches outside the centre
that list comes from `gone` in `1998-closer.json`: add an id there with a word on why, and run `python3 tools/guess.py`.

To make the files of a year again:

    npm run old                             # 1957 and 1973 only: the photos of the whole town
    python3 tools/ages.py                   # 1957 and 1973 only: how old everything outside the centre is
    node tools/build-map.mjs                # where the houses and streets were
    python3 tools/cover-year.py 1957        # the ground and the trees, from the photo. `1957 test` says how good it is
    python3 tools/terrain.py 1957           # the heights of the ground. 1973 has the same, 2026 has its own
    python3 tools/outer-trees.py            # 1998 and 2026 together: the trees outside the centre. `test` says how good it is
    python3 tools/outer-ground.py           # 1998 and 2026 together, after the trees: the ground outside the centre. It has a `test` too
    python3 tools/newer.py                  # 2026 only: heights and roofs of the houses built after 1998, and their use in the centre
    python3 tools/shops.py 2026             # 2026 only: the shops of today
    node tools/build-map.mjs                # once more, with the new ground

To add a year: add a line to `index.json`, say in `lives.json` what came and went, run the lines above, and build. The
buttons, the Z key and the tests take the years from `index.json`. What was typical of a time, such as
the cars and the street lamps, is in the `ERA` table of `tools/things.mjs`.

`npm test` checks every year (`tools/check-years.mjs`): that nothing stands there before its time, that
a house looks the same in all years, that the tunnel ends where it did, and that nothing of a town stays behind when one leaves it.

## The 1998 layer

The build makes the town of 1998 from today's map and `data/years/1998.json`,
which lists what to leave out and what to put back. The town as it is now is the year 2026.

The layer comes from Lantmäteriet's aerial photo of 1998 (1 m per pixel, black
and white). The photo is not in the repository:

1. `bash tools/get-ortho.sh` downloads the four photo tiles. It needs a
   Geotorget account with access to "Ortofoto Nedladdning".
2. `npm run rollback` lays the photo into the game's coordinates
   (`tools/ortho.py`) and makes a first guess (`tools/guess.py`). Both need
   Python with Pillow and numpy.
3. `npm run review` opens a page with today's map over the photo. Click to
   switch one thing, Shift and drag to mark a box, Space to walk through what
   needs a person's eye, and draw buildings that the photo shows and the map lacks.

`npm run recent` (in a terminal, it asks for the Geotorget login) fetches the
2026 aerial photo at about 64 cm per pixel, about 150 MB of the 5 GB that the
full photo is. After `npm run rollback`, the review page has a button and the
key T to switch between the photo of 1998 and the recent one. What shows in the
recent photo and not in the old one is new.

The guess finds buildings and roads that lie on ground that was a smooth field
in 1998, and roads and paths that do not show as a ribbon in the photo where
the ground is in the open. Under trees, in a tunnel or on a bridge a path
cannot be checked, and it is kept. With a recent photo (`npm run recent`) the
guess also compares the two: the recent photo shows where a path or a drive
really runs, and if the 1998 photo shows nothing there and nothing within 6 m,
it is left out. Streets are not removed on that comparison, because a street
that has moved a little for a roundabout was there all the same. The guess
prints a line for each decision by hand that the photos contradict. It then lets the
surroundings settle what is unsure: a house among new houses is new, a house
in a terrace that is there is there, and a piece of road between roads that
are there is there if the photo shows some road along it. It cannot see a
house that replaced another house, or one on an old yard.

`data/years/1998-looked.json` holds things that stayed unsure and were then
looked at one by one in the photo.

### The look at every sheet

On 2026-12-23 agents went through the whole map, because the guess was wrong
about 7% of the buildings it kept. `tools/sheets.py` cuts the map into 821
numbered picture sheets (1998 and today, bare and with outlines), and
`tools/looking.md` says how to judge them. An agent gave a verdict on every
building, road, path, hedge and car park without seeing what the guess said, and
drew the buildings that the photo shows and the map lacks. A second agent looked
at enlargements of everything that would change (`tools/looking-second.md`). What
both agreed on is in `data/years/1998-agents.json` and wins over the guess.

    python3 tools/sheets.py                      the sheets, into data/work/sheets
    python3 tools/looking.py                     hands out batches, checks answers, merges, applies
    python3 tools/closeup.py out.jpg s123:4,7    enlarges some things of the sheets

### Things that were there, but looked different

A second pass on the same day asked for size and shape. `tools/shapes.md` and
`tools/shapes-roads.md` say how, `tools/shapes.py` hands out the pictures and
applies the answers, and the result is in `data/years/1998-shapes.json`: 125
buildings and grounds with their 1998 outline, 52 garages and other parts joined
to a house, 61 lines of today that are out, and 84 roads and paths as they ran in
1998. Every drawing was looked through once more before it went in.

`python3 tools/roofs.py` reads the roofs off both photos into
`data/years/1998-roofs.json`: how light a roof was in 1998, and its colour today
if it seems to be the same roof. Run it again when shapes have changed.

The order is: `looking.py apply`, `shapes.py apply a2092 a2405`, `guess.py`,
`roofs.py`, then the map build.

In `data/years/1998.json`:

- `added` holds the drawn buildings, good to 1 to 3 m.
- `parts` holds long lines that were there only in part: the build cuts them.
  Main roads are never cut.
- `shapes` holds things with another outline or course in 1998, `roads` holds
  roads that the map of today lacks, `dropped` holds drawings a person took away.
- `check` is what the review page asks a person to look at: things the two looks
  did not agree on, and decisions by hand that the photo speaks against.

What a person sets in the review page wins over all of it and is kept when the
guess is run again. Reload the review page after running the guess.

## The walls

Every house gets a type and not a portrait. `facade` in `tools/style.mjs` picks the
material, the colour and the windows by lot, from lists for each use and age; houses
of one estate draw the same lot. `tools/build-map.mjs` then finds the wall with the
door (long, and towards the nearest street), the other street walls, the back, and
the walls against the house next door, which stay bare. The windows are not
geometry: the shader divides each wall into bays and storeys and puts a 64 pixel
picture in each. All pictures are drawn in `src/walls.js`, none comes from a photo.
A window keeps its own width, and a wide bay has more wall beside it.

### Fronts

Round the windows and between the storeys a front has trim: arches, frames or a row of upright bricks,
courses, what is under the eaves, a plinth with cellar windows, a downpipe where one house meets the next, and piers
between the shop windows. The shader draws all of it from four bytes, `wallTrim`. The gutter is geometry.
What a front looks like is decided in this order:

1. **A photo.** `data/years/1998-fronts.json` has nine map outlines (eight houses) that a photo with a free licence shows, with
   the source and what is seen in words. The photos were looked at and not copied. Storgatan 1 and 22 also have
   a photo from before 1998, the other six only later ones, so there the paint can have changed since. The names of the photos are in the file.
2. **The plan of 1984**, see below: material, storeys, form and colour of the windows, and how many there are on each street.
   95 street fronts have the number that was counted. 10 more were counted, but the outline of today is not
   that of the house in the plan, and there the windows are set by rule. 113 of 114 houses have the storeys it says. `npm test` checks both.
3. **By lot**, with shares counted in the plan for houses from before 1957: 69% of the town houses in it are brick and 22% plaster, 78% of
   the villas are plaster, and four frames in ten are brown. The plan chose houses worth keeping, so the shares are pulled a little towards the rest of
   the town. For later houses the shares are guesses.

That old brick houses have arches, courses and teeth of brick under the eaves, and plastered ones frames and a
moulding, is what the photos of the centre show. Which of the other houses has which is drawn by lot.

An old town house is 4.4 m a storey and 0.8 m more. That fits 74 of the 98 houses in the plan whose height is measured;
the rule before it fitted 41, and drew a row of windows too many on 43 of them. What is left over is bare wall under the eaves, or a low storey with small windows.

### What the plan of 1984 says

The municipality's conservation plan for Eslöv (Bevaringsplan, March 1984) describes about 300 older
houses one by one: storeys, window rows, wall and roof, shop windows, year. It was read page by
page and tied to our buildings by the house numbers on its street maps, which were fitted to our
outlines, and by address. The result is `data/years/1998-plan84.json`.

- 208 buildings use it, and it wins over what is drawn by lot. Shops, flats, public buildings and
  industry get everything, with the colour of the window frames (`frame`) and the windows on each street (`axes`). Villas and terraced homes get only their material and year: private homes are
  types, not portraits (André, 2026-12-27: "let private homes stay generic").
- It is fourteen years older than the game. A house can have been painted or lost its shop since.
- Where another house stands on the plot now, the entry is kept in `register` but not used.
- `there` holds ten houses that the 1998 layer had left out by mistake. Four were found through the
  plan, the others by the same roof in the photos of 1973, 1998 and 2004.
- Its maps of 1858-66 and 1872 and its chapter on the old villages are the best source so far for
  the town before the railway.

The street pages of https://historia.eslov.se/i-eslov/platser/gator/ are mostly captions to photos
from 1900 to the 1970s. Nothing from them is in the game. The photos belong to their archives.

## Night

L switches between day and night, and the start page lets one arrive at either.

T, or *Arrive now* on the start page, takes the light of this moment in Eslöv instead, wherever the
player is. `src/sun.js` works out how high the sun stands. It gets dark while the sun goes from 1 degree over
the horizon to 6 degrees under it, and the street lamps come on one by one on the way. The readout shows the
time and the height of the sun. The date is that of today, as the sun keeps the same times every year, or that of
the season that J chose: then the sun stands where it does at this hour on that day.
Fewer homes have a light on after midnight. L alone keeps a late evening.
The eyes adjust slowly on leaving the pools of light, faster on returning.

Lit shop bays and lamps share a picture of the light on the ground.
For each light, `src/surroundings.js` measures the distance to the first
wall in 512 directions. This is a plan view, so light cannot pass over
a low building or through a doorway in a continuous wall.

The orange-yellow sodium light and the paler mercury light are guesses
for Eslöv. [Upphandlingsmyndigheten's guide to outdoor lighting](https://www.upphandlingsmyndigheten.se/globalassets/dokument/publikationer/uhm_vagledning_utomhusbelysning_ensidig.pdf#page=17)
describes the gradual change from mercury to sodium on Swedish roads.
It does not tell us which lamp stood where in 1998.

## The year

The game begins in late summer, just after the harvest: that is what the colours of the map look like. J goes on to
autumn, winter and spring, T takes the day of today.

- **The rules** are in `src/season.js`: ten days of the year with the leaves, the grass, the hedges and the fields, and every day between them is a mix of the two next to it.
- **Trees** turn yellow, orange or brown, shed their leaves and stand bare with branches in winter. In spring they are light green, and some of the small ones blossom. The map does not know
  what kind of tree each one is, so the colour, the blossom and which stay green (one in six of the trees under 10 m, every other bush) are drawn by lot.
- **The ground:** grass and hedges change their tone, and leaves lie on the grass in autumn. The fields get winter wheat, rape or what is sown in spring, in plots of some 250 m. Which
  field has what, and where one ends, is drawn by lot too. All of this is done in `src/light.js`, by the colours that things have in the map. An aerial photo on the ground keeps its own.
- **Sunlight:** the sun stands as high as on that day, and by day without T it is early in the afternoon. A low sun is redder and gives less light, in all weathers. When it is clear or
  the clouds are broken, one sees the sun, also as it rises and sets, and it lights the walls that face it.
- **Shadows:** houses, trees, lamp posts and everything else cast shadows then, long ones when the sun is low. `src/shadows.js` draws the town as the sun sees it, once for what is within 70 m
  and once, coarser, for the rest, and only when something has changed. The ground itself casts none. Beyond 700 m, which one only sees from the air, there are no shadows.

## Weather

The game is meant to be grey, and it begins that way. Y goes through the other kinds of weather. U, or *Arrive now*,
takes the weather of this moment in Eslöv.

- **Kinds:** `src/forecast.js` has them in a table: the colours of the sky, how far one sees, what falls, and what lies on the ground.
- **How far one sees** is a share of the fog that the slider or [ and ] set: two and a half times as far when it is clear, a third in fog. Without fog the weather does not change it.
- **On the town:** `src/light.js` wets the ground and lays snow on whatever faces up, except what has its own light, as that is indoors.
- **In the air:** `src/weather.js` draws the sky, the clouds, rain, snow and lightning. Rain and snow also fall under roofs that
  one can stand under outdoors. Whoever has asked their system for less motion gets thunder without flashes.
- **Live:** the forecast of SMHI for this hour, for the square of 2.5 km around the station. It is a forecast, not a measurement. The browser
  asks SMHI for it, only when somebody turns it on, and again every half hour. The game shows the kind of weather, how hard it falls, the wind
  and the temperature. The forecast does not tell if snow lies from before, so the ground is
  only white if it has snowed while one played. Snow that has fallen stays while it freezes, or with weather one has chosen, as long as it is winter, until it rains.

- **Lamps:** `tools/lamps.mjs` sets out about 2,900. The map has none, only a tag on some roads that says they are lit, so every position is a guess: along all streets with houses and along the paths tagged as lit. Main streets have tall orange lamps, the others low pale ones. About 4 in 100 are dead and 6 in 100 flicker.
- **Light:** `src/lamps.js` draws the lamps around the player from above into a small picture, and every surface looks up its own spot in it (`src/light.js`). Walls do not stop the light of the lamps.
- **Windows:** which ones are lit is drawn by lot, with the shares in `EVENING` in `src/looks.js`.
- **Light that is built in:** the station's rooms and the lamps under petrol station roofs have their light in their colours. Those faces have 128 added to their look in the pack.

### What happens in the tunnel

At night, for somebody who walks past the middle of the station tunnel, a train passes overhead and the lamps go out one by one until a single one is left. After a while they come back. `src/tunnel.js` has the rules and nothing else, so `npm test` can play it through; `src/night.js` gives it light and sound. It happens once; switch to day and back to have it again.

## Walking and sound

A walk reaches 1.45 m/s in a quarter of a second. Shift runs at 4.5 m/s.
Uphill is slower. The distance actually walked drives both the movement
of the eyes and the sound of each step, 72 cm apart at a walk and 1.35 m
at a full run. Fast travel and flying are silent underfoot.

The painted paths take precedence over the metre grid. A station floor
takes precedence over both. The hall and tunnel have stone floors and the
steps are concrete. Snow softens a step, wet paving splashes and a roof
keeps the rain off. The map only tells us where water is, not its depth.

All sound is made in `src/sound.js` from noise and tones. K turns it off.
Listen for the railway at the station, the hum at substations and lamps,
and signs rattling in the wind. These sounds are imagined. Nearby walls
muffle sources and reflect the sound of steps. The hall has less echo
than the tunnel.

## The pack

`eslov.bin` is one file: the bytes `KP98`, a 32-bit length, an index as JSON,
then one blob per 200 m tile. The index gives each tile's offset and length, and
also the bounds, the start and the named places.

A tile blob is a 32-bit length, a JSON header and these sections, each padded
to four bytes:

| Section | Type | Holds |
|---|---|---|
| `areaPos`, `linePos`, `solidPos` | Int16 × 3 per corner | triangles, in centimetres from the middle of the tile |
| `areaCol`, `lineCol`, `solidCol` | Uint8 × 3 per corner | colours, with the light already in them |
| `wallPos`, `wallCol` | as above | the walls of the houses |
| `wallSpot` | Uint16 × 2 per corner | where on the wall: bays x 256 from the left, (storeys + 1) x 1024 from the plinth |
| `wallSize` | Uint8 × 4 per corner | width of a bay in 2 cm, height of a storey in 5 cm, storeys, height of the plinth in 2 cm |
| `wallKind` | Uint8 × 4 per corner | material (+ 16: no line under the eaves), bay of the upper floors, bay of the ground floor, light |
| `wallExtra` | Uint8 × 4 per corner | a special bay (door, balcony), the first one, one in how many (0: once), a number for the luck of the house |
| `wallTrim` | Uint8 × 4 per corner | colour of the window frames + 16 x colour of the trim, what is round the windows + 8 x courses + 32 x eaves, plinth + 8 x (1 cellar windows, 2 downpipe, 4 piers between shop windows), bare wall under the eaves in 2 cm |
| `walls` | Int16 × 4 | collision walls: x, z, x, z |
| `streets` | Int16 × 5 | pieces of named streets: x, z, x, z, index into `names` |
| `plants` | Int16 × 5 each | x and z from the middle of the tile, height and radius in cm, then 0 for a tree and 1 for a bush. Only where there are any |
| `lamps` | Int16 × 6 each | street lamps: x and z, height in cm, the way it leans in thousandths of a radian, kind (0 tall, 1 low, 2 on a wire, 3 only light), state (0 works, 1 flickers, 2 dead). Only where there are any |
| `ground` | Int16, n × n | heights in cm over the station, row by row from the north-west; n is 11, 21, 51 or 101 |
| `decks` | Int16 × 7 each | railway bridges: both ends (x, z, x, z), the height at each, half the width |
| `under` | Int16 × 6 each | walls that only count for feet between two heights: x, z, x, z, from, to |
| `roomPos`, `roomCol`, `roomUv`, `roomLook` | as below | what is made by hand: corners in cm, colour with the light in it, place in the picture in cm, and which picture (`src/roomlooks.js`) |
| `floors` | Int16 × 10 each | triangles to stand on: x, z, height three times, and 1 if it is indoors |
| `holes` | Int16 × 6 each | triangles where the ground is left out: x, z three times |
| `cover` | 200 × 200 bytes | what each square metre of ground is, row by row from the north-west. The colours are `cover` in the head of the pack. The tiles beyond the edge of the town have none, and there the areas of the map are painted, `area` |

## What is real and what is not

- Real: the street layout, the railway, building outlines, and land use, as
  OpenStreetMap had them on 2026-12-23.
- Measured, in the centre (I10 to R19): walls and roofs of 1,750 buildings, trees and
  the ground, see "More than photos". The two halves of a square or a yard can still
  differ in colour where the stone does, as on Stora torg.
- Partly real: the walls. About 200 older houses follow the plan of 1984, and eight of them photos, see "Fronts". For the
  others, what a house was used for and about when it was built is read from
  sources in the centre, but its brick, colour, windows, trim and doors are drawn by lot. The shops
  are where the register has them today, with blank signs. Outside the centre the age is
  drawn by lot too. The station (red brick, granite, arched windows, tiled roof) follows the county's
  description, and a few houses are made by hand, see "The houses that everybody knows".
- Not real either: outside the centre almost every height, and
  the form of every roof. The map gives the number of storeys for about one building in
  six. Landmark heights in `tools/style.mjs` are guesses, used where nothing is measured.
- 1998, after both passes and a review by hand: 1,030 buildings, 507 roads, paths
  and hedges and 99 areas are left out, 33 lines are cut, 364 buildings and 85
  roads are drawn in, and 127 things have their 1998 shape. With the allotments:
  375 buildings drawn in and 164 shapes. In a random sample judged by eye, none of 40 kept
  buildings was clearly newer than 1998, and 3 were doubtful.
- For 215 things the photo shows only trees or shadow. They are left as the guess
  or a person had them.
- Roads and paths that were there in 1998 and are gone now were looked for in 31
  places only. There are more. Tracks were compared only as a whole.
- Roof colours come from the photos. About 850 roofs seem to have been replaced
  since 1998: their colour is a guess from how light they were.

## Known gaps

- Outside the centre the houses are measured, but not where a road dips under the railway: Harjagersvägen, Ellingevägen,
  Trollenäsvägen and Östra vägen still cross it on the level.
- What the shops sold is known from 2013 at the earliest. The petrol prices and the parked cars are made up.
- The luggage tunnel under the station is a closed door. Where it stood is a guess.
- The waiting room, the ticket office and the other rooms of the station are doors too.
- The little streams are only as high as the measured ground.
- Hedges, walls and fences block the way. Gates are not open. Use N if stuck.
- Disused and abandoned tracks are left out.
- Outside the centre, the trees of 1998 and 2026 are read from the photos by a program. Woods, parks, rows and hedgerows
  are mostly right, a single tree in a garden is often missed or made up, and heights are guesses. There are no bushes there.
  In the centre the laser finds the trees of 2026, also the bare ones. The files of the outskirts were learned from an older list, which lacked the bare trees. Learned from the
  new one, `tools/outer-trees.py` finds more of the trees but is wrong more often, so they were left as they are.
- The ground there is read by a program too. In a test in the centre it was right for nine of ten square metres of grass and of paving.
  Gravel and asphalt are told apart by the colours of 2026, so in 1998 that is a guess where something has been built since.
- `tools/cover.py` takes it for granted that a pitch is a lawn. The sand pitches of the centre are put right by hand, in `grounds` in
  `lives.json`. Other bare ground in the centre, such as the building sites of 2026, can still be grass.
- The station is the only place one can go into.
- In 1957 and 1973 only the lines on the ground, the houses, the trees and the kind of ground are from the photos. Walls,
  windows, signs and the heights of houses are guesses, and so are the fences and hedges outside the centre.
- Names of streets and houses are those of 1998 in every year. Nobody has checked if they were the same in 1957.
- Light and sound use the main façades and selected hand-built walls. Small structures and gaps may be missed.

## Credit

Map data © OpenStreetMap contributors, under the Open Database License:
https://www.openstreetmap.org/copyright

The 1998 layer was made with aerial photos, laser scans and the building register © Lantmäteriet, CC BY 4.0:
https://creativecommons.org/licenses/by/4.0/

The live weather is the open forecast of SMHI, CC BY 4.0, turned into the kinds of weather of the game:
https://www.smhi.se/data/om-smhis-data/villkor-for-anvandning

## The map in the game

`tools/build-map.mjs` also writes `public/map/<year>/plan.json`, a drawing of the town with the
same shapes as the town itself. `src/map.js` draws the large and the small map from it.

`npm run photos` turns the aerial photos in `data/work` into pictures that the game can
show under the map and on the ground: 2004 for the centre, the others
for the whole town. They are © Lantmäteriet, CC BY 4.0, and in git, unlike the rest of `public/map`. Without them
the game only has the drawing.

## What not to use

Street View may be used for research and inspiration, for example to see what a thing looks
like, as long as it is not used directly in the game as maps (André, 2026-12-31).

Google's rules forbid tracing the satellite pictures and building 3D models from Google
Earth. So nothing here comes from there, and nothing should.
