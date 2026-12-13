import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { imagesFromCompose, projectImages, ROOT } from "../../../../scripts/plugin-lib.mjs";

/** Supply chain (10-seguranca.md §2): what is built and run must not follow a moving tag. */
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
const DIGEST = /^[^@\s]+:[^@\s]+@sha256:[0-9a-f]{64}$/;

describe("images and actions are pinned", () => {
  it("every compose and Dockerfile image is tag@sha256 (tag kept for Renovate)", () => {
    const images = projectImages();
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image).toMatch(DIGEST);
  });

  it("CI service images are pinned by digest", () => {
    const images = imagesFromCompose(read(".github/workflows/ci.yml"));
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image).toMatch(DIGEST);
  });

  it("every GitHub Action is a commit SHA with its tag in a comment", () => {
    const uses = read(".github/workflows/ci.yml")
      .split(/\r?\n/)
      .filter((line) => /^\s*-?\s*uses:/.test(line));
    expect(uses.length).toBeGreaterThan(0);
    for (const line of uses) expect(line).toMatch(/uses:\s*[\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  });

  it("Renovate keeps the pins up to date", () => {
    const config = JSON.parse(read("renovate.json")) as { extends: string[] };
    expect(config.extends).toEqual(expect.arrayContaining(["docker:pinDigests", "helpers:pinGitHubActionDigests"]));
  });
});

describe("production Redis requires a password", () => {
  const prod = read("docker-compose.prod.yml");

  it("compose refuses to start without REDIS_PASSWORD and passes it to redis and the API", () => {
    expect(prod).toContain('"--requirepass",');
    expect(prod).toContain('"${REDIS_PASSWORD:?REDIS_PASSWORD obrigatorio}"');
    expect(prod).toContain("REDISCLI_AUTH: ${REDIS_PASSWORD:?REDIS_PASSWORD obrigatorio}");
    expect(prod).toContain("REDIS_PASSWORD: ${REDIS_PASSWORD:?REDIS_PASSWORD obrigatorio}");
  });

  it("the API entrypoint puts the encoded password in REDIS_URL", () => {
    const entry = read("docker/api-entrypoint.sh");
    expect(entry).toContain('encodeURIComponent(process.env.REDIS_PASSWORD)');
    expect(entry).toContain('export REDIS_URL="redis://:${ENCODED_REDIS_PW}@${REDIS_HOST}:6379"');
  });

  it(".env.example documents it without a value", () => {
    expect(read(".env.example")).toMatch(/^REDIS_PASSWORD=\r?$/m);
  });

  it("redis, api and web have healthchecks; the API waits for a healthy Redis", () => {
    expect(prod).toContain("fetch('http://127.0.0.1:3001/api/ready')");
    expect(prod).toContain("fetch('http://127.0.0.1:3000/robots.txt')");
    expect(prod).toContain('test: ["CMD-SHELL", "redis-cli ping | grep -q PONG"]');
    expect(prod).toMatch(/redis:\r?\n\s+condition: service_healthy/);
  });
});
