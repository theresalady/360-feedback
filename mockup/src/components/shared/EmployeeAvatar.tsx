import { avatarTone, cn, initials } from '@/lib/utils'

const SIZES = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg' }

export function EmployeeAvatar({ name, size = 'md', className }: { name: string; size?: keyof typeof SIZES; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold', SIZES[size], avatarTone(name), className)}>
      {initials(name)}
    </span>
  )
}
