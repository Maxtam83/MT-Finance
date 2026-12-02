import { describe, expect, test } from "vitest";
import {
  areaPath,
  barDomain,
  clampIndex,
  curveDomain,
  curveSegments,
  donutPoint,
  donutRim,
  donutSector,
  donutSpans,
  linePath,
  toLeftPercent,
  toTopPercent,
} from "@/lib/dashboard/chart-geometry";
import { accountColor, ACCOUNT_CURVE_COLORS } from "@/lib/dashboard/account-colors";
import { defaultSettings, parseSettings } from "@/lib/dashboard/stored-filters";
import {
  breakdownByTag,
  buildAccountCurves,
  buildBalanceSeries,
  buildFlowBuckets,
  computeTotals,
  currentBalance,
  granularityFor,
  percentChange,
  percentOf,
  roundShares,
  selectFlows,
} from "@/lib/dashboard/metrics";
import {
  addDays,
  checkCustomPeriod,
  countDays,
  describeComparison,
  describeLength,
  listDays,
  monthToDate,
  previousPeriod,
  resolvePeriod,
} from "@/lib/dashboard/period";
import {
  excludedForScope,
  matchScope,
  tagKey,
  toggleKey,
  UNCATEGORIZED_KEY,
} from "@/lib/dashboard/selection";
import type {
  DashboardAccount,
  DashboardMovement,
  DashboardTag,
  MovementKind,
} from "@/lib/dashboard/types";
import {
  formatMonthName,
  formatPercent,
  formatPercentChange,
  formatShortDay,
  formatShortMonth,
} from "@/lib/format";
import { formatSignedCents } from "@/lib/money";

/** Remplace les espaces insécables des formats français, pour des attentes lisibles. */
const plain = (text: string) => text.replace(/\s/g, " ");

const account = (id: string, change: Partial<DashboardAccount> = {}): DashboardAccount => ({
  id,
  name: `Compte ${id}`,
  type: "CHECKING",
  scope: "PERSONAL",
  isShared: false,
  initialBalance: 100_000,
  startDay: "2026-01-01",
  ...change,
});

const tag = (id: string, isPleasure = false): DashboardTag => ({
  id,
  name: id,
  color: "#112233",
  isPleasure,
  isShared: false,
});

const move = (
  day: string,
  amount: number,
  tagId: string | null = null,
  accountId = "a",
  kind: MovementKind = amount < 0 ? "EXPENSE" : "INCOME",
): DashboardMovement => ({ day, amount, tagId, accountId, kind });

const everything = { accountIds: new Set(["a", "b"]), excludedTagKeys: new Set<string>() };

describe("périodes", () => {
  test("comptent leurs jours, bornes comprises", () => {
    const period = { from: "2026-02-27", to: "2026-03-02" };

    expect(countDays(period)).toBe(4);
    expect(listDays(period)).toEqual(["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });

  test.each([
    ["7d", "2026-11-25", 7],
    ["30d", "2026-11-02", 30],
    ["90d", "2026-09-03", 90],
    ["1y", "2025-12-02", 365],
  ] as const)("« %s » se termine aujourd'hui", (preset, from, days) => {
    const period = resolvePeriod(preset, { from: "", to: "" }, "2026-12-01");

    expect(period).toEqual({ from, to: "2026-12-01" });
    expect(countDays(period)).toBe(days);
  });

  test("personnalisées reprennent les dates choisies", () => {
    const custom = { from: "2026-03-01", to: "2026-03-15" };

    expect(resolvePeriod("custom", custom, "2026-12-01")).toEqual(custom);
  });

  test("se comparent à la période de même durée qui les précède", () => {
    expect(previousPeriod({ from: "2026-11-02", to: "2026-12-01" })).toEqual({
      from: "2026-10-03",
      to: "2026-11-01",
    });
    expect(previousPeriod({ from: "2026-03-10", to: "2026-03-10" })).toEqual({
      from: "2026-03-09",
      to: "2026-03-09",
    });
  });

  test("du mois en cours partent du premier jour", () => {
    expect(monthToDate("2026-12-17")).toEqual({ from: "2026-12-01", to: "2026-12-17" });
  });

  test.each([
    [{ from: "", to: "2026-03-01" }, "Indiquez les deux dates."],
    [{ from: "2026-03-01", to: "" }, "Indiquez les deux dates."],
    [{ from: "2026-03-02", to: "2026-03-01" }, "précéder"],
    [{ from: "1969-12-31", to: "2026-03-01" }, "trop ancienne"],
    [{ from: "2026-03-01", to: "2026-12-02" }, "futur"],
    [{ from: "2000-01-01", to: "2026-03-01" }, "dix ans"],
  ])("refusent %o", (period, message) => {
    expect(checkCustomPeriod(period, "2026-12-01")).toContain(message);
  });

  test("acceptent un seul jour, aujourd'hui compris", () => {
    expect(checkCustomPeriod({ from: "2026-12-01", to: "2026-12-01" }, "2026-12-01")).toBeNull();
  });

  test("se nomment en peu de mots", () => {
    const month = { from: "2026-11-02", to: "2026-12-01" };
    const year = { from: "2025-12-02", to: "2026-12-01" };

    expect(describeLength("30d", month)).toBe("30 j");
    expect(describeLength("7d", { from: "2026-11-25", to: "2026-12-01" })).toBe("7 j");
    expect(describeLength("1y", year)).toBe("1 an");
    expect(describeComparison("30d", month)).toBe("vs 30 j précédents");
    expect(describeComparison("custom", { from: "2026-03-01", to: "2026-03-12" })).toBe(
      "vs 12 j précédents",
    );
    expect(describeComparison("1y", year)).toBe("vs 1 an précédent");
  });
});

describe("choix des comptes et des tags", () => {
  const accounts = [account("a"), account("b", { scope: "PRO" }), account("c")];

  test("la bascule décoche les comptes hors de son périmètre", () => {
    expect(excludedForScope(accounts, "all")).toEqual([]);
    expect(excludedForScope(accounts, "PERSONAL")).toEqual(["b"]);
    expect(excludedForScope(accounts, "PRO")).toEqual(["a", "c"]);
  });

  test("la bascule suit les cases cochées, et s'efface si aucune position ne convient", () => {
    expect(matchScope(accounts, [], "all")).toBe("all");
    expect(matchScope(accounts, ["b"], "all")).toBe("PERSONAL");
    expect(matchScope(accounts, ["c", "a"], "all")).toBe("PRO");
    expect(matchScope(accounts, ["a"], "all")).toBeNull();
    // Un compte supprimé depuis ne compte pas.
    expect(matchScope(accounts, ["disparu"], "PRO")).toBe("all");
  });

  test("la position choisie l'emporte quand plusieurs conviennent", () => {
    const personalOnly = [account("a"), account("c")];

    expect(matchScope(personalOnly, [], "PERSONAL")).toBe("PERSONAL");
    expect(matchScope(personalOnly, [], "all")).toBe("all");
  });

  test("les cases se cochent et se décochent", () => {
    expect(toggleKey(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleKey(["a", "b"], "a")).toEqual(["b"]);
    expect(tagKey(null)).toBe(UNCATEGORIZED_KEY);
    expect(tagKey("t1")).toBe("t1");
  });
});

describe("flux et indicateurs", () => {
  const period = { from: "2026-03-01", to: "2026-03-31" };
  const movements = [
    move("2026-02-28", -999),
    move("2026-03-01", -1000, "loisirs"),
    move("2026-03-10", -3000, "courses"),
    move("2026-03-15", -500),
    move("2026-03-20", 200_000, "salaire", "b"),
    move("2026-03-21", -50_000, null, "a", "TRANSFER"),
    move("2026-03-22", 50_000, null, "b", "TRANSFER"),
    move("2026-03-23", -7000, "courses", "autre"),
    move("2026-04-01", -999),
  ];
  const tags = [tag("loisirs", true), tag("courses"), tag("salaire")];

  test("excluent les virements internes, les autres comptes et les autres dates", () => {
    const flows = selectFlows(movements, everything, period);

    expect(flows.map((flow) => flow.amount)).toEqual([-1000, -3000, -500, 200_000]);
    expect(computeTotals(flows, tags)).toEqual({
      expense: 4500,
      income: 200_000,
      pleasureExpense: 1000,
    });
  });

  test("excluent les tags décochés, « Non catégorisé » compris", () => {
    const flows = selectFlows(
      movements,
      { ...everything, excludedTagKeys: new Set(["courses", UNCATEGORIZED_KEY]) },
      period,
    );

    expect(flows.map((flow) => flow.amount)).toEqual([-1000, 200_000]);
  });

  test("comparent à la période précédente, sauf si elle est vide", () => {
    expect(percentChange(920, 1000)).toBeCloseTo(-8);
    expect(percentChange(100, 0)).toBeNull();
    expect(percentOf(41_200, 168_000)).toBeCloseTo(24.52);
    expect(percentOf(0, 0)).toBeNull();
  });

  test("répartissent par tag, « Non catégorisé » en dernier", () => {
    const slices = breakdownByTag(selectFlows(movements, everything, period), "EXPENSE", tags);

    expect(slices).toEqual([
      { key: "courses", tagId: "courses", name: "courses", color: "#112233", amount: 3000, percent: 66.7 },
      { key: "loisirs", tagId: "loisirs", name: "loisirs", color: "#112233", amount: 1000, percent: 22.2 },
      {
        key: UNCATEGORIZED_KEY,
        tagId: null,
        name: "Non catégorisé",
        color: null,
        amount: 500,
        percent: 11.1,
      },
    ]);
    // La somme des parts est toujours le total dépensé.
    expect(slices.reduce((sum, slice) => sum + slice.amount, 0)).toBe(4500);
  });

  test("répartissent aussi les entrées, et départagent les montants égaux par le nom", () => {
    const flows = [
      move("2026-03-01", 100, "b"),
      move("2026-03-02", 100, "a"),
      move("2026-03-03", 50, "a"),
      move("2026-03-03", 50, "b"),
      move("2026-03-04", -10),
    ];

    const slices = breakdownByTag(flows, "INCOME", [tag("a"), tag("b")]);

    expect(slices.map((slice) => [slice.name, slice.amount, slice.percent])).toEqual([
      ["a", 150, 50],
      ["b", 150, 50],
    ]);
  });

  test.each([
    [[1, 1, 1], [33.4, 33.3, 33.3]],
    [[2, 1], [66.7, 33.3]],
    [[0, 0], [0, 0]],
    [[5], [100]],
  ])("arrondissent %j pour totaliser 100", (amounts, expected) => {
    expect(roundShares(amounts)).toEqual(expected);
  });

  test("totalisent 100 même avec beaucoup de petites parts", () => {
    const shares = roundShares(Array.from({ length: 13 }, (_, index) => index + 1));

    expect(shares.reduce((sum, share) => sum + Math.round(share * 10), 0)).toBe(1000);
  });
});

describe("soldes", () => {
  const accounts = [
    account("a", { initialBalance: 100_000, startDay: "2026-03-01" }),
    account("b", { initialBalance: 50_000, startDay: "2026-03-04" }),
  ];
  const movements = [
    // Avant le jour de départ : déjà compris dans le solde initial.
    move("2026-02-20", -9999),
    move("2026-03-02", -1000),
    move("2026-03-03", -20_000, null, "a", "TRANSFER"),
    move("2026-03-03", 20_000, null, "b", "TRANSFER"),
    move("2026-03-04", -500, "t", "a"),
    move("2026-03-05", 3000, null, "b"),
    move("2026-03-09", -100),
    move("2026-03-09", -77, null, "autre"),
  ];

  test("à ce jour cumulent tout ce qui suit chaque jour de départ", () => {
    // 1 000 + 500 initiaux, − 10 − 200 − 5 − 1 pour « a », + 30 pour « b ».
    expect(currentBalance(accounts, movements, "2026-03-05")).toEqual({
      total: 150_000 - 1000 - 20_000 - 500 + 3000 - 100,
      upcoming: -100,
    });
    expect(currentBalance([], movements, "2026-03-05")).toEqual({ total: 0, upcoming: 0 });
  });

  test("jour par jour comptent un compte à partir de son départ, virements compris", () => {
    const series = buildBalanceSeries(accounts, movements, {
      from: "2026-02-27",
      to: "2026-03-05",
    });

    expect(series.points).toEqual([
      { day: "2026-02-27", balance: null },
      { day: "2026-02-28", balance: null },
      { day: "2026-03-01", balance: 100_000 },
      { day: "2026-03-02", balance: 99_000 },
      { day: "2026-03-03", balance: 79_000 },
      // « b » entre dans la courbe ; son virement antérieur est dans son solde initial.
      { day: "2026-03-04", balance: 79_000 - 500 + 50_000 },
      { day: "2026-03-05", balance: 128_500 + 3000 },
    ]);
    // La courbe commence en route : elle part du solde initial de « a ».
    expect(series.reference).toBe(100_000);
    // Le solde initial de « b », ajouté ensuite, n'est pas une variation.
    expect(series.change).toBe(-1000 - 20_000 - 500 + 3000);
    expect(series.reference! + series.change + 50_000).toBe(series.points.at(-1)!.balance);
  });

  test("ouvrent la période sur tout ce qui la précède", () => {
    const series = buildBalanceSeries(accounts, movements, {
      from: "2026-03-05",
      to: "2026-03-06",
    });

    expect(series.points.map((point) => point.balance)).toEqual([131_500, 131_500]);
    // Le départ est le solde de la veille : le premier jour compte dans la variation.
    expect(series).toMatchObject({ reference: 128_500, change: 3000 });
  });

  test("ignorent un compte qui commence après la période", () => {
    const series = buildBalanceSeries(accounts, movements, {
      from: "2026-03-01",
      to: "2026-03-02",
    });

    expect(series.points.map((point) => point.balance)).toEqual([100_000, 99_000]);
    expect(series).toMatchObject({ reference: 100_000, change: -1000 });
  });

  test("partent de la somme des comptes qui commencent le même jour", () => {
    const together = [
      account("a", { initialBalance: 700, startDay: "2026-03-02" }),
      account("b", { initialBalance: 300, startDay: "2026-03-02" }),
      // Ajouté ensuite : son solde initial ne compte pas comme une variation.
      account("suivant", { initialBalance: 5000, startDay: "2026-03-03" }),
    ];

    const series = buildBalanceSeries(together, [], { from: "2026-03-01", to: "2026-03-04" });

    expect(series).toMatchObject({ reference: 1000, change: 0 });
    expect(series.points.at(-1)!.balance).toBe(6000);
  });

  test("sans compte, n'ont aucune valeur", () => {
    const series = buildBalanceSeries([], movements, { from: "2026-03-01", to: "2026-03-01" });

    expect(series.points).toEqual([{ day: "2026-03-01", balance: null }]);
    expect(series).toMatchObject({ reference: null, change: 0 });
  });

  test("sans départ avant la fin de la période, n'ont pas de solde de départ", () => {
    const series = buildBalanceSeries(accounts, movements, {
      from: "2026-02-01",
      to: "2026-02-02",
    });

    expect(series.reference).toBeNull();
    expect(series.points.every((point) => point.balance === null)).toBe(true);
  });
});

describe("entrées et sorties", () => {
  test.each([
    [1, "day"],
    [45, "day"],
    [46, "week"],
    [180, "week"],
    [181, "month"],
  ])("sur %i jours, se groupent par %s", (days, granularity) => {
    expect(granularityFor(days)).toBe(granularity);
  });

  test("gardent les jours sans mouvement", () => {
    const { granularity, buckets } = buildFlowBuckets(
      [move("2026-03-01", -100), move("2026-03-01", -50), move("2026-03-03", 400)],
      { from: "2026-03-01", to: "2026-03-03" },
    );

    expect(granularity).toBe("day");
    expect(buckets).toEqual([
      { from: "2026-03-01", to: "2026-03-01", income: 0, expense: 150 },
      { from: "2026-03-02", to: "2026-03-02", income: 0, expense: 0 },
      { from: "2026-03-03", to: "2026-03-03", income: 400, expense: 0 },
    ]);
  });

  test("groupent par semaine du lundi au dimanche, limitée à la période", () => {
    // Le 1er mars 2026 est un dimanche.
    const { granularity, buckets } = buildFlowBuckets(
      [move("2026-03-01", -100), move("2026-03-02", -200), move("2026-03-08", -300)],
      { from: "2026-03-01", to: "2026-04-20" },
    );

    expect(granularity).toBe("week");
    expect(buckets.slice(0, 2)).toEqual([
      { from: "2026-03-01", to: "2026-03-01", income: 0, expense: 100 },
      { from: "2026-03-02", to: "2026-03-08", income: 0, expense: 500 },
    ]);
    expect(buckets.at(-1)).toMatchObject({ from: "2026-04-20", to: "2026-04-20" });
  });

  test("groupent par mois, et ignorent virements et dates hors période", () => {
    const { granularity, buckets } = buildFlowBuckets(
      [
        move("2025-12-31", -1),
        move("2026-01-15", 1000),
        move("2026-01-16", -700, null, "a", "TRANSFER"),
        move("2026-07-02", -30),
      ],
      { from: "2026-01-10", to: "2026-07-31" },
    );

    expect(granularity).toBe("month");
    expect(buckets).toHaveLength(7);
    expect(buckets[0]).toEqual({ from: "2026-01-10", to: "2026-01-31", income: 1000, expense: 0 });
    expect(buckets[6]).toEqual({ from: "2026-07-01", to: "2026-07-31", income: 0, expense: 30 });
  });
});

describe("géométrie des graphiques", () => {
  test("laisse de l'air autour d'une courbe, même constante", () => {
    expect(curveDomain(1000, 2000)).toEqual({ low: 800, high: 2200 });
    expect(curveDomain(500_000, 500_000)).toEqual({ low: 475_000, high: 525_000 });
    expect(curveDomain(0, 0)).toEqual({ low: -10_000, high: 10_000 });
    expect(barDomain(1000)).toEqual({ low: 0, high: 1180 });
  });

  test("place les valeurs dans la zone", () => {
    expect(toTopPercent(100, { low: 0, high: 100 })).toBe(0);
    expect(toTopPercent(0, { low: 0, high: 100 })).toBe(100);
    expect(toTopPercent(0, { low: -100, high: 100 })).toBe(50);
    expect(toLeftPercent(0, 1)).toBe(50);
    expect(toLeftPercent(2, 5)).toBe(50);
    expect(clampIndex(-3, 10)).toBe(0);
    expect(clampIndex(12, 10)).toBe(9);
    expect(clampIndex(4, 10)).toBe(4);
  });

  const unit = { low: 0, high: 100 };

  /** Morceaux d'un tracé : le point de départ puis chaque courbe de Bézier. */
  const beziers = (path: string) => {
    const [, start, rest] = /^M([^C]+)(.*)$/.exec(path)!;
    let from = start!.split(" ").map(Number) as [number, number];
    return rest!
      .split("C")
      .filter(Boolean)
      .map((command) => {
        const [x1, y1, x2, y2, x, y] = command.split(" ").map(Number) as number[];
        const curve = { from, first: [x1!, y1!], second: [x2!, y2!], to: [x!, y!] as const };
        from = [x!, y!];
        return curve;
      });
  };

  test("lisse la courbe en la faisant passer par chaque jour", () => {
    const curves = beziers(linePath([0, 50, 100], unit));

    expect(curves.map((curve) => curve.to)).toEqual([
      [50, 50],
      [100, 0],
    ]);
    expect(curves[0]!.from).toEqual([0, 100]);
  });

  test.each([
    ["un bond isolé", [10, 10, 90, 90, 90]],
    ["des sommets et des creux", [20, 80, 15, 95, 40, 41, 5]],
    ["une montée de plus en plus raide", [0, 1, 2, 4, 100]],
    ["une chute après un palier", [70, 70, 70, 2, 3, 3]],
  ])("sans jamais inventer de solde au-delà de deux jours voisins : %s", (_case, values) => {
    for (const { from, first, second, to } of beziers(linePath(values, unit))) {
      const low = Math.min(from[1], to[1]) - 0.002;
      const high = Math.max(from[1], to[1]) + 0.002;
      for (let step = 0; step <= 50; step += 1) {
        const t = step / 50;
        const u = 1 - t;
        const y =
          u ** 3 * from[1] +
          3 * u * u * t * first[1]! +
          3 * u * t * t * second[1]! +
          t ** 3 * to[1];
        expect(y).toBeGreaterThanOrEqual(low);
        expect(y).toBeLessThanOrEqual(high);
      }
    }
  });

  test("garde les paliers plats", () => {
    for (const { from, first, second, to } of beziers(linePath([40, 40, 40], unit))) {
      expect([from[1], first[1], second[1], to[1]]).toEqual([60, 60, 60, 60]);
    }
  });

  test("interrompt la courbe aux valeurs absentes, sans perdre un point isolé", () => {
    expect(curveSegments([null, 0, 100, null, 50], unit).map((segment) => segment.length)).toEqual(
      [2, 1],
    );
    expect(linePath([100, null, 0], unit)).toBe("M0 0h0M100 100h0");
    expect(linePath([50], unit)).toBe("M50 50h0");
    expect(linePath([null, null], unit)).toBe("");
  });

  test("ferme sous la courbe la surface du dégradé", () => {
    const path = areaPath([null, 0, 100, null, 50], unit);

    expect(path).toBe(`${linePath([null, 0, 100, null, null], unit)}L50 100L25 100Z`);
    expect(areaPath([50], unit)).toBe("");
  });

  test("place les points d'un anneau depuis le haut, dans le sens horaire", () => {
    expect(donutPoint(0, 40)).toEqual({ x: 60, y: 10 });
    expect(donutPoint(0.25, 40)).toEqual({ x: 100, y: 50 });
  });

  test("trace le contour et le secteur d'une part", () => {
    expect(donutRim(0, 0.25)).toBe("M60 10A40 40 0 0 1 100 50");
    expect(donutSector(0, 0.25)).toBe(
      "M60 10A40 40 0 0 1 100 50L84 50A24 24 0 0 0 60 26Z",
    );
    // Plus d'un demi-tour : le grand arc est demandé.
    expect(donutRim(0, 0.75)).toContain("A40 40 0 1 1");
    expect(donutSector(0, 0.75)).toContain("A24 24 0 1 0");
  });

  test("dessine l'anneau entier quand une seule part l'occupe", () => {
    expect(donutRim(0, 1)).toBe("M60 10A40 40 0 1 1 60 90A40 40 0 1 1 60 10");
    expect(donutSector(0, 1)).toBe(
      `${donutRim(0, 1)}ZM60 26A24 24 0 1 0 60 74A24 24 0 1 0 60 26Z`,
    );
    expect(donutSpans([7])).toEqual([{ start: 0, end: 1, middle: 0.5 }]);
  });

  test("sépare les parts voisines, sans faire disparaître les plus petites", () => {
    const [large, tiny] = donutSpans([999, 1]);

    expect(large).toEqual({ start: 0.004, end: 0.995, middle: 0.4995 });
    // Les deux tiers de sa largeur restent dessinés.
    expect(tiny!.end - tiny!.start).toBeCloseTo((0.001 * 2) / 3);
    expect(tiny!.middle).toBeCloseTo(0.9995);
  });
});

describe("formats du tableau de bord", () => {
  test("signent les montants", () => {
    expect(plain(formatSignedCents(1250))).toBe("+12,50 €");
    expect(plain(formatSignedCents(-1250))).toBe("-12,50 €");
    expect(plain(formatSignedCents(0))).toBe("0,00 €");
  });

  test("écrivent les pourcentages et les jours en français", () => {
    expect(plain(formatPercent(24.5))).toBe("24,5 %");
    expect(plain(formatPercentChange(-8.2))).toBe("-8 %");
    expect(plain(formatPercentChange(12.6))).toBe("+13 %");
    expect(plain(formatPercentChange(0.2))).toBe("0 %");
    expect(formatShortDay("2026-11-12")).toBe("12 nov.");
    expect(formatShortMonth("2026-11-12")).toBe("nov. 2026");
    expect(formatMonthName("2026-12-01")).toBe("décembre");
  });
});

describe("courbe de chaque compte", () => {
  const period = { from: "2026-11-01", to: "2026-11-03" };

  test("donne le solde de chaque compte seul, sans rien avant son départ", () => {
    const accounts = [
      account("a", { initialBalance: 1000 }),
      account("b", { initialBalance: 500, startDay: "2026-11-02" }),
    ];
    const movements = [move("2026-11-02", -200, null, "a"), move("2026-11-03", 100, null, "b")];

    const curves = buildAccountCurves(accounts, movements, period);

    expect(curves.map(({ accountId }) => accountId)).toEqual(["a", "b"]);
    expect(curves[0]!.points.map(({ balance }) => balance)).toEqual([1000, 800, 800]);
    expect(curves[1]!.points.map(({ balance }) => balance)).toEqual([null, 500, 600]);
  });

  test("attribue des couleurs qui se répètent au-delà de la palette", () => {
    expect(accountColor(0)).toBe(ACCOUNT_CURVE_COLORS[0]);
    expect(accountColor(ACCOUNT_CURVE_COLORS.length)).toBe(ACCOUNT_CURVE_COLORS[0]);
    expect(accountColor(1)).not.toBe(accountColor(0));
  });
});

describe("réglages mémorisés du tableau de bord", () => {
  const today = "2026-12-01";
  const saved = (change: Record<string, unknown>) => JSON.stringify(change);

  test("sans rien d'enregistré, reprend les réglages par défaut", () => {
    expect(parseSettings(null, today)).toEqual(defaultSettings(today));
    expect(defaultSettings(today)).toMatchObject({ preset: "30d", scope: "all", splitByAccount: false });
  });

  test("relit des réglages complets", () => {
    const settings = {
      preset: "custom",
      custom: { from: "2026-10-01", to: "2026-10-31" },
      scope: "PRO",
      excludedAccounts: ["a", "b"],
      excludedTags: ["t1", "uncategorized"],
      splitByAccount: true,
    };

    expect(parseSettings(saved(settings), today)).toEqual(settings);
  });

  test("ignore un texte illisible ou qui n'est pas un objet", () => {
    for (const raw of ["pas du json", "[1]", "null", "12", ""]) {
      expect(parseSettings(raw, today)).toEqual(defaultSettings(today));
    }
  });

  test("remplace seulement les champs invalides", () => {
    const settings = parseSettings(
      saved({
        preset: "2y",
        custom: "dates",
        scope: "AUTRE",
        excludedAccounts: ["a", "a", "", 3, "x".repeat(65)],
        excludedTags: "t1",
        splitByAccount: "oui",
      }),
      today,
    );

    expect(settings).toEqual({ ...defaultSettings(today), excludedAccounts: ["a"] });
  });

  test("garde un préréglage valide même si les dates sont mauvaises", () => {
    expect(parseSettings(saved({ preset: "7d", custom: { from: 1, to: 2 } }), today).preset).toBe("7d");
    expect(parseSettings(saved({ preset: "7d", custom: null }), today).preset).toBe("7d");
  });

  test("abandonne des dates personnalisées devenues invalides, et leur préréglage", () => {
    const future = { from: "2026-11-01", to: "2027-01-01" };
    const settings = parseSettings(saved({ preset: "custom", custom: future, scope: "PRO" }), today);

    expect(settings.preset).toBe("30d");
    expect(settings.custom).toEqual(defaultSettings(today).custom);
    expect(settings.scope).toBe("PRO");
  });

  test("borne la taille des listes relues", () => {
    const many = Array.from({ length: 800 }, (_, index) => `id${index}`);

    expect(parseSettings(saved({ excludedAccounts: many }), today).excludedAccounts).toHaveLength(500);
  });
});
