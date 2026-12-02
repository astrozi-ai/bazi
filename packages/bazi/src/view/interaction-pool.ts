/**
 * 干支作用的共用池：节点、条目各存一次，层只存下标。许多（大运，流年）层重复同样的原局、大运关系，靠这里去重。
 *
 * 自 AstroZi `packages/shared/src/domain/bazi/iching-paipan/interaction-pool.ts` 改写（地基方案阶段 2）：条目不带解说，
 * 不再另存解说池。
 */
import type {
  BaziPaipanInteractionItem,
  BaziPaipanInteractionLayerKey,
  BaziPaipanInteractionLayerRef,
  BaziPaipanInteractionNode,
  BaziPaipanInteractionPool,
} from "./types.ts";

function interner<T>(values: T[]): (value: T) => number {
  const index = new Map<string, number>();
  return (value) => {
    const key = JSON.stringify(value);
    const known = index.get(key);
    if (known !== undefined) return known;
    const at = values.push(value) - 1;
    index.set(key, at);
    return at;
  };
}

export interface InteractionPoolBuilder {
  pool: BaziPaipanInteractionPool;
  layer: (
    key: BaziPaipanInteractionLayerKey,
    nodes: readonly BaziPaipanInteractionNode[],
    items: readonly BaziPaipanInteractionItem[],
  ) => BaziPaipanInteractionLayerRef;
}

export function createInteractionPool(): InteractionPoolBuilder {
  const pool: BaziPaipanInteractionPool = { nodes: [], items: [] };
  const node = interner(pool.nodes);
  const item = interner(pool.items);
  return {
    pool,
    layer: (key, nodes, items) => ({ key, nodes: nodes.map(node), items: items.map(item) }),
  };
}
