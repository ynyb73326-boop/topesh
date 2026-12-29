"use client"

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import {
  Building2,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  FileText,
  FolderKanban,
  Layers3,
  MapPin,
  UserRound,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import { DateRangeFlow } from "@/components/date-range-flow"
import { HebrewDatePicker } from "@/components/hebrew-date-picker"
import { PanelNoticeBanner, PanelNoticeProvider, usePanelNotice } from "@/components/panel-notice"
import { panelSurfaceClass, panelSurfaceStyle } from "@/components/shell/panel-surface"
import { MobileFilterPicker } from "@/features/manager/mobile-filters/picker-overlay"
import { filterLabeledOptions, OptionSearchField } from "@/features/manager/mobile-filters/option-search"
import { toast } from "sonner"
import { createManagerDiariesForDates, createManagerDiary } from "@/data/browser-store"
import { withSavingToast } from "@/lib/saving-toast"
import type { MockDb } from "@/data/seed"
import { he } from "@/i18n/he"
import { formatWorkDateNumeric, jerusalemToday } from "@/lib/format"
import { sortSelectOptions } from "@/lib/sort"
import { cn } from "cn"

const editorInputClass =
  "h-10 w-full min-w-0 rounded-md border border-border bg-muted px-4 text-right text-base text-foreground shadow-none outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-[#222228]"

type CreateField =
  | "leader"
  | "workDate"
  | "company"
  | "customer"
  | "site"
  | "project"
  | "subSite"
  | "workOrder"

export function DiaryCreatePanel({
  db,
  open,
  onOpenChange,
  fixedTeamLeaderId,
}: {
  db: MockDb
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When set (team leader self-create), hide the leader picker and lock the assignee. */
  fixedTeamLeaderId?: string
}) {
  const desktop = useDesktop()
  const title = he.manager.panel.createDiary
  const body = open ? (
    <PanelNoticeProvider>
      <CreateForm
        key={String(open)}
        db={db}
        fixedTeamLeaderId={fixedTeamLeaderId}
        onCreated={() => onOpenChange(false)}
      />
    </PanelNoticeProvider>
  ) : null
  if (desktop) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className={cn("w-full gap-0 overflow-hidden data-[side=left]:!max-w-[28.8rem]", panelSurfaceClass)}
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
      <DrawerContent
        className={cn(
          "overflow-hidden",
          panelSurfaceClass
        )}
        style={panelSurfaceStyle}
      >
        <DrawerHeader className="sr-only">
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        {body}
      </DrawerContent>
    </Drawer>
  )
}

function CreateForm({
  db,
  onCreated,
  fixedTeamLeaderId,
}: {
  db: MockDb
  onCreated?: () => void
  fixedTeamLeaderId?: string
}) {
  const notice = usePanelNotice()
  const leaders = db.users.filter((user) => user.role === "teamLeader" && user.isActive)
  const technicians = db.technicians.filter((item) => item.isActive)
  const companies = db.companies.filter((item) => item.isActive)
  const customers = db.customers.filter((item) => item.isActive)
  const sites = db.sites.filter((item) => item.isActive)
  const orderRef = useRef<HTMLInputElement>(null)
  const [leaderId, setLeaderId] = useState(fixedTeamLeaderId ?? "")
  const [technicianId, setTechnicianId] = useState("")
  const [workDate, setWorkDate] = useState(jerusalemToday())
  const [companyId, setCompanyId] = useState("")
  const [customerId, setCustomerId] = useState("")
  const [siteId, setSiteId] = useState("")
  const [subSiteName, setSubSiteName] = useState("")
  const [projectName, setProjectName] = useState("")
  const [workOrder, setWorkOrder] = useState("")
  const [showMissing, setShowMissing] = useState(false)
  const [creating, setCreating] = useState(false)
  const [rangeDates, setRangeDates] = useState<string[] | null>(null)
  const [rangeOpen, setRangeOpen] = useState(false)
  const lockLeader = Boolean(fixedTeamLeaderId)

  const effectiveWorkDate = rangeDates?.[0] ?? workDate

  const missing = createMissingFields({
    leaderId,
    workDate: effectiveWorkDate,
    companyId,
    customerId,
    siteId,
    projectName,
    subSiteName,
    workOrder,
  })
  const highlighted = showMissing ? new Set(missing) : new Set<CreateField>()

  const save = async () => {
    if (creating) return
    const currentMissing = createMissingFields({
      leaderId,
      workDate: effectiveWorkDate,
      companyId,
      customerId,
      siteId,
      projectName,
      subSiteName,
      workOrder,
    })
    if (currentMissing.length > 0) {
      setShowMissing(true)
      notice.error(he.manager.fillRequired)
      return
    }
    setCreating(true)
    try {
      const assignment = {
        teamLeaderId: leaderId,
        workDate: effectiveWorkDate,
        companyId,
        customerId,
        siteId,
        subSiteName,
        projectName,
        workOrderNumber: workOrder,
        accompanyingTechnicianId: technicianId || null,
      }
      const batchDates = rangeDates && rangeDates.length > 0 ? rangeDates : null
      const result = await withSavingToast(
        async () =>
          batchDates
            ? createManagerDiariesForDates(assignment, batchDates)
            : createManagerDiary(assignment),
        {
          loading: he.feedback.creating,
          success: batchDates
            ? `${batchDates.length} ${he.manager.dateRange.createdCount}`
            : he.manager.created,
          error: false,
        }
      )
      if (!result.ok || !("id" in result) || !result.id) {
        setShowMissing(true)
        toast.error(he.manager.invalid)
        return
      }
      setShowMissing(false)
      if (!lockLeader) setLeaderId("")
      setTechnicianId("")
      setCompanyId("")
      setCustomerId("")
      setSiteId("")
      setWorkOrder("")
      setSubSiteName("")
      setProjectName("")
      setWorkDate(jerusalemToday())
      setRangeDates(null)
      if (onCreated) {
        onCreated()
        return
      }
      orderRef.current?.focus()
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <div className="shrink-0 bg-card px-4 pb-3 pt-[max(1.25rem,env(safe-area-inset-top))] dark:bg-[#16161a]">
        <div className="grid grid-cols-[1rem_minmax(0,1fr)] items-center gap-x-2">
          <FileText className="size-4 justify-self-center text-muted-foreground" aria-hidden />
          <p className="text-sm font-semibold text-foreground">{he.manager.panel.createDiary}</p>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div className="flex flex-col gap-4 text-sm">
          {lockLeader ? null : (
            <EditorField icon={UserRound} label={he.manager.diaries.leader} missing={highlighted.has("leader")}>
              <CreateSelect
                value={leaderId}
                placeholder={he.manager.select}
                missing={highlighted.has("leader")}
                options={sortSelectOptions(leaders.map((leader) => ({ value: leader.id, label: leader.fullName })))}
                onValueChange={setLeaderId}
              />
            </EditorField>
          )}
          <EditorField icon={Wrench} label={he.manager.diaries.technician}>
            <CreateSelect
              value={technicianId}
              placeholder={he.manager.diaries.technicianNone}
              options={[
                { value: "", label: he.manager.diaries.technicianNone },
                ...sortSelectOptions(
                  technicians.map((item) => ({
                    value: item.id,
                    label: `${item.fullName} · ${item.phone}`,
                  }))
                ),
              ]}
              onValueChange={setTechnicianId}
            />
          </EditorField>
          <div className="flex flex-col gap-2">
            <EditorField icon={CalendarDays} label={he.manager.diaries.date} missing={highlighted.has("workDate")}>
              {rangeDates ? (
                <div className={cn(editorInputClass, "flex items-center gap-2")}>
                  <span className="min-w-0 flex-1 truncate text-right">
                    {formatRangeSummary(rangeDates)}
                  </span>
                  <button
                    type="button"
                    className="pressable shrink-0 text-xs font-medium text-muted-foreground"
                    onClick={() => setRangeDates(null)}
                  >
                    {he.manager.dateRange.clear}
                  </button>
                </div>
              ) : (
                <HebrewDatePicker
                  value={workDate}
                  placeholder={he.manager.dashboard.pickDate}
                  triggerClassName={cn(editorInputClass, highlighted.has("workDate") && "border-red-300")}
                  onValueChange={setWorkDate}
                />
              )}
            </EditorField>
            <button
              type="button"
              className="pressable flex h-10 w-full touch-manipulation items-center justify-center gap-2 rounded-md border border-dashed border-primary/45 bg-primary/10 text-sm font-semibold text-primary/85 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              onClick={() => setRangeOpen(true)}
            >
              <CalendarRange className="size-4" aria-hidden />
              {rangeDates ? he.manager.dateRange.edit : he.manager.dateRange.button}
            </button>
            <DateRangeFlow
              key={rangeOpen ? "open" : "closed"}
              open={rangeOpen}
              onOpenChange={setRangeOpen}
              onConfirm={(dates) => {
                setRangeDates(dates)
                setRangeOpen(false)
              }}
            />
          </div>
          <EditorField icon={Building2} label={he.manager.diaries.company} missing={highlighted.has("company")}>
            <CreateSelect
              value={companyId}
              placeholder={he.manager.select}
              missing={highlighted.has("company")}
              searchable
              options={sortSelectOptions(companies.map((company) => ({ value: company.id, label: company.name })))}
              onValueChange={setCompanyId}
            />
          </EditorField>
          <EditorField icon={Users} label={he.manager.diaries.customer} missing={highlighted.has("customer")}>
            <CreateSelect
              value={customerId}
              placeholder={he.manager.select}
              missing={highlighted.has("customer")}
              searchable
              options={sortSelectOptions(customers.map((customer) => ({ value: customer.id, label: customer.name })))}
              onValueChange={setCustomerId}
            />
          </EditorField>
          <EditorField icon={MapPin} label={he.manager.diaries.site} missing={highlighted.has("site")}>
            <CreateSelect
              value={siteId}
              placeholder={he.manager.select}
              missing={highlighted.has("site")}
              searchable
              options={sortSelectOptions(sites.map((site) => ({ value: site.id, label: site.name })))}
              onValueChange={setSiteId}
            />
          </EditorField>
          <EditorField icon={FolderKanban} label={he.manager.diaries.project} missing={highlighted.has("project")}>
            <Input
              value={projectName}
              className={cn(editorInputClass, highlighted.has("project") && "border-red-300")}
              onChange={(event) => setProjectName(event.target.value)}
            />
          </EditorField>
          <EditorField icon={Layers3} label={he.manager.diaries.subSite} missing={highlighted.has("subSite")}>
            <Input
              value={subSiteName}
              className={cn(editorInputClass, highlighted.has("subSite") && "border-red-300")}
              onChange={(event) => setSubSiteName(event.target.value)}
            />
          </EditorField>
          <EditorField icon={FileText} label={he.manager.diaries.workOrder} missing={highlighted.has("workOrder")}>
            <Input
              ref={orderRef}
              dir="ltr"
              value={workOrder}
              className={cn(editorInputClass, "text-start", highlighted.has("workOrder") && "border-red-300")}
              onChange={(event) => setWorkOrder(event.target.value)}
            />
          </EditorField>
        </div>
      </div>

      <PanelNoticeBanner />
      <div className="shrink-0 border-t border-border/70 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button
          type="button"
          size="default"
          className="h-[calc(2.25rem*1.1*1.1)] w-full"
          disabled={creating}
          onClick={save}
        >
          {creating ? he.feedback.creating : he.manager.save}
        </Button>
      </div>
    </>
  )
}

function formatRangeSummary(dates: string[]) {
  const first = dates[0] ?? ""
  const last = dates[dates.length - 1] ?? first
  const copy = he.manager.dateRange
  const count = `${dates.length} ${dates.length === 1 ? copy.day : copy.days}`
  if (dates.length === 1) return `${count} · ${formatWorkDateNumeric(first)}`
  const sameYear = first.slice(0, 4) === last.slice(0, 4)
  const short = (iso: string) =>
    sameYear ? formatWorkDateNumeric(iso).slice(0, 5) : formatWorkDateNumeric(iso)
  return `${count} · ${short(first)} – ${short(last)}${sameYear ? ` ${first.slice(0, 4)}` : ""}`
}

function createMissingFields(values: {
  leaderId: string
  workDate: string
  companyId: string
  customerId: string
  siteId: string
  projectName: string
  subSiteName: string
  workOrder: string
}): CreateField[] {
  const missing: CreateField[] = []
  if (!values.leaderId) missing.push("leader")
  if (!values.workDate) missing.push("workDate")
  if (!values.companyId) missing.push("company")
  if (!values.customerId) missing.push("customer")
  if (!values.siteId) missing.push("site")
  if (!values.projectName.trim()) missing.push("project")
  if (!values.subSiteName.trim()) missing.push("subSite")
  if (!values.workOrder.trim()) missing.push("workOrder")
  return missing
}

function EditorField({
  icon: Icon,
  label,
  missing,
  children,
}: {
  icon: LucideIcon
  label: string
  missing?: boolean
  children: ReactNode
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="inline-flex items-center text-[11px] font-semibold tracking-wide text-muted-foreground" style={{ gap: 8 }}>
        <span className="inline-flex shrink-0 items-center" style={{ gap: 6 }}>
          {missing ? (
            <span
              className="inline-block shrink-0 rounded-full"
              style={{ width: 7, height: 7, backgroundColor: "#ef4444" }}
              aria-hidden
            />
          ) : null}
          <Icon className="size-3.5 shrink-0" aria-hidden />
        </span>
        {label}
      </span>
      {children}
    </label>
  )
}

function CreateSelect({
  value,
  options,
  placeholder,
  missing,
  searchable = false,
  onValueChange,
}: {
  value: string
  options: Array<{ value: string; label: string }>
  placeholder: string
  missing?: boolean
  searchable?: boolean
  onValueChange: (value: string) => void
}) {
  const desktop = useDesktop()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const selected = options.find((option) => option.value === value)?.label ?? placeholder
  const visibleOptions = searchable ? filterLabeledOptions(options, query) : options
  const setMenuOpen = (next: boolean) => {
    setOpen(next)
    if (!next) setQuery("")
  }
  const trigger = (
    <button
      type="button"
      className={cn(
        editorInputClass,
        "relative flex cursor-pointer items-center pe-9 ps-4 text-start",
        missing && "border-red-300"
      )}
      onClick={() => {
        if (!desktop) setMenuOpen(true)
      }}
    >
      <span className={cn("min-w-0 flex-1 truncate text-right", !value && "text-muted-foreground")}>
        {selected}
      </span>
      <ChevronDown className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </button>
  )

  if (!desktop) {
    return (
      <>
        {trigger}
        <MobileFilterPicker open={open} title={placeholder} onClose={() => setMenuOpen(false)}>
          {searchable ? (
            <OptionSearchField value={query} onChange={setQuery} autoFocus />
          ) : null}
          <div className="px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {visibleOptions.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {he.manager.empty}
              </p>
            ) : (
              <ul className="flex flex-col">
                {visibleOptions.map((option) => {
                  const active = option.value === value
                  return (
                    <li key={option.value || option.label} className="border-b border-border/60 last:border-b-0">
                      <button
                        type="button"
                        className={cn(
                          "pressable flex w-full items-center px-3 py-3.5 text-start text-sm font-medium",
                          active && "text-primary"
                        )}
                        onClick={() => {
                          onValueChange(option.value)
                          setMenuOpen(false)
                        }}
                      >
                        <span className="truncate">{option.label}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </MobileFilterPicker>
      </>
    )
  }

  return (
    <DropdownMenu open={open} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger
        className={cn(
          editorInputClass,
          "relative flex cursor-pointer items-center pe-9 ps-4 text-start",
          missing && "border-red-300"
        )}
      >
        <span className={cn("min-w-0 flex-1 truncate text-right", !value && "text-muted-foreground")}>
          {selected}
        </span>
        <ChevronDown className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className={cn(
          "min-w-(--anchor-width) rounded-md",
          searchable ? "max-h-80 overflow-hidden p-0" : "max-h-52 p-1.5"
        )}
      >
        {searchable ? (
          <OptionSearchField
            value={query}
            onChange={setQuery}
            autoFocus
            className="bg-popover px-1.5 pb-1.5 pt-1.5 dark:bg-[#1c1c21]"
          />
        ) : null}
        <div className={cn(searchable ? "max-h-52 overflow-y-auto p-1.5" : null)}>
          {visibleOptions.length === 0 ? (
            <div className="px-3 py-2 text-sm text-muted-foreground">{he.manager.empty}</div>
          ) : (
            <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
              {visibleOptions.map((option) => (
                <DropdownMenuRadioItem
                  key={option.value || option.label}
                  value={option.value}
                  className="rounded-md px-3 py-2"
                >
                  <span className="truncate">{option.label}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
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
