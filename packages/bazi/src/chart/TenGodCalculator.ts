/**
 * 十神计算器
 * 负责计算四柱中所有干支的十神关系
 */

import { STEM_ELEMENTS, type ElementName } from "@iching/core";
import { TEN_GOD_RELATIONSHIPS, TEN_GOD_SIMPLIFIED } from "./constants.ts";

/** 初始化十神计数器 */
function createEmptyTenGodCount(): Record<TenGodType, number> {
  return {
    比肩: 0,
    劫财: 0,
    食神: 0,
    伤官: 0,
    偏财: 0,
    正财: 0,
    七杀: 0,
    正官: 0,
    偏印: 0,
    正印: 0,
  };
}

import type { TenGodSimplified, TenGodType } from "../core-types.ts";
import {
  ChartCalculationError,
  type FourPillars,
  type ITenGodCalculator,
  type TenGodAnalysis,
  type TenGodRelationship,
  type TenGodSummary,
} from "./types.ts";

export class TenGodCalculator implements ITenGodCalculator {
  /**
   * 计算十神关系
   */
  async calculateTenGods(fourPillars: FourPillars): Promise<TenGodAnalysis> {
    try {
      const dayMaster = fourPillars.dayMaster;
      const relationships = this.calculateAllRelationships(fourPillars, dayMaster);
      const summary = this.generateSummary(relationships);

      // 更新四柱中的十神信息
      this.updatePillarsWithTenGods(fourPillars, relationships);

      return {
        dayMaster,
        relationships,
        summary,
      };
    } catch (error) {
      throw new ChartCalculationError(
        `十神计算失败: ${error instanceof Error ? error.message : "未知错误"}`,
        "TEN_GOD_CALCULATION_ERROR",
        fourPillars
      );
    }
  }

  /**
   * 计算所有十神关系
   */
  private calculateAllRelationships(
    fourPillars: FourPillars,
    dayMaster: string
  ): TenGodRelationship[] {
    const relationships: TenGodRelationship[] = [];
    const pillars = [
      { pillar: fourPillars.year, name: "year" as const },
      { pillar: fourPillars.month, name: "month" as const },
      { pillar: fourPillars.day, name: "day" as const },
      { pillar: fourPillars.hour, name: "hour" as const },
    ];

    pillars.forEach(({ pillar, name }) => {
      // 计算天干十神
      if (pillar.stem !== dayMaster || name !== "day") {
        // 日主自己不计算
        const stemRelation = this.calculateTenGodRelationship(dayMaster, pillar.stem, "stem");
        if (stemRelation) {
          relationships.push({
            target: pillar.stem,
            targetType: "stem",
            pillar: name,
            position: "stem",
            tenGod: stemRelation.tenGod,
            tenGodSimplified: stemRelation.tenGodSimplified,
            element: stemRelation.element,
            isVisible: true,
          });
        }
      }

      // 计算地支本气十神（通过藏干）
      const hiddenStems = pillar.hiddenStems || [];
      hiddenStems.forEach((hiddenStem, _index) => {
        if (hiddenStem.stem !== dayMaster || name !== "day") {
          // 日主自己不计算
          const hiddenRelation = this.calculateTenGodRelationship(
            dayMaster,
            hiddenStem.stem,
            "hiddenStem"
          );
          if (hiddenRelation) {
            relationships.push({
              target: hiddenStem.stem,
              targetType: "hiddenStem",
              pillar: name,
              position: "hidden",
              tenGod: hiddenRelation.tenGod,
              tenGodSimplified: hiddenRelation.tenGodSimplified,
              element: hiddenStem.element,
              isVisible: this.isStemTransparent(pillar.stem, hiddenStem.stem),
            });
          }
        }
      });
    });

    return relationships;
  }

  /**
   * 计算单个十神关系
   */
  private calculateTenGodRelationship(
    dayMaster: string,
    targetStem: string,
    _type: "stem" | "hiddenStem"
  ): { tenGod: TenGodType; tenGodSimplified: TenGodSimplified; element: ElementName } | null {
    const relationshipKey = `${dayMaster}${targetStem}`;
    const tenGod = TEN_GOD_RELATIONSHIPS[relationshipKey];

    if (!tenGod) return null;

    // 验证十神简化版本是否存在
    const tenGodSimplified = TEN_GOD_SIMPLIFIED[tenGod];
    if (!tenGodSimplified) {
      throw new ChartCalculationError(
        `十神简化版本未定义: ${tenGod}`,
        "TEN_GOD_SIMPLIFIED_NOT_FOUND",
        { dayMaster, targetStem, tenGod }
      );
    }

    // 使用标准的STEM_ELEMENTS常量获取元素
    const element = STEM_ELEMENTS[targetStem as keyof typeof STEM_ELEMENTS];
    if (!element) {
      throw new ChartCalculationError(`未知天干: ${targetStem}`, "UNKNOWN_STEM", {
        dayMaster,
        targetStem,
      });
    }

    return {
      tenGod,
      tenGodSimplified,
      element,
    };
  }

  /**
   * 检查天干是否透出
   */
  private isStemTransparent(pillarStem: string, hiddenStem: string): boolean {
    return pillarStem === hiddenStem;
  }

  /**
   * 生成十神总结
   */
  private generateSummary(relationships: TenGodRelationship[]): TenGodSummary {
    const count = createEmptyTenGodCount();

    const visible: TenGodType[] = [];
    const hidden: TenGodType[] = [];

    // 统计十神数量和可见性
    relationships.forEach((rel) => {
      count[rel.tenGod]++;

      if (rel.isVisible && !visible.includes(rel.tenGod)) {
        visible.push(rel.tenGod);
      } else if (!rel.isVisible && !hidden.includes(rel.tenGod)) {
        hidden.push(rel.tenGod);
      }
    });

    return {
      visible,
      hidden,
      count,
    };
  }

  /**
   * 更新四柱中的十神信息
   */
  private updatePillarsWithTenGods(
    fourPillars: FourPillars,
    relationships: TenGodRelationship[]
  ): void {
    const pillarsWithNames = [
      { pillar: fourPillars.year, name: "year" as const },
      { pillar: fourPillars.month, name: "month" as const },
      { pillar: fourPillars.day, name: "day" as const },
      { pillar: fourPillars.hour, name: "hour" as const },
    ];

    pillarsWithNames.forEach(({ pillar, name }) => {
      // 找到对应的天干十神
      const stemRelation = relationships.find(
        (rel) => rel.target === pillar.stem && rel.targetType === "stem" && rel.pillar === name
      );

      if (stemRelation) {
        pillar.tenGod = stemRelation.tenGod;
        pillar.tenGodSimplified = stemRelation.tenGodSimplified;
      }

      // 更新藏干十神
      pillar.hiddenStems?.forEach((hiddenStem) => {
        const hiddenRelation = relationships.find(
          (rel) =>
            rel.target === hiddenStem.stem && rel.targetType === "hiddenStem" && rel.pillar === name
        );

        if (hiddenRelation) {
          hiddenStem.tenGod = hiddenRelation.tenGod;
        }
      });
    });

    // 更新四柱的十神统计
    fourPillars.tenGodCount = createEmptyTenGodCount();

    relationships.forEach((rel) => {
      fourPillars.tenGodCount[rel.tenGod]++;
    });
  }
}
