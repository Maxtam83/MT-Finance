// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import AdminPage from "@/app/(app)/admin/page";
import AccountHistoryPage from "@/app/(app)/comptes/[accountId]/page";
import AccountsPage from "@/app/(app)/comptes/page";
import ImportPage from "@/app/(app)/import/page";
import InvestmentsPage from "@/app/(app)/investissements/page";
import AppLayout from "@/app/(app)/layout";
import DashboardPage from "@/app/(app)/page";
import SettingsPage from "@/app/(app)/parametres/page";
import RulesAndTagsPage from "@/app/(app)/regles-tags/page";
import LoginPage from "@/app/(auth)/login/page";
import RootLayout, { viewport } from "@/app/layout";
import { SplashScreen } from "@/components/organisms/splash-screen";
import { AppShell } from "@/components/templates/app-shell";
import { AuthTemplate } from "@/components/templates/auth-template";
import { PageTemplate } from "@/components/templates/page-template";
import { setTestEnv } from "../helpers/env";
import { NotFoundSignal, RedirectSignal } from "../helpers/next";

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  requireAdmin: vi.fn(),
  getAuthSession: vi.fn(),
  listAccountSummaries: vi.fn(),
  listReceivedRequests: vi.fn(),
  countReceivedRequests: vi.fn(),
  listTags: vi.fn(),
  listRules: vi.fn(),
  listRuleAccounts: vi.fn(),
  listImportAccounts: vi.fn(),
  listPasskeys: vi.fn(),
  countOtherSessions: vi.fn(),
  listEntryAccounts: vi.fn(),
  getAccountOverview: vi.fn(),
  listHistory: vi.fn(),
  getDashboardData: vi.fn(),
  allowedEmails: vi.fn(),
  users: vi.fn(),
  nonce: { current: null as string | null },
}));

vi.mock("next/font/google", () => ({ Inter: () => ({ variable: "police-inter" }) }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(mocks.nonce.current ? { "x-nonce": mocks.nonce.current } : {}),
}));
vi.mock("next/navigation", async () => {
  // Import différé : `vi.mock` est exécuté avant les imports du fichier.
  const helpers = await import("../helpers/next");
  return {
    ...helpers.nextNavigationMock,
    usePathname: () => "/",
    useRouter: () => ({ refresh: vi.fn() }),
  };
});
vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "dark", setTheme: vi.fn() }),
  ThemeProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/lib/auth/client", () => ({ authClient: {} }));
vi.mock("@/lib/auth/guards", () => ({
  requireAuth: mocks.requireAuth,
  requireAdmin: mocks.requireAdmin,
  getAuthSession: mocks.getAuthSession,
}));
vi.mock("@/lib/joint-accounts/queries", () => ({
  listAccountSummaries: mocks.listAccountSummaries,
  listReceivedRequests: mocks.listReceivedRequests,
  countReceivedRequests: mocks.countReceivedRequests,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    allowedEmail: { findMany: mocks.allowedEmails },
    user: { findMany: mocks.users },
  },
}));
vi.mock("@/lib/auth/passkeys", () => ({ listPasskeys: mocks.listPasskeys }));
vi.mock("@/lib/auth/sessions", () => ({ countOtherSessions: mocks.countOtherSessions }));
vi.mock("@/actions/sessions", () => ({ disconnectOtherSessions: vi.fn() }));
vi.mock("@/actions/passkeys", () => ({ removePasskey: vi.fn(), renamePasskey: vi.fn() }));
vi.mock("@/actions/admin", () => ({ addAllowedEmail: vi.fn(), removeAllowedEmail: vi.fn() }));
vi.mock("@/actions/joint-accounts", () => ({ requestJointAccount: vi.fn() }));
vi.mock("@/actions/accounts", () => ({}));
vi.mock("@/actions/tags", () => ({}));
vi.mock("@/actions/rules", () => ({ moveRuleTo: vi.fn() }));
vi.mock("@/lib/rules/queries", () => ({
  listRules: mocks.listRules,
  listRuleAccounts: mocks.listRuleAccounts,
}));
vi.mock("@/lib/tags/queries", () => ({ listTags: mocks.listTags }));
vi.mock("@/actions/import", () => ({}));
vi.mock("@/lib/import/queries", () => ({ listImportAccounts: mocks.listImportAccounts }));
vi.mock("@/actions/transactions", () => ({}));
vi.mock("@/actions/dashboard", () => ({}));
vi.mock("@/lib/dashboard/queries", () => ({ getDashboardData: mocks.getDashboardData }));
vi.mock("@/lib/transactions/queries", () => ({
  listEntryAccounts: mocks.listEntryAccounts,
  getAccountOverview: mocks.getAccountOverview,
  listHistory: mocks.listHistory,
}));

const session = { user: { id: "u1", email: "a@x.fr", name: null, role: "USER" as const } };

beforeEach(() => {
  setTestEnv();
  for (const mock of Object.values(mocks)) {
    if (typeof mock === "function") mock.mockReset();
  }
  mocks.nonce.current = null;
  mocks.requireAuth.mockResolvedValue(session);
  mocks.requireAdmin.mockResolvedValue(session);
  mocks.getAuthSession.mockResolvedValue(null);
  mocks.listAccountSummaries.mockResolvedValue([]);
  mocks.listReceivedRequests.mockResolvedValue([]);
  mocks.countReceivedRequests.mockResolvedValue(0);
  mocks.listTags.mockResolvedValue([]);
  mocks.listEntryAccounts.mockResolvedValue([]);
  mocks.listHistory.mockResolvedValue({ rows: [], hasMore: false });
  mocks.getDashboardData.mockResolvedValue({ accounts: [], tags: [], movements: [] });
  mocks.listRules.mockResolvedValue([]);
  mocks.listRuleAccounts.mockResolvedValue([]);
  mocks.listImportAccounts.mockResolvedValue([]);
  mocks.listPasskeys.mockResolvedValue([]);
  mocks.countOtherSessions.mockResolvedValue(0);
  mocks.allowedEmails.mockResolvedValue([{ id: "w1", email: "b@x.fr" }]);
  mocks.users.mockResolvedValue([{ email: "admin@mt-finance.test" }]);
});

describe("gabarits", () => {
  test("structurent les pages protégées, publiques et leur en-tête", () => {
    render(
      <>
        <AppShell
          isAdmin={false}
          email="a@x.fr"
          pendingRequestCount={0}
          entry={{ accounts: [], today: "2026-03-10" }}
        >
          <PageTemplate title="Titre" description="Intro">
            contenu
          </PageTemplate>
        </AppShell>
        <AuthTemplate>formulaire</AuthTemplate>
      </>,
    );

    expect(screen.getByRole("heading", { name: "Titre" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "MT Finance" })).toBeInTheDocument();
    expect(screen.getByText("formulaire")).toBeInTheDocument();
  });

  test("remplacent le « MT » du titre de connexion par le logo", () => {
    const { container } = render(<AuthTemplate>formulaire</AuthTemplate>);

    const title = screen.getByRole("heading", { level: 1, name: "MT Finance" });
    const logos = container.querySelectorAll<SVGElement>("[data-slot='brand-mark']");

    // Un seul logo, placé dans le titre : aucun autre au-dessus.
    expect(logos).toHaveLength(1);
    expect(title).toContainElement(logos[0] ?? null);
    // « MT » n'est plus écrit à l'écran : seuls les lecteurs d'écran le reçoivent.
    expect(screen.getByText("MT Finance")).toHaveClass("sr-only");
    expect(screen.getByText("Finance")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByText("MT")).not.toBeInTheDocument();
  });
});

/** Page des règles et des tags, ouverte sans onglet choisi. */
const RulesPage = () => RulesAndTagsPage({ searchParams: Promise.resolve({}) });

describe("onglets des règles et des tags", () => {
  /** Ouvre la page avec la valeur d'onglet donnée dans l'adresse. */
  const open = async (onglet?: string | string[]) =>
    render(await RulesAndTagsPage({ searchParams: Promise.resolve({ onglet }) }));

  test.each([undefined, "tags", "inconnu", ["regles", "regles"]])(
    "affiche les tags de la seule personne connectée pour « %s »",
    async (onglet) => {
      await open(onglet);

      expect(screen.getByRole("link", { name: "Tags" })).toHaveAttribute("aria-current", "page");
      expect(mocks.listTags).toHaveBeenCalledWith("u1");
    },
  );

  test("affiche l'onglet des règles avec les seules données de la personne", async () => {
    await open("regles");

    expect(screen.getByRole("link", { name: "Règles" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Nouvelle règle" })).toBeInTheDocument();
    for (const read of [mocks.listRules, mocks.listTags, mocks.listRuleAccounts]) {
      expect(read).toHaveBeenCalledWith("u1");
    }
  });

  test("ne lit rien quand la session est refusée", async () => {
    mocks.requireAuth.mockRejectedValue(new RedirectSignal("/login"));

    await expect(open("regles")).rejects.toBeInstanceOf(RedirectSignal);
    expect(mocks.listRules).not.toHaveBeenCalled();
    expect(mocks.listTags).not.toHaveBeenCalled();
  });
});

describe("page d'import", () => {
  test("propose de choisir un compte et un fichier", async () => {
    mocks.listImportAccounts.mockResolvedValue([
      { id: "a1", name: "Courant", type: "CHECKING", currency: "EUR", isShared: false },
    ]);

    render(await ImportPage());

    expect(mocks.listImportAccounts).toHaveBeenCalledWith("u1");
    expect(screen.getByLabelText("Compte qui reçoit le relevé")).toBeInTheDocument();
  });

  test("renvoie vers les comptes quand aucun ne peut recevoir de relevé", async () => {
    render(await ImportPage());

    expect(screen.getByText(/Aucun compte courant, professionnel/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Gérer mes comptes" })).toHaveAttribute(
      "href",
      "/comptes",
    );
  });
});

describe("pages protégées", () => {
  test.each([
    ["Comptes", AccountsPage],
    ["Règles & Tags", RulesPage],
    ["Import", ImportPage],
    ["Investissements", InvestmentsPage],
    ["Dashboard", DashboardPage],
    ["Paramètres", SettingsPage],
  ])("« %s » exige une session avant de s'afficher", async (title, Page) => {
    render(await Page());

    expect(mocks.requireAuth).toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  });

  test.each([
    AccountsPage,
    RulesPage,
    ImportPage,
    InvestmentsPage,
    DashboardPage,
    SettingsPage,
    AppLayout,
  ])(
    "n'affichent rien quand la session est refusée",
    async (Page) => {
      mocks.requireAuth.mockRejectedValue(new RedirectSignal("/login"));

      await expect(Page({ children: null })).rejects.toBeInstanceOf(RedirectSignal);
      expect(mocks.listAccountSummaries).not.toHaveBeenCalled();
      expect(mocks.listPasskeys).not.toHaveBeenCalled();
      expect(mocks.countOtherSessions).not.toHaveBeenCalled();
      expect(mocks.getDashboardData).not.toHaveBeenCalled();
    },
  );

  test("signale dans la navigation les demandes de la personne connectée", async () => {
    mocks.countReceivedRequests.mockResolvedValue(3);

    render(await AppLayout({ children: "contenu" }));

    expect(mocks.countReceivedRequests).toHaveBeenCalledWith("a@x.fr");
    expect(
      screen.getAllByRole("link", { name: "Comptes, 3 demandes en attente" }),
    ).toHaveLength(2);
  });

  test("lit les comptes et demandes de la seule personne connectée", async () => {
    await AccountsPage();

    expect(mocks.listReceivedRequests).toHaveBeenCalledWith("a@x.fr");
    expect(mocks.listAccountSummaries).toHaveBeenCalledWith("u1");
  });

  test("calcule le tableau de bord avec les seules données de la personne connectée", async () => {
    mocks.getDashboardData.mockResolvedValue({
      accounts: [
        {
          id: "a1",
          name: "Courant",
          type: "CHECKING",
          scope: "PERSONAL",
          isShared: false,
          initialBalance: 12_300,
          startDay: "2026-01-01",
        },
      ],
      tags: [],
      movements: [],
    });

    render(await DashboardPage());

    expect(mocks.getDashboardData).toHaveBeenCalledWith("u1");
    expect(screen.getByRole("group", { name: "Solde actuel cumulé" })).toHaveTextContent("123,00");
  });

  test("signale sur l'accueil les demandes en attente", async () => {
    mocks.countReceivedRequests.mockResolvedValue(1);

    render(await DashboardPage());

    expect(screen.getByRole("alert")).toHaveTextContent("attend votre validation");
  });

  test("ne montre plus ni la session ni les passkeys sur l'accueil", async () => {
    render(await DashboardPage());

    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    expect(screen.queryByText("a@x.fr")).not.toBeInTheDocument();
    expect(mocks.listPasskeys).not.toHaveBeenCalled();
  });

  test("regroupe dans les paramètres le compte, réservé au mobile, et ses seules passkeys", async () => {
    mocks.listPasskeys.mockResolvedValue(
      ["p1", "p2"].map((id) => ({ id, name: id, provider: null, createdAt: null, backedUp: false })),
    );

    render(await SettingsPage());

    expect(mocks.listPasskeys).toHaveBeenCalledWith("u1");
    expect(mocks.countOtherSessions).toHaveBeenCalledWith("u1");
    expect(screen.getByRole("heading", { name: "Sessions" })).toBeInTheDocument();
    expect(screen.getByText("Passkeys enregistrées : 2.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ajouter une passkey" })).toBeInTheDocument();
    const account = screen.getByRole("heading", { name: "Compte" }).closest("[data-slot='card']");
    expect(account).toHaveClass("md:hidden");
    expect(account).toHaveTextContent("a@x.frUSER");
  });

  test.each([
    ["ADMIN" as const, 2],
    ["USER" as const, 0],
  ])("adapte la navigation au rôle %s", async (role, adminLinks) => {
    mocks.requireAuth.mockResolvedValue({ user: { ...session.user, role } });

    render(await AppLayout({ children: "contenu" }));

    expect(screen.queryAllByRole("link", { name: "Administration" })).toHaveLength(adminLinks);
  });
});

describe("administration", () => {
  test("liste l'administrateur puis les adresses, avec leur état", async () => {
    render(await AdminPage());

    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringContaining("admin@mt-finance.testAdministrateurInscrit"),
      expect.stringContaining("b@x.frEn attente"),
    ]);
  });

  test("ne propose plus aucune liaison de compte", async () => {
    render(await AdminPage());

    expect(screen.queryByText(/compte joint/i)).not.toBeInTheDocument();
  });

  test("ne lit rien si la personne n'est pas administratrice", async () => {
    mocks.requireAdmin.mockRejectedValue(new RedirectSignal("/"));

    await expect(AdminPage()).rejects.toEqual(new RedirectSignal("/"));
    expect(mocks.allowedEmails).not.toHaveBeenCalled();
  });
});

describe("page de connexion", () => {
  /** Affiche la page avec les paramètres d'URL donnés. */
  const renderLogin = async (searchParams: { error?: string | string[] } = {}) =>
    render(await LoginPage({ searchParams: Promise.resolve(searchParams) }));

  test("renvoie à l'accueil une personne déjà connectée", async () => {
    mocks.getAuthSession.mockResolvedValue(session);

    await expect(renderLogin()).rejects.toEqual(new RedirectSignal("/"));
  });

  test.each([["EMAIL_NOT_ALLOWED"], [["EMAIL_NOT_ALLOWED", "autre"]]])(
    "affiche le refus passé dans l'URL (%o)",
    async (error) => {
      await renderLogin({ error });

      expect(screen.getByRole("alert")).toHaveTextContent("liste blanche");
    },
  );

  test("n'affiche aucune erreur par défaut", async () => {
    await renderLogin();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuer avec GitHub" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continuer avec Google" })).not.toBeInTheDocument();
  });

  test("ne propose que Google quand lui seul est configuré", async () => {
    vi.resetModules();
    setTestEnv({
      GITHUB_CLIENT_ID: "",
      GITHUB_CLIENT_SECRET: "",
      GOOGLE_CLIENT_ID: "g",
      GOOGLE_CLIENT_SECRET: "s",
    });
    const { default: FreshLoginPage } = await import("@/app/(auth)/login/page");

    render(await FreshLoginPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continuer avec GitHub" })).not.toBeInTheDocument();
  });
});

describe("mise en page racine", () => {
  test.each([["jeton-de-test"], [null]])(
    "transmet au thème le jeton de la CSP (%s)",
    async (nonce) => {
      mocks.nonce.current = nonce;

      const tree = (await RootLayout({ children: "contenu" })) as ReactElement<{
        children: ReactElement<{ children: ReactElement<{ nonce?: string }> }>;
      }>;

      expect(tree.props.children.props.children.props.nonce).toBe(nonce ?? undefined);
    },
  );

  test("joue l'animation d'ouverture avant le contenu", async () => {
    const tree = (await RootLayout({ children: "contenu" })) as ReactElement<{
      children: ReactElement<{ children: ReactElement<{ children: [ReactElement, ReactNode] }> }>;
    }>;

    const [splash, content] = tree.props.children.props.children.props.children;
    expect(splash.type).toBe(SplashScreen);
    expect(content).toBe("contenu");
  });

  test("déclare la langue, la police et les couleurs du thème", async () => {
    const tree = await RootLayout({ children: "contenu" });

    expect(isValidElement(tree)).toBe(true);
    const html = tree as ReactElement<{ lang: string; className: string }>;
    expect(html.props).toMatchObject({ lang: "fr", className: "police-inter" });
    expect(viewport.themeColor).toEqual([
      { media: "(prefers-color-scheme: light)", color: "#f5f8fc" },
      { media: "(prefers-color-scheme: dark)", color: "#06090d" },
    ]);
  });
});

describe("historique d'un compte", () => {
  const overview = {
    id: "c1",
    name: "Courant",
    type: "CHECKING",
    isActive: true,
    balance: -1250,
    initialBalance: 0,
    initialBalanceDate: new Date("2026-01-01T00:00:00Z"),
    pendingCount: 2,
    tagChoices: [],
    usedTags: [],
  };

  beforeEach(() => {
    mocks.listAccountSummaries.mockResolvedValue([
      { id: "c1", scope: "PRO", isOwner: true, joint: null, pendingRequest: null },
    ]);
  });

  /** Rend la page du compte désigné par l'adresse. */
  const renderAccount = async (accountId = "c1") =>
    render(await AccountHistoryPage({ params: Promise.resolve({ accountId }) }));

  test("affiche le solde, les saisies en attente et propose une saisie", async () => {
    mocks.getAccountOverview.mockResolvedValue(overview);

    await renderAccount();

    expect(screen.getByRole("heading", { level: 1, name: "Courant" })).toBeInTheDocument();
    expect(screen.getByText("Compte courant · Périmètre professionnel")).toBeInTheDocument();
    expect(screen.getByText(/-12,50/)).toHaveClass("text-destructive");
    expect(screen.getByText(/2\sopérations en attente de relevé/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nouvelle opération" })).toBeInTheDocument();
    expect(mocks.getAccountOverview).toHaveBeenCalledWith("u1", "c1");
    expect(mocks.listHistory).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ accountId: "c1", status: "all", search: "", limit: 50 }),
    );
  });

  test("consulte seulement un compte archivé", async () => {
    mocks.getAccountOverview.mockResolvedValue({
      ...overview,
      isActive: false,
      balance: 100,
      pendingCount: 0,
    });

    await renderAccount();

    expect(screen.getByText(/Ce compte est archivé/)).toBeInTheDocument();
    expect(screen.getByText("Aucune opération en attente de relevé.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nouvelle opération" })).not.toBeInTheDocument();
  });

  test.each([
    ["un identifiant mal formé", "../x", overview, { rows: [], hasMore: false }],
    ["un compte inaccessible", "c1", null, { rows: [], hasMore: false }],
    ["un accès retiré pendant la lecture", "c1", overview, null],
  ])("répond « introuvable » pour %s", async (_case, accountId, account, history) => {
    mocks.getAccountOverview.mockResolvedValue(account);
    mocks.listHistory.mockResolvedValue(history);

    await expect(renderAccount(accountId)).rejects.toBeInstanceOf(NotFoundSignal);
  });

  test("répond « introuvable » si le compte quitte la liste pendant la lecture", async () => {
    mocks.getAccountOverview.mockResolvedValue(overview);
    mocks.listAccountSummaries.mockResolvedValue([]);

    await expect(renderAccount()).rejects.toBeInstanceOf(NotFoundSignal);
  });

  test("exige une session", async () => {
    mocks.requireAuth.mockRejectedValue(new RedirectSignal("/login"));

    await expect(renderAccount()).rejects.toEqual(new RedirectSignal("/login"));
    expect(mocks.getAccountOverview).not.toHaveBeenCalled();
  });
});
