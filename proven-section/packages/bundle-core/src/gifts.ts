/**
 * Bundle gifts in the cart. A gift line (`_elx_gift` + `_elx_b`) is free only while its offer is
 * complete: the discount Function decides that. When the shopper removes items, the discount goes
 * and the gift would be charged. These are the lines to take out (or lower), so nobody pays for a "gift".
 */
interface Line {
  key: string;
  quantity: number;
  original_price?: number;
  original_line_price?: number;
  final_line_price: number;
  properties?: Record<string, unknown> | null;
}

const code = (line: Line) => String(line.properties?._elx_b ?? "");
const isGift = (line: Line) => Boolean(code(line)) && ["1", "true"].includes(String(line.properties?._elx_gift ?? ""));

/** Gift lines the shopper would pay for: line key and the quantity that is still free. */
export function chargedGifts<T extends Line>(lines: T[]): { line: T; keep: number }[] {
  const out: { line: T; keep: number }[] = [];
  for (const line of lines) {
    if (!isGift(line) || !(line.final_line_price > 0)) continue;
    // Buy X get Y: Shopify may make another item of the same offer the free one. Then the shopper got their gift.
    if (lines.some((other) => !isGift(other) && code(other) === code(line) && other.final_line_price === 0 && (other.original_line_price ?? 0) > 0)) continue;
    const unit = Number(line.original_price) || 0;
    const paid = unit > 0 ? Math.min(line.quantity, Math.ceil(line.final_line_price / unit - 1e-6)) : line.quantity;
    out.push({ line, keep: line.quantity - paid });
  }
  return out;
}
