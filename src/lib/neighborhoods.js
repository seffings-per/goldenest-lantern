// Approximate polygon boundaries for New Orleans neighborhoods.
// Each polygon is an array of [lat, lng] pairs.
// Boundaries are approximate — accurate for the vast majority of addresses
// but may vary by a block or two at edges between adjacent neighborhoods.
//
// Order in POLYGONS matters: more specific/smaller areas are checked first
// so they aren't swallowed by larger overlapping polygons (e.g. Frenchmen
// Street before Marigny, since Frenchmen Street sits inside Marigny).

const POLYGONS = [
  // ── Frenchmen Street (small entertainment strip inside Marigny) ──────────
  // Southern boundary raised to lat 29.9625 — keeps it north of Esplanade Ave
  // so places on the French Quarter side (e.g. Royal St near Esplanade) are not caught.
  ['Frenchmen Street', [
    [29.9660, -90.0680],
    [29.9660, -90.0560],
    [29.9635, -90.0560],
    [29.9635, -90.0680],
  ]],

  // ── French Quarter ───────────────────────────────────────────────────────
  // Canal St (SW), N Rampart (NW), Esplanade Ave (NE), River (SE)
  ['French Quarter', [
    [29.9543, -90.0782],  // Canal & N Rampart
    [29.9641, -90.0706],  // Esplanade & N Rampart
    [29.9641, -90.0565],  // Esplanade & near River
    [29.9506, -90.0607],  // Canal & River
  ]],

  // ── Tremé ────────────────────────────────────────────────────────────────
  // N of Canal, W of N Rampart, E of N Claiborne, S of St. Bernard
  ['Treme', [
    [29.9543, -90.0782],  // Canal & N Rampart
    [29.9547, -90.0852],  // Canal & N Claiborne
    [29.9718, -90.0855],  // St. Bernard & N Claiborne
    [29.9718, -90.0726],  // St. Bernard & N Rampart
    [29.9641, -90.0706],  // Esplanade & N Rampart
  ]],

  // ── Faubourg Marigny ─────────────────────────────────────────────────────
  // Esplanade (W), St. Claude (N), Press St (E), River (S)
  ['Marigny', [
    [29.9641, -90.0706],  // Esplanade & N Rampart
    [29.9660, -90.0590],  // Upper Marigny / St. Claude area
    [29.9607, -90.0485],  // Press & St. Claude
    [29.9532, -90.0413],  // Press & River
    [29.9589, -90.0582],  // Esplanade & River
  ]],

  // ── Bywater ──────────────────────────────────────────────────────────────
  // Press St (W), St. Claude (N), Industrial Canal (E), River (S)
  ['Bywater', [
    [29.9607, -90.0485],  // Press & St. Claude
    [29.9575, -90.0320],  // Industrial Canal & St. Claude
    [29.9460, -90.0290],  // Industrial Canal & River
    [29.9532, -90.0413],  // Press & River
  ]],

  // ── CBD / Warehouse ──────────────────────────────────────────────────────
  // Canal (N), River (E), Pontchartrain Expressway (S), Magazine (W)
  ['CBD / Warehouse', [
    [29.9506, -90.0637],  // Canal & River
    [29.9540, -90.0742],  // Canal & Magazine
    [29.9266, -90.0762],  // Expressway & Magazine
    [29.9235, -90.0597],  // Expressway & River
  ]],

  // ── Garden District ──────────────────────────────────────────────────────
  // Jackson Ave (E), Louisiana Ave (W), Magazine (riverside), St. Charles (lakeside)
  ['Garden District', [
    [29.9325, -90.0893],  // Jackson & St. Charles
    [29.9312, -90.0844],  // Jackson & Magazine
    [29.9238, -90.0908],  // Louisiana & Magazine
    [29.9248, -90.0957],  // Louisiana & St. Charles
  ]],

  // ── Irish Channel ────────────────────────────────────────────────────────
  // Jackson Ave (E), Louisiana Ave (W), Magazine (lakeside), River/Tchoupitoulas (S)
  ['Irish Channel', [
    [29.9312, -90.0844],  // Jackson & Magazine
    [29.9274, -90.0795],  // Jackson & Tchoupitoulas
    [29.9200, -90.0862],  // Louisiana & Tchoupitoulas
    [29.9238, -90.0908],  // Louisiana & Magazine
  ]],

  // ── Uptown ───────────────────────────────────────────────────────────────
  // Louisiana Ave (E/downtown), Carrollton (W/uptown), River (S), S. Claiborne (N)
  ['Uptown', [
    [29.9248, -90.0957],  // Louisiana & St. Charles (E lakeside)
    [29.9238, -90.0908],  // Louisiana & Magazine (E riverside)
    [29.9050, -90.1160],  // mid-Uptown riverside
    [29.9138, -90.1315],  // Carrollton & River
    [29.9210, -90.1250],  // Carrollton area, lakeside
    [29.9400, -90.1100],  // Jefferson Parish line, lakeside
    [29.9330, -90.0980],  // back toward Louisiana, lakeside
  ]],

  // ── Bayou St. John ───────────────────────────────────────────────────────
  // Along the bayou between Mid-City/City Park and N Rampart
  ['Bayou St. John', [
    [29.9641, -90.0706],  // S end near Esplanade
    [29.9718, -90.0726],  // St. Bernard area
    [30.0100, -90.0700],  // City Park / lake end
    [30.0100, -90.0830],  // City Park W edge
    [29.9718, -90.0855],  // St. Bernard & N Claiborne
  ]],

  // ── Mid-City ─────────────────────────────────────────────────────────────
  // Canal (S), N Claiborne (E), N Carrollton (W), City Park / Metairie Rd (N)
  ['Mid-City', [
    [29.9547, -90.0852],  // Canal & N Claiborne
    [29.9547, -90.1073],  // Canal & N Carrollton
    [30.0060, -90.1073],  // N Carrollton / Metairie area
    [30.0060, -90.0900],  // City Park area
    [29.9718, -90.0855],  // St. Bernard & N Claiborne
  ]],

  // ── Algiers ──────────────────────────────────────────────────────────────
  // West Bank — across the river from downtown NOLA
  ['Algiers', [
    [29.9420, -90.0620],  // NE near GNO Bridge
    [29.9420, -90.0200],  // NE far east
    [29.8900, -90.0200],  // SE
    [29.8900, -90.0850],  // SW
    [29.9300, -90.0950],  // NW
  ]],
];

// Ray-casting point-in-polygon test.
function pointInPolygon(lat, lng, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];
    if (((yi > lat) !== (yj > lat)) &&
        (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

// Returns a NEIGHBORHOODS label for the given coordinates, or '' if no match.
export function detectNeighborhoodByCoords(lat, lng) {
  for (const [name, polygon] of POLYGONS) {
    if (pointInPolygon(lat, lng, polygon)) return name;
  }
  return '';
}
