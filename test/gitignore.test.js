import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { isSandboxDirGitignored, warnIfSandboxDirNotGitignored } from "../src/lib/gitignore.js";
import { createLogger } from "../src/lib/logger.js";

// Runs warnIfSandboxDirNotGitignored with console.warn replaced, and returns
// the messages it would have printed.
async function captureWarnings(t, dir) {
  const warn = t.mock.method(console, "warn", () => {});
  await warnIfSandboxDirNotGitignored(dir);
  return warn.mock.calls.map((call) => call.arguments.join(" "));
}

async function withTmpDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "soroban-gitignore-test-"));
  try {
    // Must await: fn is async, and without this the finally below deletes
    // the directory before fn's body (writeFileSync + the actual check)
    // has run, racing the assertion against its own cleanup.
    return await fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("isSandboxDirGitignored is false when there is no .gitignore", async () => {
  await withTmpDir(async (dir) => {
    assert.equal(await isSandboxDirGitignored(dir), false);
  });
});

test("isSandboxDirGitignored is false when .gitignore doesn't mention .sandbox", async () => {
  await withTmpDir(async (dir) => {
    fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\ndist/\n");
    assert.equal(await isSandboxDirGitignored(dir), false);
  });
});

for (const line of [".sandbox", ".sandbox/", "/.sandbox", "/.sandbox/", ".sandbox/**", ".sandbox/*"]) {
  test(`isSandboxDirGitignored is true for gitignore entry "${line}"`, async () => {
    await withTmpDir(async (dir) => {
      fs.writeFileSync(path.join(dir, ".gitignore"), `node_modules/\n${line}\n`);
      assert.equal(await isSandboxDirGitignored(dir), true);
    });
  });
}

test("isSandboxDirGitignored ignores commented-out entries", async () => {
  await withTmpDir(async (dir) => {
    fs.writeFileSync(path.join(dir, ".gitignore"), "# .sandbox/\n");
    assert.equal(await isSandboxDirGitignored(dir), false);
  });
});

test("warnIfSandboxDirNotGitignored warns when there is no .gitignore", async (t) => {
  await withTmpDir(async (dir) => {
    const warnings = await captureWarnings(t, dir);
    assert.equal(warnings.length, 1);
  });
});

test("warnIfSandboxDirNotGitignored warns when .gitignore doesn't mention .sandbox", async (t) => {
  await withTmpDir(async (dir) => {
    fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\ndist/\n");
    assert.equal((await captureWarnings(t, dir)).length, 1);
  });
});

test("warnIfSandboxDirNotGitignored stays silent when .sandbox/ is ignored", async (t) => {
  await withTmpDir(async (dir) => {
    fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n.sandbox/\n");
    assert.deepEqual(await captureWarnings(t, dir), []);
  });
});

for (const line of [".sandbox", "/.sandbox", "/.sandbox/", ".sandbox/**", ".sandbox/*"]) {
  test(`warnIfSandboxDirNotGitignored stays silent for gitignore entry "${line}"`, async (t) => {
    await withTmpDir(async (dir) => {
      fs.writeFileSync(path.join(dir, ".gitignore"), `${line}\n`);
      assert.deepEqual(await captureWarnings(t, dir), []);
    });
  });
}

test("warnIfSandboxDirNotGitignored warns when the .sandbox entry is commented out", async (t) => {
  await withTmpDir(async (dir) => {
    fs.writeFileSync(path.join(dir, ".gitignore"), "# .sandbox/\n");
    assert.equal((await captureWarnings(t, dir)).length, 1);
  });
});

test("warnIfSandboxDirNotGitignored tells the user what to add and why", async (t) => {
  await withTmpDir(async (dir) => {
    const [message] = await captureWarnings(t, dir);
    assert.match(message, /"\.sandbox" is not in \.gitignore/);
    assert.match(message, /secret keys/);
    assert.match(message, /add "\.sandbox\/" to your \.gitignore/);
  });
});

test("warnIfSandboxDirNotGitignored is not silenced by quiet mode", async (t) => {
  // init passes --quiet to its logger, which drops warnings, but this one is
  // security-relevant and goes straight to console.warn on purpose.
  await withTmpDir(async (dir) => {
    const warn = t.mock.method(console, "warn", () => {});
    createLogger({ quiet: true }).warn("routine noise");
    assert.equal(warn.mock.callCount(), 0);
    await warnIfSandboxDirNotGitignored(dir);
    assert.equal(warn.mock.callCount(), 1);
  });
});

test("warnIfSandboxDirNotGitignored checks the current directory by default", async (t) => {
  await withTmpDir(async (dir) => {
    fs.writeFileSync(path.join(dir, ".gitignore"), ".sandbox/\n");
    t.mock.method(process, "cwd", () => dir);
    const warn = t.mock.method(console, "warn", () => {});
    await warnIfSandboxDirNotGitignored();
    assert.equal(warn.mock.callCount(), 0);
  });
});
