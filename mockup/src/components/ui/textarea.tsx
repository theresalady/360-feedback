import * as React from 'react'
import { cn } from '@/lib/utils'

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[120px] w-full rounded-md border border-input bg-card px-3.5 py-3 text-[15px] leading-relaxed shadow-sm placeholder:text-slate-500 disabled:cursor-not-allowed disabled:bg-slate-50 read-only:bg-slate-50',
      className,
    )}
    {...props}
  />
))
Textarea.displayName = 'Textarea'
export { Textarea }
