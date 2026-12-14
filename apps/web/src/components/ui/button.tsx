import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        // White on brand red is 4.7:1 (AA); cream would fall just short.
        default: "bg-accent text-white hover:bg-accent-strong",
        secondary: "border border-line-strong bg-panel-2 text-cream hover:border-cream/30 hover:bg-row-hover",
        outline: "border border-line-strong bg-transparent text-cream hover:bg-white/5",
        ghost: "text-cream/85 hover:bg-white/5 hover:text-cream",
        destructive:
          "border border-red-400/40 bg-red-500/15 text-red-100 hover:bg-red-500/25 hover:text-white",
      },
      size: {
        default: "h-11 px-5 py-2",
        // 44px on touch screens (also tablets and landscape phones); compact with a mouse from sm up.
        sm: "h-11 rounded-md px-3 text-sm sm:pointer-fine:h-9",
        lg: "h-12 rounded-md px-8 text-base",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  ),
);
Button.displayName = "Button";

/** Button look for a Next.js `<Link>` that navigates (a link must stay a link). */
export { buttonVariants };
