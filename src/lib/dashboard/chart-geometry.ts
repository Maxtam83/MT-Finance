/*
 * Géométrie des graphiques, dessinés en SVG sans bibliothèque. Les courbes sont
 * exprimées dans un repère de 100 sur 100, étiré à la taille de la zone.
 */

/** Air laissé au-dessus et au-dessous d'une courbe, en part de son amplitude. */
const CURVE_HEADROOM = 0.2;
/** Air laissé au-dessus de la plus haute barre. */
const BAR_HEADROOM = 0.18;
/** Écart minimal donné à une série constante, en centimes. */
const FLAT_PADDING_CENTS = 10_000;

/** Valeurs du bas et du haut d'une zone de dessin. */
export interface Domain {
  low: number;
  high: number;
}

/** Zone d'une courbe : ses extrêmes, entourés d'un peu d'air. */
export function curveDomain(min: number, max: number): Domain {
  const padding =
    min === max
      ? Math.max(Math.abs(min) / 20, FLAT_PADDING_CENTS)
      : (max - min) * CURVE_HEADROOM;
  return { low: min - padding, high: max + padding };
}

/** Zone de barres, qui partent toujours de zéro ; `max` est positif. */
export function barDomain(max: number): Domain {
  return { low: 0, high: max * (1 + BAR_HEADROOM) };
}

/** Hauteur d'une valeur, en pourcentage depuis le haut de la zone. */
export function toTopPercent(value: number, { low, high }: Domain): number {
  return 100 - ((value - low) / (high - low)) * 100;
}

/** Abscisse d'un point d'une courbe, en pourcentage ; un point seul est centré. */
export function toLeftPercent(index: number, count: number): number {
  return count === 1 ? 50 : (index / (count - 1)) * 100;
}

/** Arrondi au millième, pour des tracés courts. */
function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export interface Point {
  x: number;
  y: number;
}

/** Suites de points reliés ; une valeur absente en termine une. */
export function curveSegments(values: readonly (number | null)[], domain: Domain): Point[][] {
  const segments: Point[][] = [];
  let current: Point[] | null = null;
  values.forEach((value, index) => {
    if (value === null) {
      current = null;
      return;
    }
    if (current === null) {
      current = [];
      segments.push(current);
    }
    current.push({ x: toLeftPercent(index, values.length), y: toTopPercent(value, domain) });
  });
  return segments;
}

/**
 * Pentes d'un lissage monotone (méthode de Fritsch et Carlson) : la courbe passe
 * par chaque point et ne va jamais au-delà de ses deux voisins. Un lissage
 * ordinaire dessinerait des soldes qui n'ont pas existé.
 */
function monotoneSlopes(points: readonly Point[]): number[] {
  const secants = points
    .slice(1)
    .map((point, index) => (point.y - points[index]!.y) / (point.x - points[index]!.x));
  const slopes = points.map((_, index) => {
    const before = secants[index - 1] ?? secants[index]!;
    const after = secants[index] ?? before;
    // À un sommet, un creux ou un palier, la tangente est horizontale.
    return before * after <= 0 ? 0 : (before + after) / 2;
  });

  secants.forEach((secant, index) => {
    if (secant === 0) return;
    const start = slopes[index]! / secant;
    const end = slopes[index + 1]! / secant;
    const length = Math.hypot(start, end);
    // Des tangentes trop raides feraient dépasser la courbe : elles sont réduites.
    if (length > 3) {
      slopes[index] = (3 / length) * start * secant;
      slopes[index + 1] = (3 / length) * end * secant;
    }
  });
  return slopes;
}

/** Courbe lissée d'une suite de points ; un point isolé reste visible. */
function smoothSegment(points: readonly Point[]): string {
  const [first, ...rest] = points as [Point, ...Point[]];
  const start = `M${round(first.x)} ${round(first.y)}`;
  if (rest.length === 0) return `${start}h0`;
  const slopes = monotoneSlopes(points);

  return rest.reduce((path, point, index) => {
    const previous = points[index]!;
    const third = (point.x - previous.x) / 3;
    const controls = [
      previous.x + third,
      previous.y + slopes[index]! * third,
      point.x - third,
      point.y - slopes[index + 1]! * third,
      point.x,
      point.y,
    ];
    return `${path}C${controls.map(round).join(" ")}`;
  }, start);
}

/** Tracé lissé d'une courbe ; une valeur absente l'interrompt. */
export function linePath(values: readonly (number | null)[], domain: Domain): string {
  return curveSegments(values, domain).map(smoothSegment).join("");
}

/** Surface sous la courbe, jusqu'au bas de la zone : elle porte le dégradé. */
export function areaPath(values: readonly (number | null)[], domain: Domain): string {
  return (
    curveSegments(values, domain)
      // Un point isolé n'a pas de surface.
      .filter((points) => points.length > 1)
      .map((points) => {
        const first = round(points[0]!.x);
        const last = round(points[points.length - 1]!.x);
        return `${smoothSegment(points)}L${last} 100L${first} 100Z`;
      })
      .join("")
  );
}

/** Garde un indice entre le premier et le dernier élément. */
export function clampIndex(index: number, count: number): number {
  return Math.min(Math.max(index, 0), count - 1);
}

/** Repère de l'anneau, plus large que haut pour laisser place aux pastilles. */
export const DONUT_BOX = { width: 120, height: 100 };
export const DONUT_OUTER = 40;
export const DONUT_INNER = 24;
/** Rayon du centre des pastilles de pourcentage. */
export const DONUT_LABEL_RADIUS = 45;
/** Écart de part et d'autre d'une part, en fraction du tour. */
const DONUT_GAP = 0.004;
/** Au-delà, un arc se confondrait avec un point : le cercle entier a son tracé. */
const FULL_TURN = 0.9999;

/** Point à la fraction donnée du tour, la fraction 0 étant en haut, sens horaire. */
export function donutPoint(fraction: number, radius: number): Point {
  const angle = fraction * 2 * Math.PI - Math.PI / 2;
  return {
    x: round(DONUT_BOX.width / 2 + radius * Math.cos(angle)),
    y: round(DONUT_BOX.height / 2 + radius * Math.sin(angle)),
  };
}

/** Commande d'arc jusqu'à une fraction du tour. */
function arcTo(fraction: number, radius: number, large: number, sweep: number): string {
  const { x, y } = donutPoint(fraction, radius);
  return `A${radius} ${radius} 0 ${large} ${sweep} ${x} ${y}`;
}

/** Cercle entier, en deux demi-arcs. */
function circle(radius: number, sweep: number): string {
  const { x, y } = donutPoint(0, radius);
  return `M${x} ${y}${arcTo(0.5, radius, 1, sweep)}${arcTo(0, radius, 1, sweep)}`;
}

/** Contour extérieur d'une part, tracé comme un trait vif. */
export function donutRim(start: number, end: number): string {
  if (end - start > FULL_TURN) return circle(DONUT_OUTER, 1);
  const { x, y } = donutPoint(start, DONUT_OUTER);
  return `M${x} ${y}${arcTo(end, DONUT_OUTER, end - start > 0.5 ? 1 : 0, 1)}`;
}

/** Secteur d'anneau entre deux fractions du tour, qui porte le dégradé. */
export function donutSector(start: number, end: number): string {
  if (end - start > FULL_TURN) return `${circle(DONUT_OUTER, 1)}Z${circle(DONUT_INNER, 0)}Z`;
  const large = end - start > 0.5 ? 1 : 0;
  const inner = donutPoint(end, DONUT_INNER);
  return (
    `${donutRim(start, end)}L${inner.x} ${inner.y}` +
    `${arcTo(start, DONUT_INNER, large, 0)}Z`
  );
}

/** Étendue d'une part, en fractions du tour, écart compris. */
export interface DonutSpan {
  start: number;
  end: number;
  /** Milieu de la part, où se place sa pastille. */
  middle: number;
}

/** Étendues des parts, dans l'ordre des montants, séparées par un mince écart. */
export function donutSpans(amounts: readonly number[]): DonutSpan[] {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  let before = 0;
  return amounts.map((amount) => {
    const start = before / total;
    before += amount;
    const end = before / total;
    // Une très petite part garde les deux tiers de sa largeur.
    const gap = amounts.length > 1 ? Math.min(DONUT_GAP, (end - start) / 6) : 0;
    return { start: start + gap, end: end - gap, middle: (start + end) / 2 };
  });
}
