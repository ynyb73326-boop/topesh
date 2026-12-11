import { createElement } from "react"
import {
  BatteryCharging,
  BellRing,
  Boxes,
  Cable,
  Camera,
  Cctv,
  CircleDot,
  Cpu,
  CreditCard,
  DoorOpen,
  Flame,
  KeyRound,
  Lock,
  Megaphone,
  Mic,
  Monitor,
  Network,
  Package,
  Radio,
  Router,
  ServerCog,
  Siren,
  Speaker,
  Volume2,
  Zap,
  type LucideIcon,
  type LucideProps,
} from "lucide-react"

type IconRule = { match: string[]; icon: LucideIcon }

const DOMAIN_ICONS: IconRule[] = [
  { match: ["גילוי אש", "גילוי"], icon: Flame },
  { match: ["כיבוי"], icon: Flame },
  { match: ["אזעק"], icon: BellRing },
  { match: ["מצלמ", "טלוויזיה", "טו\"מ"], icon: Cctv },
  { match: ["כריז", "שמע"], icon: Megaphone },
  { match: ["בקרת כניסה", "כניסה", "גישה"], icon: KeyRound },
  { match: ["תקשורת", "רשת"], icon: Network },
]

const COMPONENT_ICONS: IconRule[] = [
  { match: ["גלאי", "גלאים"], icon: Flame },
  { match: ["נצנץ", "סירנ", "צופר"], icon: Siren },
  { match: ["כרטיס"], icon: Cpu },
  { match: ["מצבר", "סוללה", "ספק"], icon: BatteryCharging },
  { match: ["כבל"], icon: Cable },
  { match: ["רמקול"], icon: Volume2 },
  { match: ["מגבר"], icon: Speaker },
  { match: ["מיקרופון"], icon: Mic },
  { match: ["מצלמ"], icon: Camera },
  { match: ["מקליט", "NVR", "DVR"], icon: Monitor },
  { match: ["לחצן", "כפתור"], icon: CircleDot },
  { match: ["מנעול"], icon: Lock },
  { match: ["קורא"], icon: CreditCard },
  { match: ["דלת"], icon: DoorOpen },
  { match: ["מתג", "ראוטר", "נתב"], icon: Router },
  { match: ["מרכזי", "בקר"], icon: ServerCog },
  { match: ["משדר", "אנטנה", "אלחוט"], icon: Radio },
  { match: ["זוג", "מתח", "חשמל"], icon: Zap },
]

function resolve(rules: IconRule[], name: string, fallback: LucideIcon) {
  const text = name.trim()
  for (const rule of rules) {
    if (rule.match.some((token) => text.includes(token))) return rule.icon
  }
  return fallback
}

export function domainIconFor(name: string): LucideIcon {
  return resolve(DOMAIN_ICONS, name, Boxes)
}

export function componentIconFor(name: string): LucideIcon {
  return resolve(COMPONENT_ICONS, name, Package)
}

type IconProps = { name: string } & Omit<LucideProps, "ref">

export function DomainIcon({ name, ...props }: IconProps) {
  return createElement(domainIconFor(name), props)
}

export function ComponentIcon({ name, ...props }: IconProps) {
  return createElement(componentIconFor(name), props)
}

/** Fire-detection is the default system when adding items. */
export function isDefaultSystemName(name: string) {
  return name.includes("גילוי אש")
}
