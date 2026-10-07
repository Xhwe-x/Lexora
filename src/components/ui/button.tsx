import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentPropsWithRef } from 'react'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] border px-4 text-[15px] font-semibold transition duration-200 ease-[cubic-bezier(.2,.8,.2,1)] focus-visible:outline-2 focus-visible:outline-[var(--focus)] focus-visible:outline-offset-2 focus-visible:ring-[3px] focus-visible:ring-[var(--focus-ring)] disabled:pointer-events-none disabled:opacity-40 active:scale-[.97]',
  { variants: { variant: { default: 'border-[var(--action-color)] bg-[var(--action-color)] text-white hover:bg-[var(--action-hover)]', secondary: 'border-transparent bg-[var(--surface-muted)] text-[var(--link)] hover:bg-[var(--surface-strong)]', ghost: 'border-transparent bg-transparent text-[var(--link)] hover:bg-[var(--primary-soft)] hover:text-[var(--link-strong)]', destructive: 'border-[color-mix(in_srgb,var(--danger)_36%,var(--line))] bg-[var(--danger-soft)] text-[var(--ink)] hover:bg-[color-mix(in_srgb,var(--danger)_22%,var(--surface))]', icon: 'h-11 w-11 min-h-11 border-transparent bg-[var(--surface-muted)] p-0 text-[var(--ink-muted)] hover:bg-[var(--surface-strong)] hover:text-[var(--ink)]' }, size: { default: 'h-11', sm: 'h-11 rounded-[12px] px-3 text-[13px]', lg: 'h-13 px-5 text-[17px]', icon: 'h-11 w-11 p-0' } }, defaultVariants: { variant: 'default', size: 'default' } }
)

export interface ButtonProps extends ComponentPropsWithRef<'button'>, VariantProps<typeof buttonVariants> { asChild?: boolean }
export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return <Comp data-slot="button" data-variant={variant ?? 'default'} className={cn(buttonVariants({ variant, size }), className)} {...props}/>
}

export { buttonVariants }
