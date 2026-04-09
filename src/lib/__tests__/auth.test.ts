// @vitest-environment node
import { test, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mockCookieStore = { get: vi.fn(), set: vi.fn(), delete: vi.fn() };
vi.mock("next/headers", () => ({
  cookies: vi.fn(() => Promise.resolve(mockCookieStore)),
}));

import { createSession, getSession } from "@/lib/auth";

beforeEach(() => vi.clearAllMocks());

// helpers
const getSetArgs = () => mockCookieStore.set.mock.calls[0] as [string, string, Record<string, unknown>];

async function sessionToken() {
  let token = "";
  mockCookieStore.set.mockImplementationOnce((_: string, t: string) => { token = t; });
  await createSession("user-42", "test@example.com");
  return token;
}

// --- createSession ---

test("createSession sets httpOnly auth-token cookie", async () => {
  await createSession("user-1", "user@example.com");
  const [name, , opts] = getSetArgs();
  expect(name).toBe("auth-token");
  expect(opts.httpOnly).toBe(true);
  expect(opts.path).toBe("/");
});

test("createSession sets a valid JWT (3-part structure)", async () => {
  await createSession("user-1", "user@example.com");
  const [, token] = getSetArgs();
  expect(token.split(".")).toHaveLength(3);
});

test("createSession sets cookie expiry ~7 days from now", async () => {
  const before = Date.now();
  await createSession("user-1", "user@example.com");
  const [, , opts] = getSetArgs();
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  expect((opts.expires as Date).getTime()).toBeGreaterThanOrEqual(before + sevenDays - 1000);
  expect((opts.expires as Date).getTime()).toBeLessThanOrEqual(Date.now() + sevenDays + 1000);
});

// --- getSession ---

test("getSession returns null when no cookie is present", async () => {
  mockCookieStore.get.mockReturnValue(undefined);
  expect(await getSession()).toBeNull();
});

test("getSession returns null for an invalid token", async () => {
  mockCookieStore.get.mockReturnValue({ value: "invalid.jwt.token" });
  expect(await getSession()).toBeNull();
});

test("getSession returns payload for a valid token", async () => {
  mockCookieStore.get.mockReturnValue({ value: await sessionToken() });
  const session = await getSession();
  expect(session?.userId).toBe("user-42");
  expect(session?.email).toBe("test@example.com");
});
