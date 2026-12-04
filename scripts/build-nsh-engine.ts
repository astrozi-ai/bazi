// Bundles @iching/bazi (with tyme4ts and zod) into one ESM file for NSH apps and the NSH UI
// packages, which import only relative files, and emits its declarations next to it. The output is a build
// product (git-ignored): the package source stays the only authority.
import { rmSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const out = join(root, "packages/bazi/nsh");
const entry = join(root, "packages/bazi/src/index.ts");

rmSync(out, { recursive: true, force: true });

const built = await Bun.build({ entrypoints: [entry], outdir: out, naming: "iching-bazi.js", format: "esm", target: "browser" });
if (!built.success) {
  for (const log of built.logs) console.error(log);
  throw new Error("bundling @iching/bazi failed");
}

// Declarations come from the package's own build config, so the NSH bundle and the npm build agree.
const tsc = Bun.spawnSync(
  ["bunx", "tsc", "-p", join(root, "packages/bazi/tsconfig.build.json"), "--emitDeclarationOnly", "--outDir", join(out, "types")],
  { cwd: root, stdout: "inherit", stderr: "inherit" },
);
if (tsc.exitCode !== 0) throw new Error("emitting @iching/bazi declarations failed");

await Bun.write(join(out, "iching-bazi.d.ts"), 'export * from "./types/index";\n');
console.log(`nsh engine: ${join(out, "iching-bazi.js")}`);
