import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * The cache rules only exist in a production build, so this builds and starts
 * the real site. The database is an in-memory Postgres that can be made to
 * refuse connections, like Neon does once its monthly allowance is used up.
 */
const ROOT = path.resolve(import.meta.dirname, "..");
const NEXT = path.join(ROOT, "node_modules/next/dist/bin/next");
const PRISMA = path.join(ROOT, "node_modules/prisma/build/index.js");
const DB_PORT = 54329;
const SITE = "http://localhost:34329";
const API_KEY = "e2e-only";
const env = {
  ...process.env,
  // Set here, so a real DATABASE_URL in the shell or an .env file is never used.
  DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${DB_PORT}/postgres?sslmode=disable`,
  PUBLISH_API_KEY: API_KEY,
  INDEXNOW_KEY: "",
  NODE_ENV: "production" as const,
};

let db: PGlite;
let dbServer: PGLiteSocketServer | null = null;
let site: ChildProcess;
let messages = 0;

async function databaseUp() {
  dbServer = new PGLiteSocketServer({ db, port: DB_PORT, host: "127.0.0.1", maxConnections: 100 });
  await dbServer.start();
}
async function databaseDown() {
  await dbServer?.stop();
  dbServer = null;
}

function run(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, env });
    let log = "";
    child.stdout.on("data", (d) => (log += d));
    child.stderr.on("data", (d) => (log += d));
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(log.slice(-4000)))));
  });
}

async function read(url: string) {
  const res = await fetch(SITE + url, { redirect: "manual" });
  return { status: res.status, body: await res.text() };
}

const article = (videoId: string, title: string, tags: string[]) => ({
  videoId,
  title,
  tags,
  hook: `${title} hook`,
  seoDesc: `${title} description`,
  heroImage: "",
  intro: `${title} intro`,
  sections: [{ heading: "Setup", body: "Body" }],
  conclusion: "End",
  keywords: [],
});

async function publish(body: ReturnType<typeof article>): Promise<string> {
  const res = await fetch(`${SITE}/api/posts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-Key": API_KEY },
    body: JSON.stringify(body),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { slug: string }).slug;
}

/** Waits until the site has sent the database nothing for two seconds. */
async function databaseQuiet() {
  let last = -1;
  while (last !== messages) {
    last = messages;
    await new Promise((r) => setTimeout(r, 2000));
  }
}

const LISTS = ["/", "/posts", "/feed.xml", "/llms.txt", "/llms-full.txt", "/sitemap.xml"];
let newSlug = "";

beforeAll(async () => {
  db = new PGlite();
  const original = db.execProtocolRaw.bind(db);
  db.execProtocolRaw = (...args) => {
    messages += 1;
    return original(...args);
  };
  const schema = execFileSync(
    process.execPath,
    [PRISMA, "migrate", "diff", "--from-empty", "--to-schema", "prisma/schema.prisma", "--script"],
    { cwd: ROOT, env, encoding: "utf8" },
  );
  await db.exec(schema);
  for (const [i, slug, tags] of [
    [1, "older-post", ["Bitcoin"]],
    [2, "latest-post", ["Order Flow"]],
  ] as const) {
    await db.query(
      `INSERT INTO "Post" (id, "videoId", title, slug, hook, "seoDesc", "heroImage", intro, sections, conclusion, tags, keywords, "publishedAt", "updatedAt")
       VALUES ($1, $1, $2, $2, 'hook', 'desc', '', 'intro', '[]', 'end', $3, '{}', $4, now())`,
      [`seed-${i}`, slug, tags, new Date(Date.UTC(2026, 0, i))],
    );
  }
  await databaseUp();
  await run([PRISMA, "generate"]);
  await run([NEXT, "build"]);
  site = spawn(process.execPath, [NEXT, "start", "-p", "34329"], { cwd: ROOT, env, stdio: "ignore" });
  for (let i = 0; i < 60; i++) {
    if (await fetch(SITE + "/about").then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("The site did not start");
});

afterAll(async () => {
  site?.kill();
  await databaseDown();
  await db?.close();
});

describe("publishing an article", () => {
  it("costs no database reads on repeat visits before anything is published", async () => {
    const urls = [
      ...LISTS,
      "/posts/latest-post",
      "/posts/latest-post/opengraph-image",
      "/tags/order-flow",
      "/tags/bitcoin",
    ];
    for (const url of urls) expect((await read(url)).status, url).toBe(200);
    // Not a topic yet. This answer is cached, and publishing has to undo it.
    expect((await read("/tags/gold")).status).toBe(404);
    await databaseQuiet();

    const before = messages;
    for (const url of [...urls, "/tags/gold"]) await read(url);
    expect(messages).toBe(before);
  });

  it("shows it everywhere at once, without another database read", async () => {
    newSlug = await publish(article("new", "Fresh Gold Trade", ["Gold", "Order Flow"]));
    await databaseQuiet();
    // From here every page must come from the cache, already rebuilt.
    await databaseDown();

    for (const url of [...LISTS, "/tags/gold", "/tags/order-flow", "/posts/latest-post"]) {
      const page = await read(url);
      expect(page.status, url).toBe(200);
      expect(page.body, url).toContain(newSlug);
    }
    const own = await read(`/posts/${newSlug}`);
    expect(own.status).toBe(200);
    expect(own.body).toContain("Fresh Gold Trade");
    expect(own.body).toContain("latest-post");
    expect((await read(`/posts/${newSlug}/opengraph-image`)).status).toBe(200);
    await databaseUp();
  });

  it("removes an edited article from a topic it no longer has", async () => {
    await publish(article("new", "Fresh Gold Trade", ["Gold"]));
    await databaseQuiet();
    expect((await read("/tags/order-flow")).body).not.toContain(newSlug);
    expect((await read("/tags/gold")).body).toContain(newSlug);
  });
});

describe("when the database refuses", () => {
  it("keeps the last good copy, then catches up", async () => {
    await publish(article("new", "Renamed Trade", ["Gold"]));
    // Before the rebuild starts, so every page is marked but none is rebuilt.
    await databaseDown();
    await new Promise((r) => setTimeout(r, 4000));

    const urls = [...LISTS.filter((u) => u !== "/sitemap.xml"), "/tags/gold", `/posts/${newSlug}`, "/posts/latest-post"];
    for (let round = 0; round < 2; round++) {
      for (const url of urls) {
        const page = await read(url);
        expect(page.status, url).toBe(200);
        expect(page.body, url).toContain("Fresh Gold Trade");
      }
    }

    await databaseUp();
    // After a failed rebuild Next.js serves the old copy for 30 seconds before it tries again.
    await Promise.all(
      urls.map((url) =>
        expect
          .poll(async () => (await read(url)).body.includes("Renamed Trade"), { timeout: 50_000, interval: 1000, message: url })
          .toBe(true),
      ),
    );
  });

  it("answers an unseen page with an error, never a stored 404", async () => {
    await db.query(`UPDATE "Post" SET tags = '{Bitcoin,Unseen}' WHERE slug = 'older-post'`);
    await databaseDown();
    expect((await read("/tags/unseen")).status).toBe(500);
    await databaseUp();
    expect((await read("/tags/unseen")).status).toBe(200);
  });
});
