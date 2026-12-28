import type { AddressInfo } from "node:net";
import { randomBytes } from "node:crypto";

/*
 * The tests write to the database, so they only run against one that is
 * clearly meant for it. They never fall back to DATABASE_URL.
 */
const url = process.env.TEST_DATABASE_URL;

if (!url || !new URL(url).pathname.toLowerCase().includes("test")) {
  throw new Error(
    'Set TEST_DATABASE_URL to a throwaway database with "test" in its name'
  );
}

process.env.DATABASE_URL = url;
process.env.JWT_SECRET = "only-for-automated-tests-0123456789abcdef";
process.env.NODE_ENV = "test";

export const PASSWORD = "Passw0rd-test";

/** Makes names unique, so that the suite can run again on the same database. */
export const unique = (prefix: string) =>
  `${prefix}${randomBytes(4).toString("hex")}`;

export const startApi = async () => {
  const { default: app } = await import("../src/app");
  const { prisma } = await import("../src/config/database");
  const { hashPassword } = await import("../src/utils/password");

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;

  const call = async (
    method: string,
    path: string,
    token?: string,
    body?: unknown
  ) => {
    const response = await fetch(`http://127.0.0.1:${port}/api${path}`, {
      method,
      headers: {
        ...(body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body:
        typeof body === "string" || body === undefined
          ? (body as string | undefined)
          : JSON.stringify(body)
    });

    return { status: response.status, body: (await response.json()) as any };
  };

  const login = async (username: string, password = PASSWORD) =>
    call("POST", "/auth/login", undefined, { username, password });

  const createUser = async (role: "ADMIN" | "RETAILER") => {
    const user = await prisma.user.create({
      data: {
        name: `Test ${role}`,
        username: unique(role.toLowerCase()),
        passwordHash: await hashPassword(PASSWORD),
        role
      }
    });
    const { body } = await login(user.username);

    return {
      id: user.id,
      username: user.username,
      token: body.data.accessToken as string
    };
  };

  const stop = async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  };

  return { call, login, createUser, prisma, stop };
};
