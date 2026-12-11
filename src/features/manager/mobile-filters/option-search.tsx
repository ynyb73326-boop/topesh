"use client"

import { Input } from "@/components/ui/input"
import { he } from "@/i18n/he"
import { cn } from "cn"

export function filterLabeledOptions<T extends { label: string }>(options: T[], query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return options
  return options.filter((option) => option.label.toLowerCase().includes(q))
}

export function OptionSearchField({
  value,
  onChange,
  className,
  autoFocus,
}: {
  value: string
  onChange: (value: string) => void
  className?: string
  autoFocus?: boolean
}) {
  return (
    <div className={cn("sticky top-0 z-10 bg-card px-2 pb-2 pt-1 dark:bg-[#16161a]", className)}>
      <Input
        value={value}
        autoFocus={autoFocus}
        placeholder={he.manager.search}
        aria-label={he.manager.search}
        className="h-10 bg-muted text-right md:h-8"
        onChange={(event) => onChange(event.target.value)}
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      />
    </div>
  )
}
