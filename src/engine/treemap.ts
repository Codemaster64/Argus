export interface TreemapInputItem {
  id: string;
  label: string;
  subtitle?: string;
  value: number;
  processCount: number;
  kind: 'process' | 'idle' | 'unattributed' | 'other';
  color: string;
}

export interface TreemapRect extends TreemapInputItem {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes a clean binary-partition treemap layout within [0..width] x [0..height]
 * preserving exact area proportionality and readable aspect ratios.
 */
export function computeTreemapLayout(
  items: TreemapInputItem[],
  width: number,
  height: number,
): TreemapRect[] {
  const valid = items
    .filter((i) => Number.isFinite(i.value) && i.value > 0)
    .sort((a, b) => b.value - a.value);

  if (valid.length === 0 || width <= 0 || height <= 0) return [];

  const total = valid.reduce((sum, i) => sum + i.value, 0);
  if (total <= 0) return [];

  const result: TreemapRect[] = [];

  function partition(
    list: TreemapInputItem[],
    sum: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    if (list.length === 0 || w <= 0 || h <= 0) return;
    if (list.length === 1) {
      result.push({ ...list[0], x, y, width: w, height: h });
      return;
    }

    // Split list into two balanced halves by value
    const halfTarget = sum / 2;
    let running = 0;
    let splitIdx = 1;
    for (let i = 0; i < list.length - 1; i++) {
      running += list[i].value;
      splitIdx = i + 1;
      if (running >= halfTarget) break;
    }

    const left = list.slice(0, splitIdx);
    const right = list.slice(splitIdx);
    const leftSum = left.reduce((acc, item) => acc + item.value, 0);
    const rightSum = sum - leftSum;
    const ratio = leftSum / sum;

    if (w >= h) {
      const leftW = w * ratio;
      partition(left, leftSum, x, y, leftW, h);
      partition(right, rightSum, x + leftW, y, w - leftW, h);
    } else {
      const topH = h * ratio;
      partition(left, leftSum, x, y, w, topH);
      partition(right, rightSum, x, y + topH, w, h - topH);
    }
  }

  partition(valid, total, 0, 0, width, height);
  return result;
}
