"use client"

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import {
  Cable,
  FileText,
  FolderKanban,
  Info,
  Layers3,
  Loader2,
  MapPin,
  MessageSquareText,
  Minus,
  PenLine,
  Plus,
  RotateCcw,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SignaturePad } from "@/components/signature-pad"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { panelSurfaceClass, panelSurfaceStyle } from "@/components/shell/panel-surface"
import { MobileFilterPicker } from "@/features/manager/mobile-filters/picker-overlay"
import { useRepositorySnapshot } from "@/data/browser-store"
import { activeDomainsFrom, findComponent, findDomain } from "@/data/lookups"
import { saveLeaderDraft, submitLeaderDiary, useLeaderDiary } from "@/data/browser-store"
import { withSavingToast } from "@/lib/saving-toast"
import { addQuantities, parseQuantityInput } from "@/data/quantity"
import type { DiaryDraft, LeaderDiaryDetail } from "@/data/repository"
import { DataLoading } from "@/components/shell/data-loading"
import { LeaderMessage, LeaderStoreError } from "@/features/leader/leader-states"
import {
  ComponentIcon,
  DomainIcon,
  isDefaultSystemName,
} from "@/features/leader/system-icons"
import { he } from "@/i18n/he"
import { formatDateTime, formatQuantity, formatWorkDate } from "@/lib/format"
import { cn } from "cn"

const fieldClass =
  "h-[calc(2.25rem*1.1*1.1)] w-full min-w-0 rounded-md border border-border bg-card px-4 text-base text-foreground shadow-none outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-base"

const fieldGridClass = "grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-2"

export function LeaderDiaryPanel({
  diaryId,
  open,
  onOpenChange,
}: {
  diaryId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const desktop = useDesktop()
  const title = he.leader.home.title
  const body =
    open && diaryId ? (
      <DiaryPanelBody key={diaryId} diaryId={diaryId} onClose={() => onOpenChange(false)} />
    ) : null

  if (desktop) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className={cn(
            "w-full gap-0 overflow-hidden data-[side=left]:!max-w-[28.8rem]",
            panelSurfaceClass
          )}
          style={panelSurfaceStyle}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>
          {body}
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle swipeDirection="down">
      <DrawerContent className={cn("overflow-hidden", panelSurfaceClass)} style={panelSurfaceStyle}>
        <DrawerHeader className="sr-only">
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        {body}
      </DrawerContent>
    </Drawer>
  )
}

function DiaryPanelBody({ diaryId, onClose }: { diaryId: string; onClose: () => void }) {
  const query = useLeaderDiary(diaryId)
  if (query.status === "loading") {
    return <DataLoading framed={false} />
  }
  if (query.status === "error") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        <LeaderStoreError />
      </div>
    )
  }
  if (!query.data) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        <LeaderMessage title={he.leader.notFoundTitle} body={he.leader.notFoundBody} />
      </div>
    )
  }
  if (query.data.status !== "pending") {
    return <ReadOnlyDiary detail={query.data} />
  }
  return (
    <DiaryEditor
      key={query.data.id}
      teamLeaderId={query.teamLeaderId}
      detail={query.data}
      onSubmitted={onClose}
    />
  )
}

function PanelHeader({ detail }: { detail: LeaderDiaryDetail }) {
  return (
    <div className="shrink-0 px-4 py-3">
      <div className="grid grid-cols-[1rem_minmax(0,1fr)] items-center gap-x-2">
        <FileText className="size-4 justify-self-center text-muted-foreground" aria-hidden />
        <p className="truncate text-sm font-semibold text-foreground">
          {formatWorkDate(detail.workDate)}
        </p>
      </div>
    </div>
  )
}

function DiaryEditor({
  teamLeaderId,
  detail,
  onSubmitted,
}: {
  teamLeaderId: string
  detail: LeaderDiaryDetail
  onSubmitted: () => void
}) {
  const [draft, setDraft] = useState<DiaryDraft>(() => draftFromDetail(detail))
  const [reviewOpen, setReviewOpen] = useState(false)
  const [workerSheetOpen, setWorkerSheetOpen] = useState(false)
  const [itemSheetOpen, setItemSheetOpen] = useState(false)
  const [signatureSheetOpen, setSignatureSheetOpen] = useState(false)
  const [submitError, setSubmitError] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const draftRef = useRef(draft)
  const dirtyRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
      if (dirtyRef.current) void saveLeaderDraft(teamLeaderId, detail.id, draftRef.current)
    }
  }, [detail.id, teamLeaderId])

  const updateDraft = (next: DiaryDraft, immediate = false) => {
    draftRef.current = next
    dirtyRef.current = true
    setDraft(next)
    if (timerRef.current) window.clearTimeout(timerRef.current)
    if (immediate) {
      void saveLeaderDraft(teamLeaderId, detail.id, next)
      dirtyRef.current = false
      return
    }
    timerRef.current = window.setTimeout(() => {
      void saveLeaderDraft(teamLeaderId, detail.id, draftRef.current)
      dirtyRef.current = false
    }, 250)
  }

  const openReview = () => {
    if (submitting) return
    if (timerRef.current) window.clearTimeout(timerRef.current)
    dirtyRef.current = false
    setSubmitError(false)
    setReviewOpen(true)
    // Persist draft in the background; submit always sends the latest local draft.
    void saveLeaderDraft(teamLeaderId, detail.id, draftRef.current)
  }

  const confirmSubmit = async () => {
    if (submitting) return
    setSubmitting(true)
    dirtyRef.current = false
    if (timerRef.current) window.clearTimeout(timerRef.current)
    try {
      const result = await withSavingToast(
        () => submitLeaderDiary(teamLeaderId, detail.id, draftRef.current),
        {
          loading: he.feedback.submitting,
          success: (next) =>
            "unchanged" in next && next.unchanged ? false : he.leader.review.success,
          error: false,
        }
      )
      if (!result.ok) {
        setSubmitError(true)
        toast.error(he.leader.review.invalid)
        return
      }
      setReviewOpen(false)
      onSubmitted()
    } finally {
      setSubmitting(false)
    }
  }

  const overlayOpen = workerSheetOpen || itemSheetOpen || signatureSheetOpen || reviewOpen
  const signatureOnly = detail.signatureCaptureOnly
  const checkedOptions = detail.checkboxes.filter((option) =>
    draft.checkedIds.includes(option.checkboxId)
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader detail={detail} />
      <div
        className="min-h-0 flex-1 overflow-y-auto px-4 py-3 [&_input]:scroll-mb-24 [&_textarea]:scroll-mb-24"
        onFocus={(event) => {
          const target = event.target
          if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return
          window.setTimeout(() => target.scrollIntoView({ block: "center" }), 280)
        }}
      >
        <div className="flex flex-col gap-6 text-sm">
          {signatureOnly ? (
            <div className="rounded-md border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-center text-sm leading-6 text-amber-700 dark:text-amber-400">
              <p>{he.leader.form.signatureOnlyBanner}</p>
            </div>
          ) : null}
          <AssignmentFacts detail={detail} />
          <SectionDivider />
          {signatureOnly ? (
            <>
              <SectionShell icon={Users} title={he.leader.form.workersTitle}>
                {draft.workers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{he.leader.form.readOnlyWorkers}</p>
                ) : (
                  <p className="text-sm leading-5">
                    {draft.workers.map((worker, index) => (
                      <span key={worker.id}>
                        {index > 0 ? (
                          <span className="mx-1.5 text-muted-foreground">·</span>
                        ) : null}
                        {worker.fullName}
                      </span>
                    ))}
                  </p>
                )}
              </SectionShell>
              <SectionDivider />
              <SectionShell icon={Cable} title={he.leader.form.workTitle}>
                {draft.items.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{he.leader.form.readOnlyItems}</p>
                ) : (
                  <div className="overflow-hidden rounded-sm border border-border/60">
                    <table className="w-full table-fixed border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-border/60 bg-muted/40 text-muted-foreground">
                          <th className="px-2 py-1.5 text-start font-medium">
                            {he.leader.form.system}
                          </th>
                          <th className="px-2 py-1.5 text-start font-medium">
                            {he.leader.form.component}
                          </th>
                          <th className="px-2 py-1.5 text-start font-medium">
                            {he.leader.form.quantity}
                          </th>
                          <th className="px-2 py-1.5 text-start font-medium">
                            {he.leader.form.units}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {draft.items.map((item) => {
                          const view = detail.items.find((row) => row.id === item.id)
                          return (
                            <tr key={item.id} className="border-b border-border/40 last:border-b-0">
                              <td className="truncate px-2 py-2">{view?.domainName ?? "—"}</td>
                              <td className="truncate px-2 py-2">{view?.componentName ?? "—"}</td>
                              <td className="truncate px-2 py-2 tabular-nums">
                                {formatQuantity(item.quantity)}
                              </td>
                              <td className="truncate px-2 py-2">{view?.unit ?? "—"}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionShell>
              <SectionDivider />
              <SectionShell icon={Info} title={he.leader.form.checksTitle}>
                {checkedOptions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{he.leader.form.readOnlyChecks}</p>
                ) : (
                  <p className="text-sm leading-5">
                    {checkedOptions.map((option, index) => (
                      <span key={option.checkboxId}>
                        {index > 0 ? (
                          <span className="mx-1.5 text-muted-foreground">·</span>
                        ) : null}
                        {option.label}
                      </span>
                    ))}
                  </p>
                )}
              </SectionShell>
              <SectionDivider />
              <SectionShell icon={MessageSquareText} title={he.leader.form.notesTitle}>
                <p className="text-sm leading-5">
                  {draft.notes.trim() || he.leader.form.readOnlyNotes}
                </p>
              </SectionShell>
            </>
          ) : (
            <>
              <WorkerFields
                workers={draft.workers}
                sheetOpen={workerSheetOpen}
                onSheetOpenChange={setWorkerSheetOpen}
                onChange={(workers) => updateDraft({ ...draft, workers }, true)}
              />
              <SectionDivider />
              <ComponentList
                items={draft.items}
                onChange={(items) => updateDraft({ ...draft, items }, true)}
                onOpenChange={setItemSheetOpen}
              />
              <SectionDivider />
              <CheckboxFields
                options={detail.checkboxes}
                checkedIds={draft.checkedIds}
                onChange={(checkedIds) => updateDraft({ ...draft, checkedIds }, true)}
              />
              <SectionDivider />
              <NotesSection
                notes={draft.notes}
                onChange={(notes) => updateDraft({ ...draft, notes })}
              />
            </>
          )}
          <SectionDivider />
          <SignatureSection
            name={draft.siteManagerName}
            signatureDataUrl={draft.siteManagerSignatureDataUrl}
            sheetOpen={signatureSheetOpen}
            onSheetOpenChange={setSignatureSheetOpen}
            onChange={(siteManagerName, siteManagerSignatureDataUrl) =>
              updateDraft({ ...draft, siteManagerName, siteManagerSignatureDataUrl }, true)
            }
          />
        </div>
      </div>

      {overlayOpen ? null : (
        <div className="shrink-0 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button
            type="button"
            size="touch"
            className="w-full touch-manipulation"
            onClick={openReview}
          >
            {he.leader.form.submit}
          </Button>
        </div>
      )}

      <ReviewSheet
        open={reviewOpen}
        detail={detail}
        draft={draft}
        submitError={submitError}
        submitting={submitting}
        onOpenChange={setReviewOpen}
        onConfirm={confirmSubmit}
      />
    </div>
  )
}

function AssignmentFacts({ detail }: { detail: LeaderDiaryDetail }) {
  const technician = detail.accompanyingTechnicianName.trim()
    ? `${detail.accompanyingTechnicianName}${
        detail.accompanyingTechnicianPhone.trim()
          ? ` · ${detail.accompanyingTechnicianPhone}`
          : ""
      }`
    : he.manager.diaries.technicianNone
  return (
    <ul className="flex flex-col gap-2.5">
      <FactRow icon={MapPin} label={he.leader.form.site} value={detail.siteName || "—"} />
      <FactRow icon={Layers3} label={he.leader.form.subSite} value={detail.subSiteName || "—"} />
      <FactRow
        icon={FolderKanban}
        label={he.manager.diaries.project}
        value={detail.projectName || "—"}
      />
      <FactRow icon={Wrench} label={he.manager.diaries.technician} value={technician} />
    </ul>
  )
}

function FactRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon
  label: string
  value: string
}) {
  return (
    <li className="min-w-0">
      <div className={fieldGridClass}>
        <FieldLead icon={Icon} />
        <div className="min-w-0">
          <div className="mb-0.5 truncate text-[11px] text-muted-foreground">{label}</div>
          <p className="truncate text-sm font-medium">{value}</p>
        </div>
      </div>
    </li>
  )
}

function WorkerFields({
  workers,
  sheetOpen,
  onSheetOpenChange,
  onChange,
}: {
  workers: DiaryDraft["workers"]
  sheetOpen: boolean
  onSheetOpenChange: (open: boolean) => void
  onChange: (workers: DiaryDraft["workers"]) => void
}) {
  const [name, setName] = useState("")
  const named = workers.map((worker) => worker.fullName.trim()).filter(Boolean)

  const openSheet = () => {
    setName("")
    onSheetOpenChange(true)
  }

  const saveWorker = () => {
    const fullName = name.trim()
    if (!fullName) return
    onChange([...workers, { id: crypto.randomUUID(), fullName }])
    onSheetOpenChange(false)
  }

  return (
    <>
      <SectionShell icon={Users} title={he.leader.form.workersTitle}>
        <SectionAddButton label={he.leader.form.addWorkerButton} onClick={openSheet} />
        {named.length === 0 ? (
          <p className="text-xs text-muted-foreground">{he.leader.form.readOnlyWorkers}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {workers.map((worker) => {
              const label = worker.fullName.trim()
              if (!label) return null
              return (
                <li key={worker.id} className="flex items-center gap-2 py-1">
                  <span className="min-w-0 flex-1 truncate text-sm leading-5">{label}</span>
                  <button
                    type="button"
                    className="pressable inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground"
                    aria-label={he.leader.remove}
                    onClick={() => onChange(workers.filter((item) => item.id !== worker.id))}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </SectionShell>

      <MobileFilterPicker
        open={sheetOpen}
        title={he.leader.form.addWorker}
        onClose={() => onSheetOpenChange(false)}
        footer={
          <div className="shrink-0 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button
              type="button"
              size="touch"
              className="w-full"
              disabled={!name.trim()}
              onClick={saveWorker}
            >
              {he.manager.save}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3 px-4 py-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-foreground">
              {he.leader.form.workerName}
            </span>
            <Input
              autoFocus={sheetOpen}
              value={name}
              maxLength={80}
              placeholder={he.leader.form.workerName}
              className={fieldClass}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return
                event.preventDefault()
                saveWorker()
              }}
            />
          </label>
        </div>
      </MobileFilterPicker>
    </>
  )
}

function ComponentList({
  items,
  onChange,
  onOpenChange,
}: {
  items: DiaryDraft["items"]
  onChange: (items: DiaryDraft["items"]) => void
  onOpenChange: (open: boolean) => void
}) {
  const snapshot = useRepositorySnapshot()
  const db = snapshot.status === "ready" ? snapshot.db : null
  const [editingId, setEditingId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const rows = items.flatMap((item) => {
    const component = db ? findComponent(db, item.componentId) : null
    const domain = component && db ? findDomain(db, component.domainId) : null
    if (!component || !domain) return []
    return [
      {
        id: item.id,
        domainName: domain.name,
        componentName: component.name,
        quantity: item.quantity,
        unit: component.unit,
      },
    ]
  })

  const setSheet = (next: boolean, itemId: string | null = null) => {
    setEditingId(itemId)
    setOpen(next)
    onOpenChange(next)
  }

  return (
    <SectionShell icon={Cable} title={he.leader.form.workTitle}>
      <SectionAddButton
        label={he.leader.form.addItemsButton}
        onClick={() => setSheet(true, null)}
      />
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">{he.leader.form.noComponents}</p>
      ) : (
        <div className="overflow-hidden rounded-sm border border-border/60">
          <table className="w-full table-fixed border-collapse text-xs">
            <colgroup>
              <col className="w-[28%]" />
              <col className="w-[28%]" />
              <col className="w-[18%]" />
              <col className="w-[16%]" />
              <col className="w-[10%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-border/60 bg-muted/40 text-muted-foreground">
                <th className="px-2 py-1.5 text-start font-medium">{he.leader.form.system}</th>
                <th className="px-2 py-1.5 text-start font-medium">{he.leader.form.component}</th>
                <th className="px-2 py-1.5 text-start font-medium">{he.leader.form.quantity}</th>
                <th className="px-2 py-1.5 text-start font-medium">{he.leader.form.units}</th>
                <th className="px-1 py-1.5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border/40 last:border-b-0">
                  <td className="truncate px-2 py-2">
                    <button
                      type="button"
                      className="pressable block w-full truncate text-start"
                      onClick={() => setSheet(true, row.id)}
                    >
                      {row.domainName}
                    </button>
                  </td>
                  <td className="truncate px-2 py-2">
                    <button
                      type="button"
                      className="pressable block w-full truncate text-start"
                      onClick={() => setSheet(true, row.id)}
                    >
                      {row.componentName}
                    </button>
                  </td>
                  <td className="truncate px-2 py-2 tabular-nums">
                    {formatQuantity(row.quantity)}
                  </td>
                  <td className="truncate px-2 py-2">{row.unit}</td>
                  <td className="px-1 py-1">
                    <button
                      type="button"
                      className="pressable inline-flex size-7 items-center justify-center rounded-md text-muted-foreground"
                      aria-label={he.leader.remove}
                      onClick={() => onChange(items.filter((entry) => entry.id !== row.id))}
                    >
                      <X className="size-3" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ItemSheet
        key={open ? (editingId ?? "add") : "closed"}
        open={open}
        editingId={editingId}
        items={items}
        onOpenChange={(next) => setSheet(next, next ? editingId : null)}
        onChange={onChange}
      />
    </SectionShell>
  )
}

/** "" / "0" → 0, valid positive amount → number, anything else → null. */
function parseSheetQuantity(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".")
  if (trimmed === "" || /^0+(\.0{1,2})?$/.test(trimmed)) return 0
  return parseQuantityInput(trimmed)
}

function plainQuantity(value: number) {
  return String(Math.round(value * 100) / 100)
}

/** Returns the next raw quantity, or null when the +1 would exceed the allowed maximum. */
function stepQuantity(raw: string, direction: 1 | -1): string | null {
  const current = parseSheetQuantity(raw)
  if (current === null) return direction === 1 ? "1" : "0"
  if (direction === 1) {
    if (current === 0) return "1"
    const sum = addQuantities(current, 1)
    return sum === null ? null : plainQuantity(sum)
  }
  if (current <= 1) return "0"
  return plainQuantity((Math.round(current * 100) - 100) / 100)
}

function orderDomains<T extends { name: string }>(list: T[]) {
  // Fire detection first (default); the rest keep their Hebrew alphabetical order.
  return [...list].sort(
    (a, b) => Number(isDefaultSystemName(b.name)) - Number(isDefaultSystemName(a.name))
  )
}

function ItemSheet({
  open,
  editingId,
  items,
  onOpenChange,
  onChange,
}: {
  open: boolean
  editingId: string | null
  items: DiaryDraft["items"]
  onOpenChange: (open: boolean) => void
  onChange: (items: DiaryDraft["items"]) => void
}) {
  const snapshot = useRepositorySnapshot()
  const db = snapshot.status === "ready" ? snapshot.db : null
  const domains = db ? orderDomains(activeDomainsFrom(db)) : []
  const editing = items.find((item) => item.id === editingId) ?? null
  const editingDomainId =
    editing && db ? (findComponent(db, editing.componentId)?.domainId ?? null) : null
  const defaultDomainId = domains[0]?.id ?? ""

  const [domainChoice, setDomainChoice] = useState<string | null>(null)
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((item) => [item.componentId, plainQuantity(item.quantity)]))
  )
  const [message, setMessage] = useState<"invalid" | "limit" | null>(null)

  const domainId =
    [domainChoice, editingDomainId, defaultDomainId].find(
      (id) => id && domains.some((item) => item.id === id)
    ) ?? ""
  const domain = domains.find((item) => item.id === domainId) ?? null

  const setRaw = (componentId: string, raw: string) => {
    setQuantities((previous) => ({ ...previous, [componentId]: raw }))
    setMessage(null)
  }

  const step = (componentId: string, direction: 1 | -1) => {
    const next = stepQuantity(quantities[componentId] ?? "0", direction)
    if (next === null) {
      setMessage("limit")
      return
    }
    setRaw(componentId, next)
  }

  const hasAnySelection = Object.values(quantities).some(
    (raw) => (parseSheetQuantity(raw) ?? 1) > 0
  )

  const resetAll = () => {
    setQuantities((previous) =>
      Object.fromEntries(Object.keys(previous).map((componentId) => [componentId, "0"]))
    )
    setDomainChoice(null)
    setMessage(null)
    // Reset is immediate: also clear the items already saved on the diary.
    if (items.length > 0) onChange([])
  }

  const commit = () => {
    const next: DiaryDraft["items"] = []
    const handled = new Set<string>()
    for (const item of items) {
      handled.add(item.componentId)
      const raw = quantities[item.componentId]
      const quantity = raw === undefined ? item.quantity : parseSheetQuantity(raw)
      if (quantity === null) {
        setMessage("invalid")
        return
      }
      if (quantity > 0) next.push({ ...item, quantity })
    }
    for (const [componentId, raw] of Object.entries(quantities)) {
      if (handled.has(componentId)) continue
      const quantity = parseSheetQuantity(raw)
      if (quantity === null) {
        setMessage("invalid")
        return
      }
      if (quantity > 0) next.push({ id: crypto.randomUUID(), componentId, quantity })
    }
    const unchanged =
      next.length === items.length &&
      next.every((item, index) => {
        const before = items[index]
        return before && before.id === item.id && before.quantity === item.quantity
      })
    if (!unchanged) onChange(next)
    onOpenChange(false)
  }

  return (
    <MobileFilterPicker
      open={open}
      title={editing ? he.leader.edit : he.leader.form.addItem}
      onClose={() => onOpenChange(false)}
      headerAction={
        <button
          type="button"
          disabled={!hasAnySelection}
          className="pressable inline-flex h-8 shrink-0 touch-manipulation items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground outline-none disabled:opacity-40"
          onClick={resetAll}
        >
          <RotateCcw className="size-3.5" aria-hidden />
          {he.leader.form.resetSelections}
        </button>
      }
      footer={
        <div className="flex shrink-0 flex-col gap-2 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {message ? (
            <p className="text-sm leading-6 text-muted-foreground" aria-live="polite">
              {message === "limit" ? he.leader.form.quantityLimit : he.leader.form.quantityInvalid}
            </p>
          ) : null}
          <Button type="button" size="touch" className="w-full" onClick={commit}>
            {editing ? he.manager.save : he.leader.form.addComponent}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5 px-4 py-3">
        <section className="flex flex-col gap-2.5">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground">
            {he.leader.form.systemType}
          </h3>
          {domains.length === 0 ? (
            <p className="text-sm text-muted-foreground">{he.manager.empty}</p>
          ) : (
            <div
              className="grid grid-cols-2 gap-3"
              role="radiogroup"
              aria-label={he.leader.form.systemType}
            >
              {domains.map((item) => {
                const selected = item.id === domainId
                const picked = item.components.filter(
                  (component) => (parseSheetQuantity(quantities[component.id] ?? "") ?? 0) > 0
                ).length
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={cn(
                      "pressable relative flex min-h-24 touch-manipulation flex-col items-center justify-center gap-2 rounded-xl border px-3 py-3 text-center text-base font-semibold leading-5",
                      selected
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-card text-foreground"
                    )}
                    onClick={() => setDomainChoice(item.id)}
                  >
                    <DomainIcon name={item.name} className="size-7" aria-hidden />
                    <span className="min-w-0 max-w-full break-words">{item.name}</span>
                    {picked > 0 ? (
                      <span className="absolute end-2 top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-white">
                        {picked}
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-2.5">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground">
            {he.leader.form.componentsLabel}
          </h3>
          {domain && domain.components.length > 0 ? (
            <ul className="flex flex-col gap-2.5">
              {domain.components.map((component) => (
                <ComponentQuantityRow
                  key={component.id}
                  name={component.name}
                  unit={component.unit}
                  raw={quantities[component.id] ?? "0"}
                  onRawChange={(raw) => setRaw(component.id, raw)}
                  onStep={(direction) => step(component.id, direction)}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {domain ? he.leader.form.noComponentsInSystem : he.leader.form.chooseDomain}
            </p>
          )}
        </section>
      </div>
    </MobileFilterPicker>
  )
}

function ComponentQuantityRow({
  name,
  unit,
  raw,
  onRawChange,
  onStep,
}: {
  name: string
  unit: string
  raw: string
  onRawChange: (raw: string) => void
  onStep: (direction: 1 | -1) => void
}) {
  const quantity = parseSheetQuantity(raw)
  const active = (quantity ?? 0) > 0
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5",
        active ? "border-primary/50" : "border-border"
      )}
    >
      <ComponentIcon name={name} className="size-5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold leading-5">{name}</p>
        {unit ? <p className="text-xs text-muted-foreground">{unit}</p> : null}
      </div>
      <button
        type="button"
        className="pressable inline-flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-xl bg-primary text-white outline-none [&_svg]:stroke-white [&_svg]:text-white"
        aria-label={`${he.leader.form.increase}: ${name}`}
        onClick={() => onStep(1)}
      >
        <Plus className="size-5" aria-hidden />
      </button>
      <input
        inputMode="decimal"
        value={raw === "" ? "0" : raw}
        aria-label={name}
        aria-invalid={quantity === null}
        className={cn(
          "h-11 w-14 min-w-0 shrink-0 rounded-md bg-transparent text-center text-xl font-semibold tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          quantity === null && "text-destructive"
        )}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => onRawChange(event.target.value.replace(/[^\d.,]/g, "").slice(0, 7))}
      />
      <button
        type="button"
        disabled={!active}
        className="pressable inline-flex size-10 shrink-0 touch-manipulation items-center justify-center rounded-full border border-border text-muted-foreground outline-none disabled:opacity-40"
        aria-label={`${he.leader.form.decrease}: ${name}`}
        onClick={() => onStep(-1)}
      >
        <Minus className="size-4" aria-hidden />
      </button>
    </li>
  )
}

function CheckboxFields({
  options,
  checkedIds,
  onChange,
}: {
  options: LeaderDiaryDetail["checkboxes"]
  checkedIds: string[]
  onChange: (checkedIds: string[]) => void
}) {
  return (
    <SectionShell icon={Info} title={he.leader.form.checksTitle}>
      <ul className="flex flex-col">
        {options.map((option) => {
          const checked = checkedIds.includes(option.checkboxId)
          return (
            <li key={option.checkboxId}>
              <button
                type="button"
                aria-pressed={checked}
                className="flex min-h-10 w-full items-center gap-3 py-1.5 text-start text-sm"
                onClick={() =>
                  onChange(
                    checked
                      ? checkedIds.filter((id) => id !== option.checkboxId)
                      : [...checkedIds, option.checkboxId]
                  )
                }
              >
                <span
                  className={cn(
                    "inline-flex size-4 shrink-0 items-center justify-center rounded-full border",
                    checked ? "border-primary" : "border-muted-foreground/50"
                  )}
                  aria-hidden
                >
                  {checked ? <span className="size-2 rounded-full bg-primary" /> : null}
                </span>
                <span className={cn("min-w-0 flex-1 leading-5", checked && "font-medium")}>
                  {option.label}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </SectionShell>
  )
}

function NotesSection({
  notes,
  onChange,
}: {
  notes: string
  onChange: (value: string) => void
}) {
  return (
    <SectionShell icon={MessageSquareText} title={he.leader.form.notesTitle}>
      <textarea
        value={notes}
        maxLength={2000}
        placeholder={he.leader.form.notesPlaceholder}
        className="min-h-24 w-full rounded-md border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        onChange={(event) => onChange(event.target.value)}
      />
    </SectionShell>
  )
}

function SignatureSection({
  name,
  signatureDataUrl,
  sheetOpen,
  onSheetOpenChange,
  onChange,
}: {
  name: string
  signatureDataUrl: string | null
  sheetOpen: boolean
  onSheetOpenChange: (open: boolean) => void
  onChange: (name: string, signatureDataUrl: string | null) => void
}) {
  const [draftName, setDraftName] = useState(name)
  const [draftSignature, setDraftSignature] = useState<string | null>(signatureDataUrl)
  const [padKey, setPadKey] = useState(0)
  const hasSignature = Boolean(name.trim() && signatureDataUrl)

  const openSheet = () => {
    setDraftName(name)
    setDraftSignature(signatureDataUrl)
    setPadKey((value) => value + 1)
    onSheetOpenChange(true)
  }

  const canSave = Boolean(draftName.trim() && draftSignature)

  return (
    <>
      <SectionShell icon={PenLine} title={he.leader.form.signatureTitle}>
        <SectionAddButton
          label={hasSignature ? he.leader.form.signatureEdit : he.leader.form.signatureAdd}
          onClick={openSheet}
        />
        <SignaturePreview
          name={name}
          signatureDataUrl={signatureDataUrl}
          emptyLabel={he.leader.form.readOnlySignature}
        />
      </SectionShell>

      <MobileFilterPicker
        open={sheetOpen}
        title={he.leader.form.signatureTitle}
        onClose={() => onSheetOpenChange(false)}
        footer={
          <div className="flex shrink-0 flex-col gap-2 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button
              type="button"
              size="touch"
              className="w-full"
              disabled={!canSave}
              onClick={() => {
                if (!canSave || !draftSignature) return
                onChange(draftName.trim(), draftSignature)
                onSheetOpenChange(false)
              }}
            >
              {he.leader.form.signatureSave}
            </Button>
            {hasSignature ? (
              <Button
                type="button"
                size="touch"
                variant="outline"
                className="w-full"
                onClick={() => {
                  onChange("", null)
                  onSheetOpenChange(false)
                }}
              >
                {he.leader.form.signatureClearAll}
              </Button>
            ) : null}
          </div>
        }
      >
        <div className="flex flex-col gap-4 px-4 py-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              {he.leader.form.signatureNameLabel}
            </span>
            <Input
              autoFocus
              value={draftName}
              maxLength={80}
              placeholder={he.leader.form.signatureNamePlaceholder}
              className={fieldClass}
              onChange={(event) => setDraftName(event.target.value)}
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              {he.leader.form.signaturePadLabel}
            </span>
            <SignaturePad
              key={padKey}
              ariaLabel={he.leader.form.signaturePadLabel}
              clearLabel={he.leader.form.signatureClearPad}
              initialDataUrl={draftSignature}
              onChange={setDraftSignature}
            />
          </div>
        </div>
      </MobileFilterPicker>
    </>
  )
}

function SignaturePreview({
  name,
  signatureDataUrl,
  emptyLabel,
}: {
  name: string
  signatureDataUrl: string | null
  emptyLabel: string
}) {
  const trimmed = name.trim()
  if (!trimmed || !signatureDataUrl) {
    return <p className="text-xs text-muted-foreground">{emptyLabel}</p>
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm leading-5 font-medium">{trimmed}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={signatureDataUrl}
        alt={he.leader.form.signatureTitle}
        className="h-16 w-full max-w-xs rounded-md border border-border/60 bg-card object-contain"
      />
    </div>
  )
}

function ReviewSheet({
  open,
  detail,
  draft,
  submitError,
  submitting = false,
  onOpenChange,
  onConfirm,
}: {
  open: boolean
  detail: LeaderDiaryDetail
  draft: DiaryDraft
  submitError: boolean
  submitting?: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  const snapshot = useRepositorySnapshot()
  const db = snapshot.status === "ready" ? snapshot.db : null
  const workers = draft.workers.map((worker) => worker.fullName.trim()).filter(Boolean)
  const items = draft.items.flatMap((item) => {
    const component = db ? findComponent(db, item.componentId) : null
    const domain = component && db ? findDomain(db, component.domainId) : null
    if (!component || !domain) return []
    return [
      {
        id: item.id,
        domainName: domain.name,
        componentName: component.name,
        quantity: item.quantity,
        unit: component.unit,
      },
    ]
  })
  const checks = detail.checkboxes.filter((option) =>
    draft.checkedIds.includes(option.checkboxId)
  )
  const notes = draft.notes.trim()
  const signatureName = draft.siteManagerName.trim()
  const signatureDataUrl = draft.siteManagerSignatureDataUrl

  return (
    <MobileFilterPicker
      open={open}
      title={he.leader.review.title}
      showClose={false}
      onClose={() => {
        if (submitting) return
        onOpenChange(false)
      }}
      footer={
        <div className="flex shrink-0 flex-col gap-2 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <p className="text-sm leading-6 text-muted-foreground">{he.leader.review.warning}</p>
          {submitError ? (
            <p className="text-sm leading-6 text-muted-foreground">{he.leader.review.invalid}</p>
          ) : null}
          <Button
            type="button"
            size="touch"
            className="w-full touch-manipulation"
            disabled={submitting}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onConfirm()
            }}
          >
            {submitting ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {he.feedback.submitting}
              </span>
            ) : (
              he.leader.review.confirm
            )}
          </Button>
          <Button
            type="button"
            size="touch"
            variant="outline"
            className="w-full touch-manipulation"
            disabled={submitting}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onOpenChange(false)
            }}
          >
            {he.leader.review.cancel}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6 px-4 py-3 text-sm">
        <div className="grid grid-cols-[1rem_minmax(0,1fr)] items-center gap-x-2">
          <FileText className="size-4 justify-self-center text-muted-foreground" aria-hidden />
          <p className="truncate text-sm font-semibold text-foreground">
            {formatWorkDate(detail.workDate)}
          </p>
        </div>

        <ul className="flex flex-col gap-2.5">
          <FactRow icon={MapPin} label={he.leader.form.site} value={detail.siteName || "—"} />
          <FactRow icon={Layers3} label={he.leader.form.subSite} value={detail.subSiteName || "—"} />
          <FactRow
            icon={FolderKanban}
            label={he.manager.diaries.project}
            value={detail.projectName || "—"}
          />
        </ul>

        <SectionDivider />

        <SectionShell icon={Users} title={he.leader.form.workersTitle}>
          {workers.length === 0 ? (
            <p className="text-xs text-muted-foreground">{he.leader.review.noWorkers}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {workers.map((name, index) => (
                <li key={`${name}-${index}`} className="py-1 text-sm leading-5">
                  {name}
                </li>
              ))}
            </ul>
          )}
        </SectionShell>

        <SectionDivider />

        <SectionShell icon={Cable} title={he.leader.form.workTitle}>
          {items.length === 0 ? (
            <p className="text-xs text-muted-foreground">{he.leader.review.noItems}</p>
          ) : (
            <div className="overflow-hidden rounded-sm border border-border/60">
              <table className="w-full table-fixed border-collapse text-xs">
                <colgroup>
                  <col className="w-[30%]" />
                  <col className="w-[30%]" />
                  <col className="w-[20%]" />
                  <col className="w-[20%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border/60 bg-muted/40 text-muted-foreground">
                    <th className="px-2 py-1.5 text-start font-medium">{he.leader.form.system}</th>
                    <th className="px-2 py-1.5 text-start font-medium">
                      {he.leader.form.component}
                    </th>
                    <th className="px-2 py-1.5 text-start font-medium">
                      {he.leader.form.quantity}
                    </th>
                    <th className="px-2 py-1.5 text-start font-medium">{he.leader.form.units}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-b border-border/40 last:border-b-0">
                      <td className="truncate px-2 py-2">{item.domainName}</td>
                      <td className="truncate px-2 py-2">{item.componentName}</td>
                      <td className="truncate px-2 py-2 tabular-nums">
                        {formatQuantity(item.quantity)}
                      </td>
                      <td className="truncate px-2 py-2">{item.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionShell>

        <SectionDivider />

        <SectionShell icon={Info} title={he.leader.form.checksTitle}>
          {checks.length === 0 ? (
            <p className="text-xs text-muted-foreground">{he.leader.review.noChecks}</p>
          ) : (
            <ul className="flex flex-col">
              {checks.map((option) => (
                <li
                  key={option.checkboxId}
                  className="flex min-h-10 items-center gap-3 py-1.5 text-sm"
                >
                  <span
                    className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-primary"
                    aria-hidden
                  >
                    <span className="size-2 rounded-full bg-primary" />
                  </span>
                  <span className="min-w-0 flex-1 leading-5 font-medium">{option.label}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionShell>

        <SectionDivider />

        <SectionShell icon={MessageSquareText} title={he.leader.form.notesTitle}>
          <p className="text-sm leading-5">{notes || he.leader.review.noNotes}</p>
        </SectionShell>

        <SectionDivider />

        <SectionShell icon={PenLine} title={he.leader.form.signatureTitle}>
          <SignaturePreview
            name={signatureName}
            signatureDataUrl={signatureDataUrl}
            emptyLabel={he.leader.review.noSignature}
          />
        </SectionShell>
      </div>
    </MobileFilterPicker>
  )
}

function ReadOnlyDiary({ detail }: { detail: LeaderDiaryDetail }) {
  const checks = detail.checkboxes.filter((option) => option.checked)
  const cancelled = detail.status === "cancelled"
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader detail={detail} />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div className="flex flex-col gap-6 text-sm">
          <div
            className={cn(
              "rounded-md border px-3 py-2.5 text-center text-sm leading-6",
              cancelled
                ? "border-border bg-muted text-muted-foreground"
                : "border-emerald-500/25 bg-emerald-500/10 text-emerald-500"
            )}
          >
            <p>
              {cancelled ? he.leader.form.cancelledBanner : he.leader.form.submittedBanner}
            </p>
            {detail.submittedAt ? (
              <p>
                {he.leader.form.submittedOn} - {formatDateTime(detail.submittedAt)}
              </p>
            ) : null}
          </div>
          <AssignmentFacts detail={detail} />
          <SectionDivider />
          <SectionShell icon={Users} title={he.leader.form.workersTitle}>
            {detail.workers.length === 0 ? (
              <p className="text-xs text-muted-foreground">{he.leader.form.readOnlyWorkers}</p>
            ) : (
              <p className="text-sm leading-5">
                {detail.workers.map((worker, index) => (
                  <span key={worker.id}>
                    {index > 0 ? (
                      <span className="mx-1.5 text-muted-foreground">·</span>
                    ) : null}
                    {worker.fullName}
                  </span>
                ))}
              </p>
            )}
          </SectionShell>
          <SectionDivider />
          <SectionShell icon={Cable} title={he.leader.form.workTitle}>
            {detail.items.length === 0 ? (
              <p className="text-xs text-muted-foreground">{he.leader.form.readOnlyItems}</p>
            ) : (
              <div className="overflow-hidden rounded-sm border border-border/60">
                <table className="w-full table-fixed border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border/60 bg-muted/40 text-muted-foreground">
                      <th className="px-2 py-1.5 text-start font-medium">
                        {he.leader.form.system}
                      </th>
                      <th className="px-2 py-1.5 text-start font-medium">
                        {he.leader.form.component}
                      </th>
                      <th className="px-2 py-1.5 text-start font-medium">
                        {he.leader.form.quantity}
                      </th>
                      <th className="px-2 py-1.5 text-start font-medium">
                        {he.leader.form.units}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.items.map((item) => (
                      <tr key={item.id} className="border-b border-border/40 last:border-b-0">
                        <td className="truncate px-2 py-2">{item.domainName}</td>
                        <td className="truncate px-2 py-2">{item.componentName}</td>
                        <td className="truncate px-2 py-2 tabular-nums">
                          {formatQuantity(item.quantity)}
                        </td>
                        <td className="truncate px-2 py-2">{item.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionShell>
          <SectionDivider />
          <SectionShell icon={Info} title={he.leader.form.checksTitle}>
            {checks.length === 0 ? (
              <p className="text-xs text-muted-foreground">{he.leader.form.readOnlyChecks}</p>
            ) : (
              <p className="text-sm leading-5">
                {checks.map((option, index) => (
                  <span key={option.checkboxId}>
                    {index > 0 ? (
                      <span className="mx-1.5 text-muted-foreground">·</span>
                    ) : null}
                    {option.label}
                  </span>
                ))}
              </p>
            )}
          </SectionShell>
          <SectionDivider />
          <SectionShell icon={MessageSquareText} title={he.leader.form.notesTitle}>
            <p className="text-sm leading-5">
              {detail.notes.trim() || he.leader.form.readOnlyNotes}
            </p>
          </SectionShell>
          <SectionDivider />
          <SectionShell icon={PenLine} title={he.leader.form.signatureTitle}>
            <SignaturePreview
              name={detail.siteManagerName ?? ""}
              signatureDataUrl={detail.siteManagerSignatureDataUrl}
              emptyLabel={he.leader.form.readOnlySignature}
            />
          </SectionShell>
        </div>
      </div>
    </div>
  )
}

function SectionShell({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: LucideIcon
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex min-w-0 items-center gap-2">
        <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <h3 className="min-w-0 flex-1 truncate text-[11px] font-semibold tracking-wide text-muted-foreground">
          {title}
        </h3>
        {action}
      </div>
      <div className="min-w-0 ps-[calc(0.875rem+0.5rem)]">{children}</div>
    </section>
  )
}

function SectionDivider() {
  return <div className="mx-8 my-1 h-px bg-border/40" aria-hidden />
}

/** Wide, softened-orange "add data" button shown under a section title. */
function SectionAddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="pressable mb-2.5 flex h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-lg border border-dashed border-primary/45 bg-primary/10 text-sm font-semibold text-primary/85 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      onClick={onClick}
    >
      <Plus className="size-4" aria-hidden />
      {label}
    </button>
  )
}

function FieldLead({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="relative inline-flex size-4 shrink-0 items-center justify-center justify-self-center">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
    </span>
  )
}

function draftFromDetail(detail: LeaderDiaryDetail): DiaryDraft {
  return {
    workers: detail.workers.map((worker) => ({
      id: worker.id,
      fullName: worker.fullName,
    })),
    items: detail.items.map((item) => ({
      id: item.id,
      componentId: item.componentId,
      quantity: item.quantity,
    })),
    checkedIds: detail.checkboxes
      .filter((option) => option.checked)
      .map((option) => option.checkboxId),
    notes: detail.notes,
    siteManagerName: detail.siteManagerName ?? "",
    siteManagerSignatureDataUrl: detail.siteManagerSignatureDataUrl ?? null,
  }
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
