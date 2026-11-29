import { mockGitHub, signInWithGitHub } from "./github";

export interface Person {
  id: string;
  email: string;
  cookie: string;
}

type Auth = Parameters<typeof signInWithGitHub>[0];

interface PeopleClient {
  allowedEmail: { createMany: (args: { data: { email: string; addedBy: string }[] }) => unknown };
  user: {
    findUniqueOrThrow: (args: { where: { email: string } }) => Promise<{ id: string; email: string }>;
  };
}

/** Autorise puis connecte alice et mallory, deux personnes distinctes. */
export async function createPeople(
  auth: Auth,
  prisma: PeopleClient,
): Promise<Record<"alice" | "mallory", Person>> {
  mockGitHub();
  await prisma.allowedEmail.createMany({
    data: [
      { email: "alice@mt-finance.test", addedBy: "test" },
      { email: "mallory@mt-finance.test", addedBy: "test" },
    ],
  });

  const people = {} as Record<"alice" | "mallory", Person>;
  for (const name of ["alice", "mallory"] as const) {
    const { cookie } = await signInWithGitHub(auth, name);
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: `${name}@mt-finance.test` },
    });
    people[name] = { id: user.id, email: user.email, cookie };
  }
  return people;
}
