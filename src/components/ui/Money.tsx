import { formatPaise } from "@/lib/pricing/cart-pricing";
import { cn } from "@/lib/utils/cn";

/**
 * Every rupee figure in the product goes through this. Tabular mono, so a
 * column of prices lines up and a total doesn't shift width as it changes.
 */
export function Money({
  paise,
  className,
  strike = false,
}: {
  paise: number;
  className?: string;
  strike?: boolean;
}) {
  return (
    <span className={cn("num", strike && "strike", className)}>{formatPaise(paise)}</span>
  );
}
