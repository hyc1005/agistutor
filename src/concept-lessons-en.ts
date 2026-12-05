import type { Observation } from './concept-guide';
import { conceptLessons, networkSteps, webgisLayerSteps } from './concept-lessons';
import type { Locale } from './i18n';

export const conceptLessonsEn: Record<string, { question: string; steps: Observation[] }> = {
  earth: {
    question: 'Is Greenland really as big as Africa?',
    steps: [
      ['Spot the two landmasses', 'Africa is highlighted in orange and Greenland in purple. Track their relative scale as we switch projections.'],
      ['See how Mercator inflates the north', 'Mercator stretches east–west scale dramatically toward the poles, making Greenland appear nearly the size of Africa.', [['Map ratio', '≈ 1.6 : 1'], ['Preserved', 'Local angles']]],
      ['Switch to an equal-area projection', 'In an equal-area projection, true area proportions return and Greenland shrinks dramatically.', [['Africa', '30.37M km²'], ['Greenland', '2.16M km²']]],
      ['Overlay them side by side', 'Moved directly over Africa, Greenland is roughly 1/14th the area. Always use equal-area projections when comparing areas.', [['True ratio', '14 : 1'], ['Recommended', 'Equal Earth']]],
    ],
  },
  gis: {
    question: 'Where does a building on the map live inside the table?',
    steps: [
      ['Click Walker Hall on the map', 'That orange polygon is not a static drawing—it is a spatial feature bound to coordinates and an attribute record.'],
      ['Watch its row light up', 'Selecting a polygon highlights its matching row in the attribute table, and clicking a row locates the building on the map.', [['Name', 'Walker Hall'], ['Footprint', '2,251 m²']]],
      ['Switch to Olson Hall', 'Select the purple outline: geometry and tabular attributes stay linked 1-to-1 as two views of the same spatial object.', [['Name', 'Olson Hall'], ['Footprint', '1,935 m²']]],
      ['Check units before comparing', 'Walker Hall (2,251 m²) exceeds Olson Hall (1,935 m²). Always confirm field units match before comparing areas.', [['Difference', '+316 m²'], ['Conversion', '1 km² = 10⁶ m²']]],
    ],
  },
  analysis: {
    question: 'Where does a 300 m circle cut across a walking path?',
    steps: [
      ['Inspect the AED point and paths', 'The red point marks a training AED; gray lines represent the original campus walking path layer.'],
      ['Build a 300 m buffer zone', 'Buffering the AED creates a 300 m straight-line circle, showing paths extending well beyond the boundary.', [['Buffer radius', '300 m'], ['Distance type', 'Euclidean']]],
      ['Zoom in on the clip boundary', 'Clip keeps only the green path segments inside the circle and trims the exterior without altering the original layer.', [['Workflow', 'Buffer → Clip'], ['Cut points', 'Circle intersections']]],
      ['Drag the radius slider', 'A buffer shows straight-line reach only; real walking access still depends on connected paths and barriers.', [['Range', '100–450 m'], ['Lab setting', '300 m']]],
    ],
  },
  database: {
    question: 'How do AND and OR change an inspection list?',
    steps: [
      ['Inspect records A, B, and C', 'Three map points match three table rows, each storing a Category and a Priority column.', [['Total records', '3'], ['Filter fields', 'Category · Priority']]],
      ['Test one condition at a time', 'Toggle Category only (selects A and B), then Priority only (selects A and C).'],
      ['Intersect with AND', 'AND requires every condition to be true—only A passes; B lacks high priority and C is not lighting.', [['Logic', 'AND (intersection)'], ['Matches', 'A (1 record)']]],
      ['Union with OR', 'OR admits any record matching at least one condition, returning A, B, and C. Try writing the SQL in RustGIS.', [['Logic', 'OR (union)'], ['Matches', 'A, B, C (3 records)']]],
    ],
  },
  remote: {
    question: 'Why does the same green field turn bright red in another view?',
    steps: [
      ['Locate the white-framed field', 'Note the field boundaries and adjacent road so you can confirm it is the exact same parcel as you drag the curtain.', [['Source', 'Landsat 7'], ['Resolution', '30 m']]],
      ['Swipe the curtain to false color', 'As the curtain sweeps across the white box, the position never moves—yet the green crop turns vivid red.', [['True color', 'Bands 3 / 2 / 1'], ['False color', 'Bands 4 / 3 / 2']]],
      ['What makes it red?', 'Zoom into the field edge and drag the divider: standard false color maps Near-Infrared (NIR) to red, and healthy vegetation reflects NIR strongly.', [['Red channel', 'Band 4 (NIR)'], ['Signature', 'High NIR reflectance']]],
      ['Spot the scan-line gaps', 'The dark diagonal stripes across the fields are not roads—they are Landsat 7 SLC-off missing pixels that must be masked.', [['Artifact', 'SLC-off gaps'], ['Action', 'Mark as NoData']]],
    ],
  },
  cartography: {
    question: 'How can a first-time visitor spot an AED at a glance?',
    steps: [
      ['Start with an all-gray map', 'Without visual hierarchy, critical facilities vanish into background roads and buildings.'],
      ['Give the subject contrast', 'Highlight AED points in vivid red and reachable paths in green while pushing the basemap into quiet neutral tones.'],
      ['Cross-check with the legend', 'Every map symbol must match its legend entry verbatim so readers can decode green lines immediately.'],
      ['Compose an A4 map layout', 'Add title, legend, scale bar, and north arrow to complete a deliverable thematic map.', [['Layout essentials', 'Title · Legend · Scale · North']]],
    ],
  },
  software: {
    question: 'How do you spot a missing step in someone else’s GIS project?',
    steps: [
      ['Check the two source layers', 'The red point is the training AED and the top line layer holds campus paths—all downstream outputs trace back to them.'],
      ['Trace the complete project', 'AED feeds a 300 m Buffer, which then clips Campus Paths into the green covered-paths output layer.', [['Inputs', 'AED + Paths'], ['Buffer radius', '300 m']]],
      ['Switch to the incomplete project', 'The second step breaks in red: the 300 m buffer exists, but the clipped path output layer is missing.', [['Missing step', 'Clip output layer']]],
      ['Audit evidence in RustGIS', 'Verify input sources, the 300 m parameter, and output layers so any teammate can reproduce your result.'],
    ],
  },
  survey: {
    question: 'How is elevation carried to point B after moving the level?',
    steps: [
      ['Hold the leveling rod plumb at A', 'Point A has a known elevation of 100.000 m. The rod person holds the E-pattern staff vertically at A (tilting inflates readings).', [['Benchmark A', '100.000 m']]],
      ['Sight back to A for the first backsight', 'Look through the telescope at A, focus cleanly, and read a 1.500 m backsight—giving a Height of Instrument (HI) of 101.500 m.', [['Backsight A', '+1.500 m'], ['HI', '101.500 m']]],
      ['Turn to the turning point for foresight', 'The rod moves to the central turning point (TP). A 1.000 m foresight subtracted from 101.500 m gives a TP elevation of 100.500 m.', [['Foresight TP', '−1.000 m'], ['TP Elevation', '100.500 m']]],
      ['Move the instrument and relay to B', 'The rod stays fixed on TP while the level relocates to Station 2. Starting from 100.500 m, +1.200 m backsight − 1.700 m foresight lands B at 100.000 m.', [['Station 2 start', '100.500 m'], ['Point B', '100.000 m']]],
    ],
  },
  gnss: {
    question: 'How can distance measurements alone pinpoint where you are?',
    steps: [
      ['1 satellite: only a distance circle', 'Multiplying light speed by signal travel time gives a 500 m range to Satellite A. Any point along the circle fits, so position is still unknown.', [['Range to Sat A', '500 m'], ['Candidates', 'Entire circle']]],
      ['2 satellites: two circles leave two spots', 'Adding a 500 m range to Satellite B narrows the entire map down to just two intersections: the North Library and South Pavilion.', [['Range to Sat B', '500 m'], ['Intersections', 'Library · Pavilion']]],
      ['3 satellites: eliminate the false spot', 'Satellite C’s 330 m circle passes through the Library and rules out the Pavilion. Real 3D GNSS needs a 4th satellite to solve receiver clock bias Δt.', [['2D fix', 'North Library'], ['Real 3D GNSS', '≥ 4 satellites (+ Δt)']]],
    ],
  },
  development: {
    question: 'How should a web map respond to empty results or network failures?',
    steps: [
      ['Keep list and map synchronized', 'Query Lighting, then click record A in the list to confirm both list and map highlight the same feature ID.'],
      ['Empty results are not errors', 'Switch to Drinking Fountains—the API succeeded, there are simply zero matches. Report “No matches” calmly instead of a red error banner.'],
      ['Offer recovery on real failures', 'Trigger a simulated load failure, then click Retry: preserve the user’s selected category and restore live state cleanly.'],
    ],
  },
  web3d: {
    question: 'When rain falls on a hillside, which path becomes a river?',
    steps: [
      ['Explore the 7×7 3D DEM grid', 'Each column displays its elevation in meters—warm apricot peaks to green valleys. Switch to Confluence to inspect the central divide.', [['Grid size', '7 × 7 cells'], ['Lowest cell', '98 m']]],
      ['D8 flow direction: steepest downhill neighbor', 'Every cell checks its 8 neighbors and points toward the steepest descent. Flat cells have zero slope and no flow direction.', [['Neighbors', '8 directions (D8)'], ['Diagonal step', '√2 cells']]],
      ['Flow accumulation: trace the blue stream', 'One unit of rain falls on all 49 cells and flows downhill. Bold corner numbers show upstream accumulation; cells with ≥ 7 form the blue channel.', [['Channel threshold', 'Acc ≥ 7'], ['Outlet total', '49 cells']]],
      ['Click cells to build a dam or carve a trench', 'Click any cell to raise or lower it by 2 m and watch D8 arrows and streams recompute instantly; closed pits turn red as interior sinks.', [['Edit step', '±2 m'], ['Presets', 'Valley · Confluence · Flat']]],
    ],
  },
};

export const networkStepsEn: Observation[] = [
  ['Depart from Walker Hall simultaneously', 'The straight line is 214 m but cuts through buildings. Along real walkways, the 287 m north route reaches the AED 63 m ahead of the south route.', [['Straight line', '214 m (blocked)'], ['Shortest path', '287 m']]],
  ['North walkway closes for construction', 'When the north central path closes at 165 m, that route halts at the barrier while the south Hutchison detour keeps moving.', [['Closure point', 'North path 165 m']]],
  ['The 350 m south detour wins', 'Network analysis recomputes shortest paths from live connectivity, making the 350 m south path the new optimal route.', [['New shortest', '350 m'], ['Detour cost', '+63 m']]],
];

export function getConceptLesson(id: string, locale: Locale) {
  if (locale === 'en' && conceptLessonsEn[id]) {
    return conceptLessonsEn[id];
  }
  return conceptLessons[id];
}

export function getNetworkSteps(locale: Locale): Observation[] {
  return locale === 'en' ? networkStepsEn : networkSteps;
}

export function getWebgisLayerSteps(_locale: Locale): Observation[] {
  return webgisLayerSteps;
}
