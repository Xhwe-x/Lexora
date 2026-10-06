import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border px-4 text-sm font-semibold transition duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 disabled:pointer-events-none disabled:opacity-50 active:scale-[.98]',
  { variants: { variant: { default: 'border-white/35 bg-blue-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.28),0_10px_24px_rgba(37,99,235,.22)] hover:-translate-y-px hover:bg-blue-700', secondary: 'border-white/70 bg-white/35 text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,.82)] backdrop-blur-xl hover:-translate-y-px hover:bg-white/52 dark:border-white/15 dark:bg-slate-900/60 dark:text-slate-100', ghost: 'border-transparent bg-transparent text-slate-600 hover:bg-white/45 dark:text-slate-300 dark:hover:bg-white/10', icon: 'h-11 w-11 min-h-11 rounded-full border-white/65 bg-white/28 p-0 text-slate-700 backdrop-blur-xl hover:bg-white/52 dark:border-white/15 dark:bg-slate-900/60 dark:text-slate-100' }, size: { default: 'h-11', sm: 'h-10 rounded-xl px-3 text-xs', lg: 'h-13 px-5 text-base', icon: 'h-11 w-11 p-0' } }, defaultVariants: { variant: 'default', size: 'default' } }
)

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> { asChild?: boolean }
export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props}/>
}

export { buttonVariants }
