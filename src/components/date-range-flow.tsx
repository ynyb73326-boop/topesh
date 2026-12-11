"use client"

import { useState, useSyncExternalStore, type ReactNode } from "react"
import { RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { HebrewCalendar, type CalendarDayState } from "@/components/hebrew-date-picker"
import { MobileFilterPicker } from "@/features/manager/mobile-filters/picker-overlay"
import { he } from "@/i18n/he"
import { addCalendarDays, formatWorkDate, parseIsoDate } from "@/lib/format"
import { cn } from "cn"

export const MAX_RANGE_DAYS = 62

type Step = "range" | "ask" | "exclude"

/** Inclusive list of ISO dates between `start` and `end` (capped to stay safe on bad input). */
export function enumerateDates(start: string, end: string): string[] {
  if (!start || !end || end < start) return []
  const dates: string[] = []
  let current = start
  while (dates.length <= 400) {
    dates.push(current)
    if (current === end) break
    current = addCalendarDays(current, 1)
  }
  return dates
}

function isWeekend(iso: string) {
  const day = parseIsoDate(iso)?.getDay()
  return day === 5 || day === 6
}

/**
 * Multi-day picker: choose start + end, optionally mark days to drop (Fri/Sat/holidays),
 * then confirm. Mount it fresh (change `key`) every time it opens so state starts clean.
 */
export function DateRangeFlow({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (dates: string[]) => void
}) {
  const copy = he.manager.dateRange
  const desktop = useDesktop()
  const [step, setStep] = useState<Step>("range")
  const [start, setStart] = useState("")
  const [end, setEnd] = useState("")
  const [removed, setRemoved] = useState<Set<string>>(() => new Set())

  const rangeDates = start ? enumerateDates(start, end || start) : []
  const tooLong = rangeDates.length > MAX_RANGE_DAYS
  const keptDates = rangeDates.filter((iso) => !removed.has(iso))
  const rangeSet = new Set(rangeDates)

  const pickRangeDay = (iso: string) => {
    if (!start || end) {
      setStart(iso)
      setEnd("")
      return
    }
    if (iso < start) {
      setEnd(start)
      setStart(iso)
      return
    }
    setEnd(iso)
  }

  const toggleRemoved = (iso: string) => {
    if (!rangeSet.has(iso)) return
    setRemoved((previous) => {
      const next = new Set(previous)
      if (next.has(iso)) next.delete(iso)
      else next.add(iso)
      return next
    })
  }

  const rangeDayState = (iso: string): CalendarDayState | undefined => {
    if (!start) return undefined
    if (iso === start || iso === end) return "selected"
    if (end && iso > start && iso < end) return "range"
    return undefined
  }

  const excludeDayState = (iso: string): CalendarDayState | undefined => {
    if (!rangeSet.has(iso)) return "outside"
    return removed.has(iso) ? "removed" : "selected"
  }

  const btnSize = desktop ? "default" : "touch"

  let body: ReactNode
  let footer: ReactNode

  if (step === "range") {
    body = (
      <div className="flex flex-col items-center gap-3">
        <div className="flex w-full items-center gap-2">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">{copy.pickHint}</p>
          <button
            type="button"
            disabled={!start}
            className="pressable inline-flex h-8 shrink-0 touch-manipulation items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground outline-none disabled:opacity-40"
            onClick={() => {
              setStart("")
              setEnd("")
            }}
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {copy.reset}
          </button>
        </div>
        <div className="grid w-full grid-cols-2 gap-2">
          <RangeChip label={copy.start} value={start ? formatWorkDate(start) : copy.none} />
          <RangeChip label={copy.end} value={end ? formatWorkDate(end) : copy.none} />
        </div>
        <HebrewCalendar
          key="range"
          value=""
          initialMonth={start || undefined}
          dayState={rangeDayState}
          onSelect={pickRangeDay}
        />
        {tooLong ? <p className="w-full text-sm text-destructive">{copy.tooLong}</p> : null}
      </div>
    )
    footer = (
      <Button
        type="button"
        size={btnSize}
        className="w-full"
        disabled={!start || tooLong}
        onClick={() => setStep("ask")}
      >
        {copy.done}
      </Button>
    )
  } else if (step === "ask") {
    body = (
      <div className="flex flex-col gap-2 py-2">
        <p className="text-base font-semibold">{copy.askTitle}</p>
        <p className="text-sm leading-6 text-muted-foreground">{copy.askBody}</p>
        <p className="text-xs text-muted-foreground">
          {formatWorkDate(start)}
          {rangeDates.length > 1 ? ` – ${formatWorkDate(rangeDates[rangeDates.length - 1] ?? start)}` : ""}
          {` · ${rangeDates.length} ${rangeDates.length === 1 ? copy.day : copy.days}`}
        </p>
      </div>
    )
    footer = (
      <>
        <Button type="button" size={btnSize} className="w-full" onClick={() => setStep("exclude")}>
          {copy.askYes}
        </Button>
        <Button
          type="button"
          size={btnSize}
          variant="outline"
          className="w-full"
          onClick={() => onConfirm(rangeDates)}
        >
          {copy.askNo}
        </Button>
        <Button
          type="button"
          size={btnSize}
          variant="ghost"
          className="w-full"
          onClick={() => setStep("range")}
        >
          {copy.back}
        </Button>
      </>
    )
  } else {
    const weekendDates = rangeDates.filter(isWeekend)
    body = (
      <div className="flex flex-col items-center gap-3">
        <p className="w-full text-sm text-muted-foreground">{copy.excludeHint}</p>
        <HebrewCalendar
          key="exclude"
          value=""
          initialMonth={start}
          dayState={excludeDayState}
          onSelect={toggleRemoved}
        />
        <div className="flex w-full flex-wrap items-center gap-2">
          {weekendDates.length > 0 ? (
            <button
              type="button"
              className="pressable h-9 rounded-md border border-dashed border-primary/45 bg-primary/10 px-3 text-xs font-semibold text-primary/85"
              onClick={() =>
                setRemoved((previous) => new Set([...previous, ...weekendDates]))
              }
            >
              {copy.removeWeekend}
            </button>
          ) : null}
          {removed.size > 0 ? (
            <button
              type="button"
              className="pressable h-9 rounded-md border border-border px-3 text-xs font-medium text-muted-foreground"
              onClick={() => setRemoved(new Set())}
            >
              {copy.restoreAll}
            </button>
          ) : null}
          <span className="ms-auto text-xs text-muted-foreground tabular-nums">
            {keptDates.length} {copy.daysSelected}
          </span>
        </div>
      </div>
    )
    footer = (
      <>
        <Button
          type="button"
          size={btnSize}
          className="w-full"
          disabled={keptDates.length === 0}
          onClick={() => onConfirm(keptDates)}
        >
          {copy.save}
        </Button>
        <Button
          type="button"
          size={btnSize}
          variant="ghost"
          className="w-full"
          onClick={() => setStep("ask")}
        >
          {copy.back}
        </Button>
      </>
    )
  }

  if (!desktop) {
    return (
      <MobileFilterPicker
        open={open}
        title={copy.title}
        onClose={() => onOpenChange(false)}
        footer={
          <div className="flex shrink-0 flex-col gap-2 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        }
      >
        <div className="px-4 py-3">{body}</div>
      </MobileFilterPicker>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[21rem]">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
        </DialogHeader>
        {body}
        <div className="flex flex-col gap-2">{footer}</div>
      </DialogContent>
    </Dialog>
  )
}

function RangeChip({ label, value }: { label: string; value: string }) {
  return (
    <div className={cn("rounded-lg border border-border bg-muted/40 px-3 py-2")}>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="truncate text-sm font-semibold">{value}</p>
    </div>
  )
}

function useDesktop() {
  return useSyncExternalStore(
    (onStoreChange) => {
      const query = window.matchMedia("(min-width: 1024px)")
      query.addEventListener("change", onStoreChange)
      return () => query.removeEventListener("change", onStoreChange)
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false
  )
}
