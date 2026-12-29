import type { ComponentProps } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

// Local shadcn button variants use the original studio theme and focus treatment.
export const buttonVariants = cva('disabled:pointer-events-none focus-visible:outline-offset-2', {
  variants: { variant: { default: '', primary: 'primary', plain: 'plain', small: 'small' } },
  defaultVariants: { variant: 'default' },
});
type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };
export function Button({ variant, asChild, className, ...props }: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return (
    <Component data-slot="button" className={cn(buttonVariants({ variant }), className)} {...props} />
  );
}
