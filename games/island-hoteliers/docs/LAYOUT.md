# Board layout

The board is drawn in code. `web/src/three/scene/island.ts` is the single source for positions; this note describes the result.

## Orientation

The board is 30 x 30 units, x to the east and z to the south. Start sits on the east side with a red arrow pointing south. Travel runs south down the east side, west along the south coast, north up the west side, east along the north coast and back to start.

The road is a closed Catmull-Rom loop through fixed control points. Its 30 spaces are spaced evenly along the curve. Two gates cross the road: the red **payday gate** between spaces 6 and 7 and the yellow **signal gate** between 24 and 25.

## Zones

Inside the loop:

| Zone | Hotel | Look |
|---|---|---|
| Lagoon | Lagoon Huts | turquoise water with a sandy rim, sailboats and fish |
| Grove | Mango Grove | dotted orchard rows and a dirt path |
| Ember hill | Ember Lodge | dark lava ground with glowing veins and hot pools |
| Mast pocket | (landmark) | gravel yard with the signal mast |

Outside the loop, running clockwise from start:

| Zone | Hotel | Look |
|---|---|---|
| Start quay | (start) | boardwalk and arrow |
| Cape | Lighthouse Point | grey rocks and a boardwalk |
| Ferry quay | (landmark) | concrete quay with the ferry terminal |
| Harbour | Harbour Heights | paved grid with a marina |
| West cliffs | Coral Terraces | coral-pink terraced ground |
| Pearl Bay | Seashell Palace | pale sand with shell swirls |
| Pine wood | Driftwood Inn | dense forest canopy |

Zone borders run from the road to the coast along the seams between spaces, so every space fronts the zones on its two sides.

## Track spaces

Source of truth: `packages/game-data/src/track.ts`. A space listing two hotels can serve either. One entrance claims a space. Striped edges are not listed.

| Index | Action | Frontage |
|---|---|---|
| 0 | start | Ember Lodge |
| 1 | permit | Ember Lodge |
| 2 | buy | Lighthouse Point, Ember Lodge |
| 3 | permit | Lighthouse Point, Ember Lodge |
| 4 | buy | Lighthouse Point, Ember Lodge |
| 5 | permit | Lighthouse Point, Ember Lodge |
| 6 | free entrance | Ember Lodge |
| 7 | buy | Mango Grove |
| 8 | buy | Harbour Heights, Mango Grove |
| 9 | free build | Harbour Heights, Lagoon Huts |
| 10 | buy | Harbour Heights, Lagoon Huts |
| 11 | permit | Harbour Heights, Lagoon Huts |
| 12 | buy | Harbour Heights, Lagoon Huts |
| 13 | permit | Harbour Heights, Lagoon Huts |
| 14 | buy | Harbour Heights, Lagoon Huts |
| 15 | permit | Coral Terraces, Lagoon Huts |
| 16 | buy | Coral Terraces, Lagoon Huts |
| 17 | free entrance | Coral Terraces, Lagoon Huts |
| 18 | permit | Coral Terraces, Lagoon Huts |
| 19 | buy | Coral Terraces, Lagoon Huts |
| 20 | buy | Seashell Palace, Mango Grove |
| 21 | permit | Seashell Palace, Mango Grove |
| 22 | buy | Seashell Palace, Mango Grove |
| 23 | free build | Seashell Palace, Mango Grove |
| 24 | permit | Seashell Palace |
| 25 | permit | Driftwood Inn |
| 26 | permit | Driftwood Inn |
| 27 | buy | Driftwood Inn, Mango Grove |
| 28 | free entrance | Driftwood Inn, Mango Grove |
| 29 | permit | Driftwood Inn, Mango Grove |
