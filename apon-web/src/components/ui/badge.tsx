import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5',
  {
    variants: {
      variant: {
        neutral: 'border-border-subtle bg-muted text-ink-secondary',
        sage: 'border-forest/20 bg-sage text-forest',
        warning: 'border-[#E7D4A8] bg-[#FBF5E8] text-[#8A6116]',
        danger: 'border-[#F0CACA] bg-[#FDF2F2] text-[#9B2C2C]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({
  className,
  variant,
  dot = false,
  children,
  ...props
}: BadgeProps) {
  const dotColor =
    variant === 'sage'
      ? 'bg-forest'
      : variant === 'warning'
        ? 'bg-[#8A6116]'
        : variant === 'danger'
          ? 'bg-[#9B2C2C]'
          : 'bg-ink-secondary';

  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dotColor)} />}
      {children}
    </span>
  );
}
