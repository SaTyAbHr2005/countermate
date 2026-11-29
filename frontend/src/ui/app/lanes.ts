import type { Lane } from '../../../../shared/core/triage';

/** The paper stock each lane is printed on (DESIGN.md), used for swatches and charts. */
export const LANE_SWATCH: Record<Lane, string> = {
  expired: '#C8321E',
  return: 'var(--stock-sky)',
  clear: 'var(--stock-canary)',
  reorder: 'var(--stock-mint)',
  dead: 'var(--stock-rose)',
  overstock: 'var(--stock-buff)',
  healthy: 'var(--stock-white)',
};
