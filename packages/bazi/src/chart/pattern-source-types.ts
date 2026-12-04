import { type BranchName, type ElementName, type StemName } from "@iching/core";
import type { TenGodSimplified, TenGodType } from "../core-types.ts";

export interface StemBranchPair {
  stem: StemName;
  branch: BranchName;
  ganZhi: string;
  naYin?: string;
  element?: ElementName;
  branchElement?: ElementName;
  hiddenStems?: HiddenStem[];
  tenGod?: TenGodType;
  tenGodSimplified?: TenGodSimplified;
  pillarType?: "year" | "month" | "day" | "hour";
  pillarIndex?: number;
}

export interface HiddenStem {
  stem: StemName;
  element: ElementName;
  type: "primary" | "secondary" | "tertiary";
  tenGod?: TenGodType;
}

export interface FourPillars {
  year: StemBranchPair;
  month: StemBranchPair;
  day: StemBranchPair;
  hour: StemBranchPair;
  dayMaster: StemName;
  monthOrder: ElementName;
  season: "春" | "夏" | "秋" | "冬" | "土月";
  elementCount: Record<ElementName, number>;
  tenGodCount: Record<TenGodType, number>;
}

export interface TenGodAnalysis {
  dayMaster: StemName;
  relationships: TenGodRelationship[];
  summary: TenGodSummary;
}

export interface TenGodRelationship {
  target: StemName | BranchName;
  targetType: "stem" | "branch" | "hiddenStem";
  pillar: "year" | "month" | "day" | "hour" | "majorPeriod";
  position?: "stem" | "branch" | "hidden";
  tenGod: TenGodType;
  tenGodSimplified: TenGodSimplified;
  element: ElementName;
  isVisible: boolean;
}

export interface TenGodSummary {
  visible: TenGodType[];
  hidden: TenGodType[];
  count: Record<TenGodType, number>;
}
