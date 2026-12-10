export const FREE_SHIPPING_MIN = 799;
export const EXTRA_DISCOUNT_MIN = 1599;
export const EXTRA_DISCOUNT_RATE = 0.05;
export const SHIPPING_FEE = 49;

export type PriceLine = { price: number; mrp: number; qty: number };

export type Totals = {
  subtotal: number;
  extraDiscount: number;
  shipping: number;
  total: number;
  savings: number;
};

export function computeTotals(lines: PriceLine[]): Totals {
  const subtotal = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const mrpTotal = lines.reduce((n, l) => n + l.mrp * l.qty, 0);
  const extraDiscount =
    subtotal >= EXTRA_DISCOUNT_MIN
      ? Math.round(subtotal * EXTRA_DISCOUNT_RATE)
      : 0;
  const shipping =
    subtotal === 0 || subtotal >= FREE_SHIPPING_MIN ? 0 : SHIPPING_FEE;
  return {
    subtotal,
    extraDiscount,
    shipping,
    total: subtotal - extraDiscount + shipping,
    savings: mrpTotal - subtotal + extraDiscount,
  };
}