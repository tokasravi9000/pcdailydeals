import {
  Box, Cable, Cloud, Cpu, Fan, Gamepad2, Gift, Gpu, HardDrive, Headphones, Keyboard, KeyRound, Laptop,
  MemoryStick, Microchip, Monitor, Mouse, Package, Router, Server, ShieldCheck, Tablet, Usb, Zap,
  type LucideIcon,
} from "lucide-react";

/** Icons an admin can choose for a category (the stored value is the key). */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  cpu: Cpu,
  gpu: Gpu,
  "memory-stick": MemoryStick,
  "hard-drive": HardDrive,
  microchip: Microchip,
  fan: Fan,
  zap: Zap,
  box: Box,
  laptop: Laptop,
  tablet: Tablet,
  monitor: Monitor,
  keyboard: Keyboard,
  mouse: Mouse,
  headphones: Headphones,
  router: Router,
  server: Server,
  usb: Usb,
  cable: Cable,
  "gamepad-2": Gamepad2,
  "key-round": KeyRound,
  gift: Gift,
  "shield-check": ShieldCheck,
  cloud: Cloud,
  package: Package,
};

export function CategoryIcon({ icon, className }: { icon: string | null | undefined; className?: string }) {
  const Icon = (icon && CATEGORY_ICONS[icon]) || Package;
  return <Icon className={className} aria-hidden />;
}
