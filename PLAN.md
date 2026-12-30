# Mittpunkten — accuracy and immersion

Make Eslöv in 1998 feel like a place people left five minutes ago. Someone
who lived here should be able to find their way from memory, recognise
individual buildings and tell us what is missing.

This is a proposed order of work. The [README](README.md) describes the
current simulation, its sources and its known gaps.

## Start with one walk

Walk from **Stora torg to the station, through the hall and under the
railway**. This route lets us judge street façades, walking pace, changing
surfaces, indoor acoustics and the railway in a single trip.

Record the route, viewpoints and settings so we can repeat the walk after
each change. Try it on a clear summer afternoon, a rainy autumn evening,
an early winter morning and a foggy night. Check changes here before
extending them across town. Use additional routes for features outside
the centre, especially crossings and pedestrian shortcuts.

Ask former residents to walk without the map. Record where they hesitate,
what they recognise and what they expected to find. Pin observations to
the [town grid](README.md#the-town-grid) for review.

## 1. Walking and footsteps

Pace and sound affect every metre of the walk and can be
tested with the existing ground data.

| Setting | Before phase 1 | Implemented |
| --- | ---: | ---: |
| Walking speed | 2.4 m/s | 1.45 m/s |
| Running speed | 5.5 m/s | 4.5 m/s |
| Walking step length | 0.75 m | 0.72 m |
| Walking cadence | 192 steps/min | 121 steps/min |
| Time to reach walking speed | Instant | 0.25 s |

These are starting values for playtesting. Keep fast travel for exploration.

- [x] Give running a longer stride. Try slight lateral movement, subtle
  breathing and a slower pace uphill.
- [x] Use the same step timing for movement and sound in `src/player.js`
  and `src/night.js`. Check starts, stops and pushing against walls.
- [x] Extend `src/sound.js` beyond the indoor and outdoor distinction.
  Start with asphalt, gravel and grass. Add paving stones, wooden floors,
  station tiles and metal stairs where the surface is known.
- [x] Let running, snow, wet pavement and shallow water change the sound.

**Check** that a player can hear the change of surface without looking down
and that footsteps stop when movement stops.

## 2. Sound and light

- [x] Place sounds in the world. Try a humming transformer behind a fence,
  a loose sign in the wind, rain on a shelter roof and distant railway noise.
- [x] Muffle sounds behind buildings. Give open squares, courtyards, the
  station hall and the tunnel distinct echoes.
- [x] Block streetlight through walls and let lit shop windows cast light
  onto the pavement.
- [x] Research the colour of period streetlights. Try occasional fluorescent
  flicker, delayed ignition and gradual eye adaptation in darkness.
- [x] Vary residential window lights with the hour.

**Check** by walking around a corner, under a roof and into the station.
Listen for changes in direction and shelter. Look for light leaking through
walls and abrupt changes in brightness.

## 3. Railway

Connect the manual barriers in `src/gates.js` and the nighttime event in
`src/tunnel.js` to a train that moves through town independently of the
player. Keep manual controls for testing.

A distant rumble approaches. Crossing signals start and the barriers descend.
The rails resonate. A locomotive and carriages pass, briefly lighting nearby
buildings. The sound recedes and the barriers rise.

- [ ] Drive train position, crossing signals, barriers, light and audio
  from the same clock. Keep ordinary trains separate from the tunnel scare.
- [ ] Account for distance, intervening buildings and the tunnel.
- [ ] Investigate historical timetables and rolling stock. Record which
  services and vehicles are supported by evidence.

**Check** the same passage from a crossing, a nearby street and the tunnel.
The direction and timing should agree at all three locations.

## 4. Eslöv at eye level in 1998

Reconstruct one complete street along the walk. Compare historical street
photographs with matching camera views in the review tool. Record evidence
for both the appearance and the placement of each object.

- [ ] Check entrances, recesses, shopfront widths, window proportions and
  spacing, brickwork, roofs, chimneys, gutters, balconies, basement windows
  and exterior stairs. Identify renovations made after 1998.
  Done so far, for the whole centre: window proportions, spacing and frames,
  brickwork, gutters and basement windows, from the plan of 1984 and a few
  photos (README, "Fronts"). Left: entrances, recesses, exterior stairs, and
  a photo from the 1990s of each house along the walk.
- [ ] Build a small set of period street objects. Look for telephone booths,
  postboxes, newspaper dispensers, bus shelters, printed timetables, bicycle
  stands, bicycles, parking meters, electrical cabinets and recycling bins.
- [ ] Check kerbs, drain covers, road markings and traffic signs. Include
  older vehicles still on the road in 1998.

Investigate municipal building permits, local newspaper photographs and
advertisements, directories, street maintenance records and photographs
contributed by former residents. Check licences against
[the project's source rules](README.md#what-not-to-use) before use.
Ask before adding names to the game. Record when features came or went
using the [year data](README.md#the-years).

## 5. Terrain and pedestrian routes

Work in this order, starting with errors that change where people can walk.

1. Restore road elevations, bridges and underpasses at railway crossings.
   Check Harjagersvägen, Ellingevägen, Trollenäsvägen and Östra vägen.
2. Extend measured terrain beyond the central 2 × 2 km.
3. Reconstruct shortcuts, gates, entrances, paths and passages. Make gates
   usable where the route was open to pedestrians.
4. Refine pavement widths, kerbs, gradients and drainage.
5. Check hedges, garden trees and mature tree heights.
6. Recover heights and façades of demolished buildings.
7. Include historically relevant sidings and disused tracks.

**Check** that familiar routes can be walked without passing through walls.
Add repeatable route checks alongside the collision tests in
`tools/check-walks.mjs`.

## 6. Weather that leaves traces

- [ ] Darken wet asphalt, increase reflections and collect water in terrain
  depressions. Add splashes and let surfaces dry gradually after rain.
- [ ] Reduce rainfall sounds beneath shelters. Use the same wind direction
  and strength for trees, grass and loose objects.
- [ ] Vary snow cover across roads, roofs and sheltered ground.
- [ ] Investigate historical weather observations for dated walks.

**Check** the route during rain and again after it stops. The pavement
should still be wet, with puddles in low spots and drier patches under cover.

## 7. Horror grounded in familiar routines

Establish ordinary behaviour first. Keep a historically faithful exploration
mode free of deliberate anomalies. In horror mode, try rare departures from
what the player has learned to expect.

- A crossing closes and no train arrives.
- One more footstep sounds after the player stops.
- A lit apartment goes dark as the player approaches.
- An announcement comes from a disconnected station loudspeaker.
- A familiar shortcut leads somewhere slightly different.
- A building from 1957 briefly appears in 1998.
- Footprints in the snow lead towards the player.
- A train sounds in the distance along a track that no longer exists.

Test each event in isolation. Keep intentional changes out of the historical
map data and verify that exploration mode restores the ordinary walk.

## How to measure accuracy throughout

Extend the [Confidence Score](README.md#the-confidence-score) as evidence
becomes available. Keep the underlying questions visible.

| Category | What to check |
| --- | --- |
| Geography | Position, elevation and dimensions |
| Historical existence | Presence in the selected year |
| Appearance | Materials, colours and architectural details |
| Accessibility | Entrances, paths and barriers |
| Environment | Vegetation, lighting and ground surfaces |
| Behaviour | Train movements, opening hours and other activity |

Track **completeness** separately. For a street with a documented inventory,
count how many expected features are present in the simulation. Three
accurate buildings out of thirteen should show up as 3/13 coverage even
if all three have strong evidence. Leave coverage unknown where the
inventory is insufficient.

Select a sample of well-documented locations across town. Compare each
confidence level with independent evidence, count errors and missing
features, and revisit the scoring rules where the results disagree.
