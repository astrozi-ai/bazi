// Test setup (vitest.config.ts): the host supplies pinned tzdata before the first IANA calculation, as an app would.
// It initialises the @iching/core instance that @iching/bazi itself resolves, not a second copy.
import { join } from "node:path";
import tzdata from "tzdata/timezone-data.json";

const coreTime = Bun.resolveSync("@iching/core/time", join(import.meta.dirname, "../packages/bazi"));
const { initTimezoneData } = (await import(coreTime)) as { initTimezoneData: (data: unknown) => void };
initTimezoneData(tzdata);
