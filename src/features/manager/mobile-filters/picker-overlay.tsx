"use client"

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { ChevronDown, X } from "lucide-react"
import { he } from "@/i18n/he"
import { cn } from "cn"

const EXIT_MS = 220

function useIsClient() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )
}

export function MobileFilterPicker({
  open,
  title,
  onClose,
  children,
  footer,
  headerAction,
  showClose = true,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** Rendered in the header next to the close button. */
  headerAction?: ReactNode
  showClose?: boolean
}) {
  const mounted = useIsClient()
  const [present, setPresent] = useState(open)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (open) {
      setPresent(true)
      // Wait two frames so the enter transform starts from off-screen.
      const frame = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setVisible(true))
      })
      return () => window.cancelAnimationFrame(frame)
    }
    setVisible(false)
    const timer = window.setTimeout(() => setPresent(false), EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!present) return
    const previous = document.body.style.overflow
    document.body.style.overflow = "hidden"
    // Stop the underlying mobile Drawer from stealing taps/swipes while this overlay is open.
    document.body.dataset.mobilePickerOpen = "1"
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = previous
      delete document.body.dataset.mobilePickerOpen
      window.removeEventListener("keydown", onKey)
    }
  }, [present, onClose])

  if (!mounted || !present) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex flex-col justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        className={cn(
          "absolute inset-0 bg-[#2B2B2B]/40 backdrop-blur-[16px] transition-opacity duration-200 dark:bg-black/40",
          visible ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        )}
        aria-label={he.close}
        onClick={onClose}
      />
      <div
        className={cn(
          // Sits above the on-screen keyboard (see KeyboardInsetSync) and never taller than the space left.
          "relative z-10 mb-[var(--keyboard-inset,0px)] flex max-h-[min(85vh,calc(100dvh-var(--keyboard-inset,0px)-0.75rem))] flex-col overflow-hidden rounded-t-2xl border-t border-border bg-card text-card-foreground shadow-lg duration-200 ease-out dark:bg-[#16161a]",
          "pointer-events-auto touch-manipulation",
          "motion-safe:transition-[transform,opacity,margin-bottom]",
          visible
            ? "translate-y-0 opacity-100"
            : "translate-y-full opacity-0"
        )}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3">
          <h2 className="min-w-0 flex-1 text-start font-heading text-base font-medium">{title}</h2>
          {headerAction}
          {showClose ? (
            <button
              type="button"
              className="pressable inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground"
              onClick={onClose}
              aria-label={he.close}
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer}
      </div>
    </div>,
    document.body
  )
}

export function FilterTriggerControl({
  className,
  label,
  muted = false,
  active,
  resetLabel,
  onOpen,
  onReset,
}: {
  className?: string
  label: ReactNode
  muted?: boolean
  active: boolean
  resetLabel: string
  onOpen: () => void
  onReset: () => void
}) {
  return (
    <div className={cn(className, "relative flex items-center gap-1 pe-2 ps-4")}>
      <button type="button" className="pressable min-w-0 flex-1 truncate text-start" onClick={onOpen}>
        <span className={cn("block truncate", muted && "text-muted-foreground")}>{label}</span>
      </button>
      {active ? (
        <button
          type="button"
          className="pressable inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground"
          onClick={onReset}
          aria-label={resetLabel}
        >
          <X className="size-3.5" aria-hidden />
          <span>{resetLabel}</span>
        </button>
      ) : (
        <button
          type="button"
          className="pressable inline-flex size-8 shrink-0 items-center justify-center text-muted-foreground"
          onClick={onOpen}
          aria-hidden
          tabIndex={-1}
        >
          <ChevronDown className="size-4" aria-hidden />
        </button>
      )}
    </div>
  )
}
