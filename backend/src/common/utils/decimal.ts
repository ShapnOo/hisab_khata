import { Decimal } from "decimal.js";

export function toMoneyString(value: Decimal.Value): string {
  return new Decimal(value).toFixed(2);
}

export function toQtyString(value: Decimal.Value): string {
  return new Decimal(value).toFixed(3);
}

export function dec(value: Decimal.Value): Decimal {
  return new Decimal(value);
}
