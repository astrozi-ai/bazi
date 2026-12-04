// Bundles what NSH apps and the NSH UI packages read, which import only relative files, into one ESM file
// with its declarations next to it: @iching/bazi (with tyme4ts and zod) at the top level, its `./view` entry as
// `view`, and the birth-input calendar of @iching/core as `calendar`. The output is a build product
// (git-ignored): the package sources stay the only authority.
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const out = join(root, "packages/bazi/nsh");
const entry = join(out, "entry.ts");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await Bun.write(
  entry,
  [
    'export * from "../src/index.ts";',
    'export * as view from "../src/view/index.ts";',
    'export * as calendar from "@iching/core/calendar";',
    "",
  ].join("\n"),
);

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

rmSync(entry);
await Bun.write(
  join(out, "iching-bazi.d.ts"),
  [
    'export * from "./types/index";',
    'export * as view from "./types/view/index";',
    'export * as calendar from "@iching/core/calendar";',
    "",
  ].join("\n"),
);
console.log(`nsh engine: ${join(out, "iching-bazi.js")}`);
