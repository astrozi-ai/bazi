// The navigation stack's state, created once; pages import it to navigate.
import { createNavStack } from "nsh/base";
import type { calendar } from "../../packages/bazi/nsh/iching-bazi";

export type Route = { name: "input" } | { name: "chart"; input: calendar.BirthInput };

export const nav = createNavStack<Route>([{ name: "input" }]);
