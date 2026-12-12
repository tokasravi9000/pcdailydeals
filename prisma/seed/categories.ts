import type { SpecType } from "../../src/generated/prisma/enums";

export type SeedSpecField = {
  key: string;
  label: string;
  group?: string;
  type: SpecType;
  unit?: string;
  options?: string[];
  filterable?: boolean;
  matchKey?: boolean;
  showInCard?: boolean;
  required?: boolean;
};

export type SeedCategory = {
  slug: string;
  name: string;
  shortName: string;
  parent: string; // slug of the top-level group
  icon: string;
  intro: string;
  isDigital?: boolean;
  fields: SeedSpecField[];
};

/** Top-level groups. Real categories hang under them; more are added in /admin. */
export const groups = [
  { slug: "components", name: "PC Components", icon: "cpu" },
  { slug: "computers", name: "Laptops & Computers", icon: "laptop" },
  { slug: "digital", name: "Software & Digital", icon: "key-round", isDigital: true },
] as const;

export const categories: SeedCategory[] = [
  {
    slug: "gpu",
    name: "Graphics Cards",
    shortName: "GPUs",
    parent: "components",
    icon: "gpu",
    intro: "Compare graphics card prices from Indian shops — NVIDIA GeForce, AMD Radeon and Intel Arc.",
    fields: [
      { key: "chipset", label: "Chipset", group: "General", type: "ENUM", matchKey: true, showInCard: true, required: true,
        options: ["RTX 5090", "RTX 5080", "RTX 5070 Ti", "RTX 5070", "RTX 5060 Ti", "RTX 5060", "RX 9070 XT", "RX 9070", "RX 9060 XT", "Arc B580"] },
      { key: "gpu_brand", label: "GPU brand", group: "General", type: "ENUM", options: ["NVIDIA", "AMD", "Intel"] },
      { key: "vram_gb", label: "VRAM", group: "Memory", type: "NUMBER", unit: "GB", matchKey: true, showInCard: true },
      { key: "memory_type", label: "Memory type", group: "Memory", type: "ENUM", options: ["GDDR7", "GDDR6X", "GDDR6"] },
      { key: "boost_clock_mhz", label: "Boost clock", group: "Performance", type: "NUMBER", unit: "MHz", filterable: false },
      { key: "tdp_w", label: "Power (TGP)", group: "Power", type: "NUMBER", unit: "W" },
      { key: "length_mm", label: "Card length", group: "Size", type: "NUMBER", unit: "mm" },
      { key: "outputs", label: "Outputs", group: "Connectivity", type: "MULTI", filterable: false,
        options: ["HDMI 2.1", "DisplayPort 2.1", "DisplayPort 1.4a", "USB-C"] },
      { key: "recommended_psu_w", label: "Recommended PSU", group: "Power", type: "NUMBER", unit: "W" },
    ],
  },
  {
    slug: "cpu",
    name: "Processors",
    shortName: "CPUs",
    parent: "components",
    icon: "cpu",
    intro: "Compare AMD Ryzen and Intel Core processor prices across Indian retailers.",
    fields: [
      { key: "socket", label: "Socket", group: "General", type: "ENUM", options: ["AM5", "AM4", "LGA1851", "LGA1700"], showInCard: true, required: true },
      { key: "cores", label: "Cores", group: "Performance", type: "NUMBER", unit: "cores", matchKey: true, showInCard: true },
      { key: "threads", label: "Threads", group: "Performance", type: "NUMBER", unit: "threads" },
      { key: "base_ghz", label: "Base clock", group: "Performance", type: "NUMBER", unit: "GHz", filterable: false },
      { key: "boost_ghz", label: "Max boost", group: "Performance", type: "NUMBER", unit: "GHz" },
      { key: "tdp_w", label: "TDP", group: "Power", type: "NUMBER", unit: "W" },
      { key: "igpu", label: "Integrated graphics", group: "General", type: "BOOLEAN" },
      { key: "cooler_included", label: "Cooler included", group: "General", type: "BOOLEAN" },
    ],
  },
  {
    slug: "ram",
    name: "Memory (RAM)",
    shortName: "RAM",
    parent: "components",
    icon: "memory-stick",
    intro: "Compare DDR5 and DDR4 desktop memory kit prices.",
    fields: [
      { key: "type", label: "Type", group: "General", type: "ENUM", options: ["DDR5", "DDR4"], matchKey: true, showInCard: true, required: true },
      { key: "capacity_gb", label: "Total capacity", group: "General", type: "NUMBER", unit: "GB", matchKey: true, showInCard: true },
      { key: "kit", label: "Kit", group: "General", type: "ENUM", options: ["1x16GB", "2x8GB", "2x16GB", "2x24GB", "2x32GB"], matchKey: true },
      { key: "speed_mts", label: "Speed", group: "Performance", type: "NUMBER", unit: "MT/s", matchKey: true, showInCard: true },
      { key: "cas_latency", label: "CAS latency", group: "Performance", type: "NUMBER", unit: "CL" },
      { key: "rgb", label: "RGB", group: "Design", type: "BOOLEAN" },
    ],
  },
  {
    slug: "ssd",
    name: "SSDs",
    shortName: "SSDs",
    parent: "components",
    icon: "hard-drive",
    intro: "Compare NVMe and SATA SSD prices — PCIe 5.0, PCIe 4.0 and more.",
    fields: [
      { key: "capacity_gb", label: "Capacity", group: "General", type: "NUMBER", unit: "GB", matchKey: true, showInCard: true, required: true },
      { key: "interface", label: "Interface", group: "General", type: "ENUM", options: ["PCIe 5.0 NVMe", "PCIe 4.0 NVMe", "PCIe 3.0 NVMe", "SATA"], showInCard: true },
      { key: "form_factor", label: "Form factor", group: "General", type: "ENUM", options: ["M.2 2280", "2.5\""] },
      { key: "read_mbs", label: "Sequential read", group: "Performance", type: "NUMBER", unit: "MB/s" },
      { key: "write_mbs", label: "Sequential write", group: "Performance", type: "NUMBER", unit: "MB/s", filterable: false },
      { key: "dram_cache", label: "DRAM cache", group: "Performance", type: "BOOLEAN" },
    ],
  },
  {
    slug: "laptops",
    name: "Laptops",
    shortName: "Laptops",
    parent: "computers",
    icon: "laptop",
    intro: "Compare gaming laptops, ultrabooks and MacBooks across Indian shops.",
    fields: [
      { key: "processor", label: "Processor", group: "Performance", type: "TEXT", showInCard: true },
      { key: "gpu", label: "Graphics", group: "Performance", type: "TEXT", showInCard: true },
      { key: "ram_gb", label: "RAM", group: "Memory", type: "NUMBER", unit: "GB", matchKey: true, showInCard: true },
      { key: "storage_gb", label: "Storage", group: "Memory", type: "NUMBER", unit: "GB", matchKey: true },
      { key: "screen_in", label: "Screen size", group: "Display", type: "NUMBER", unit: "\"" },
      { key: "resolution", label: "Resolution", group: "Display", type: "ENUM",
        options: ["1920×1080", "1920×1200", "2560×1440", "2560×1600", "2880×1800", "3024×1964", "2560×1664", "2880×1864", "3840×2160"] },
      { key: "refresh_hz", label: "Refresh rate", group: "Display", type: "NUMBER", unit: "Hz" },
      { key: "battery_wh", label: "Battery", group: "Design", type: "NUMBER", unit: "Wh", filterable: false },
      { key: "weight_kg", label: "Weight", group: "Design", type: "NUMBER", unit: "kg", filterable: false },
      { key: "os", label: "Operating system", group: "Software", type: "ENUM", options: ["Windows 11 Home", "macOS", "Without OS"] },
    ],
  },
  {
    slug: "software",
    name: "Software & Licences",
    shortName: "Software",
    parent: "digital",
    icon: "key-round",
    isDigital: true,
    intro: "Compare prices for Windows, Microsoft 365 and antivirus licences. Check the seller type before you buy.",
    fields: [
      { key: "license_type", label: "Licence type", group: "Licence", type: "ENUM", options: ["Retail", "OEM", "Subscription"], matchKey: true, showInCard: true },
      { key: "duration", label: "Duration", group: "Licence", type: "ENUM", options: ["Lifetime", "1 year"], matchKey: true, showInCard: true },
      { key: "devices", label: "Devices", group: "Licence", type: "NUMBER", unit: "devices", matchKey: true },
      { key: "delivery", label: "Delivery method", group: "Licence", type: "ENUM", options: ["Digital key", "Box", "Account activation"] },
      { key: "platform", label: "Platform", group: "Licence", type: "MULTI",
        options: ["Windows", "macOS", "Android", "iOS", "Steam", "Xbox", "PlayStation"] },
      { key: "region", label: "Region", group: "Licence", type: "ENUM", options: ["India", "Asia", "Global"] },
    ],
  },
];
