// Guards the metadata every published package must carry, so a release
// cannot go out without its license, repository link or public access.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const root = join(import.meta.dirname, "..");
const packageDirs = readdirSync(join(root, "packages"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

/** Packages whose source lives in the private source repository and arrive by export. */
const EXPORTED = new Set(["bazi"]);

describe.each(packageDirs)("packages/%s", (dir) => {
  const pkgPath = join(root, "packages", dir);
  const pkg = JSON.parse(readFileSync(join(pkgPath, "package.json"), "utf8"));

  test("is scoped under @iching or @astrozi", () => {
    expect(pkg.name).toMatch(/^@(iching|astrozi)\//);
  });

  // Exports are Apache-2.0 with a NOTICE from fortune-algo #650 on; packages kept only here stay MIT.
  test("carries its licence and ships its LICENSE and README", () => {
    expect(pkg.license).toBe(EXPORTED.has(dir) ? "Apache-2.0" : "MIT");
    expect(existsSync(join(pkgPath, "LICENSE"))).toBe(true);
    expect(existsSync(join(pkgPath, "README.md"))).toBe(true);
    if (EXPORTED.has(dir)) expect(existsSync(join(pkgPath, "NOTICE"))).toBe(true);
  });

  // Exported packages get provenance from `npm publish --provenance` in release.yml, not
  // publishConfig: npm and bun refuse publishConfig.provenance on a local publish
  // (fortune-algo ADR-0005 §3).
  test("points at this repository and publishes publicly", () => {
    expect(pkg.repository.url).toBe("git+https://github.com/astrozi-ai/bazi.git");
    expect(pkg.repository.directory).toBe(`packages/${dir}`);
    expect(pkg.publishConfig).toEqual(
      EXPORTED.has(dir) ? { access: "public" } : { access: "public", provenance: true },
    );
  });

  test.runIf(EXPORTED.has(dir))("is an export with a source.json for this name and version", () => {
    const source = JSON.parse(readFileSync(join(pkgPath, "source.json"), "utf8"));
    expect(source.schemaVersion).toBe(1);
    expect([source.package, source.version]).toEqual([pkg.name, pkg.version]);
    expect(source.source.dirty).toBe(false);
    expect(source.tree.algorithm).toBe("sha256");
  });

  test.runIf(EXPORTED.has(dir))("publishes built ESM and declarations for every subpath, never its source", () => {
    expect(pkg.private).toBeUndefined();
    expect(pkg.files).toEqual(["dist", "README.md", "LICENSE", "NOTICE"]);
    expect(pkg.scripts.build).toBe("tsc -p tsconfig.build.json");
    for (const entry of Object.values<{ types: string; import: string }>(pkg.exports)) {
      expect(entry.types).toMatch(/^\.\/dist\/.+\.d\.ts$/);
      expect(entry.import).toMatch(/^\.\/dist\/.+\.js$/);
    }
  });
});
