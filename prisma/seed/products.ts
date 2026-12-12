/**
 * 50 sample products. Prices are invented for demo purposes (INR, GST-inclusive)
 * and roughly follow the Indian market; they are not real shop prices.
 */
export type SeedProduct = {
  category: string;
  brand: string;
  name: string;
  model: string;
  price: number; // ₹, today's reference price
  specs: Record<string, string | number | boolean | string[]>;
  digital?: boolean;
};

export const brands: Record<string, string[]> = {
  ASUS: ["ASUSTeK", "Asus Computer"],
  MSI: ["Micro-Star", "Micro Star International"],
  Gigabyte: ["GIGA-BYTE", "Gigabyte Technology", "AORUS"],
  Zotac: ["ZOTAC GAMING"],
  Sapphire: ["Sapphire Technology"],
  PowerColor: ["Power Color", "TUL"],
  ASRock: ["AS Rock"],
  AMD: ["Advanced Micro Devices"],
  Intel: ["Intel Corporation"],
  Corsair: ["Corsair Memory", "CORSAIR"],
  "G.Skill": ["GSkill", "G Skill"],
  Kingston: ["Kingston Technology", "Kingston FURY"],
  Crucial: ["Micron", "Crucial by Micron"],
  XPG: ["ADATA XPG", "ADATA"],
  Samsung: ["Samsung Electronics"],
  "Western Digital": ["WD", "WD_BLACK", "WDC"],
  Lenovo: [],
  HP: ["Hewlett-Packard", "HP Inc"],
  Apple: [],
  Dell: ["Dell Technologies"],
  Microsoft: ["MSFT"],
  Norton: ["Gen Digital", "NortonLifeLock"],
  "Quick Heal": ["QuickHeal", "Quick Heal Technologies"],
};

export const products: SeedProduct[] = [
  // ── Graphics cards (10) ───────────────────────────────
  { category: "gpu", brand: "ASUS", name: "ASUS ROG Astral GeForce RTX 5090 OC 32GB", model: "RTX 5090", price: 329999,
    specs: { chipset: "RTX 5090", gpu_brand: "NVIDIA", vram_gb: 32, memory_type: "GDDR7", boost_clock_mhz: 2610, tdp_w: 600, length_mm: 358 } },
  { category: "gpu", brand: "MSI", name: "MSI GeForce RTX 5080 Gaming Trio OC 16GB", model: "RTX 5080", price: 139999,
    specs: { chipset: "RTX 5080", gpu_brand: "NVIDIA", vram_gb: 16, memory_type: "GDDR7", boost_clock_mhz: 2730, tdp_w: 360, length_mm: 338 } },
  { category: "gpu", brand: "ASUS", name: "ASUS TUF Gaming GeForce RTX 5070 Ti OC 16GB", model: "RTX 5070 Ti", price: 94999,
    specs: { chipset: "RTX 5070 Ti", gpu_brand: "NVIDIA", vram_gb: 16, memory_type: "GDDR7", boost_clock_mhz: 2610, tdp_w: 300, length_mm: 329 } },
  { category: "gpu", brand: "Gigabyte", name: "Gigabyte GeForce RTX 5070 Windforce OC SFF 12GB", model: "RTX 5070", price: 61999,
    specs: { chipset: "RTX 5070", gpu_brand: "NVIDIA", vram_gb: 12, memory_type: "GDDR7", boost_clock_mhz: 2542, tdp_w: 250, length_mm: 304 } },
  { category: "gpu", brand: "Zotac", name: "Zotac Gaming GeForce RTX 5070 Twin Edge OC 12GB", model: "RTX 5070", price: 59999,
    specs: { chipset: "RTX 5070", gpu_brand: "NVIDIA", vram_gb: 12, memory_type: "GDDR7", boost_clock_mhz: 2527, tdp_w: 250, length_mm: 229 } },
  { category: "gpu", brand: "MSI", name: "MSI GeForce RTX 5060 Ti 16G Ventus 2X OC", model: "RTX 5060 Ti", price: 49999,
    specs: { chipset: "RTX 5060 Ti", gpu_brand: "NVIDIA", vram_gb: 16, memory_type: "GDDR7", boost_clock_mhz: 2602, tdp_w: 180, length_mm: 197 } },
  { category: "gpu", brand: "Zotac", name: "Zotac Gaming GeForce RTX 5060 Twin Edge 8GB", model: "RTX 5060", price: 32999,
    specs: { chipset: "RTX 5060", gpu_brand: "NVIDIA", vram_gb: 8, memory_type: "GDDR7", boost_clock_mhz: 2497, tdp_w: 145, length_mm: 222 } },
  { category: "gpu", brand: "Sapphire", name: "Sapphire Pulse Radeon RX 9070 XT 16GB", model: "RX 9070 XT", price: 72999,
    specs: { chipset: "RX 9070 XT", gpu_brand: "AMD", vram_gb: 16, memory_type: "GDDR6", boost_clock_mhz: 2970, tdp_w: 304, length_mm: 314 } },
  { category: "gpu", brand: "PowerColor", name: "PowerColor Hellhound Radeon RX 9060 XT 16GB", model: "RX 9060 XT", price: 41999,
    specs: { chipset: "RX 9060 XT", gpu_brand: "AMD", vram_gb: 16, memory_type: "GDDR6", boost_clock_mhz: 3320, tdp_w: 160, length_mm: 271 } },
  { category: "gpu", brand: "ASRock", name: "ASRock Intel Arc B580 Challenger OC 12GB", model: "Arc B580", price: 27999,
    specs: { chipset: "Arc B580", gpu_brand: "Intel", vram_gb: 12, memory_type: "GDDR6", boost_clock_mhz: 2740, tdp_w: 190, length_mm: 270 } },

  // ── Processors (9) ────────────────────────────────────
  { category: "cpu", brand: "AMD", name: "AMD Ryzen 9 9950X3D Desktop Processor", model: "Ryzen 9 9950X3D", price: 72999,
    specs: { socket: "AM5", cores: 16, threads: 32, boost_ghz: 5.7, tdp_w: 170, igpu: true, cooler_included: false } },
  { category: "cpu", brand: "AMD", name: "AMD Ryzen 7 9800X3D Desktop Processor", model: "Ryzen 7 9800X3D", price: 46999,
    specs: { socket: "AM5", cores: 8, threads: 16, boost_ghz: 5.2, tdp_w: 120, igpu: true, cooler_included: false } },
  { category: "cpu", brand: "AMD", name: "AMD Ryzen 7 9700X Desktop Processor", model: "Ryzen 7 9700X", price: 29999,
    specs: { socket: "AM5", cores: 8, threads: 16, boost_ghz: 5.5, tdp_w: 65, igpu: true, cooler_included: false } },
  { category: "cpu", brand: "AMD", name: "AMD Ryzen 5 9600X Desktop Processor", model: "Ryzen 5 9600X", price: 20999,
    specs: { socket: "AM5", cores: 6, threads: 12, boost_ghz: 5.4, tdp_w: 65, igpu: true, cooler_included: false } },
  { category: "cpu", brand: "AMD", name: "AMD Ryzen 5 7600 Desktop Processor with Wraith Stealth Cooler", model: "Ryzen 5 7600", price: 16499,
    specs: { socket: "AM5", cores: 6, threads: 12, boost_ghz: 5.1, tdp_w: 65, igpu: true, cooler_included: true } },
  { category: "cpu", brand: "Intel", name: "Intel Core Ultra 9 285K Desktop Processor", model: "Core Ultra 9 285K", price: 59999,
    specs: { socket: "LGA1851", cores: 24, threads: 24, boost_ghz: 5.7, tdp_w: 125, igpu: true, cooler_included: false } },
  { category: "cpu", brand: "Intel", name: "Intel Core Ultra 7 265K Desktop Processor", model: "Core Ultra 7 265K", price: 36999,
    specs: { socket: "LGA1851", cores: 20, threads: 20, boost_ghz: 5.5, tdp_w: 125, igpu: true, cooler_included: false } },
  { category: "cpu", brand: "Intel", name: "Intel Core Ultra 5 245K Desktop Processor", model: "Core Ultra 5 245K", price: 27999,
    specs: { socket: "LGA1851", cores: 14, threads: 14, boost_ghz: 5.2, tdp_w: 125, igpu: true, cooler_included: false } },
  { category: "cpu", brand: "Intel", name: "Intel Core i5-14400F Desktop Processor", model: "Core i5-14400F", price: 13999,
    specs: { socket: "LGA1700", cores: 10, threads: 16, boost_ghz: 4.7, tdp_w: 65, igpu: false, cooler_included: true } },

  // ── Memory (7) ────────────────────────────────────────
  { category: "ram", brand: "Corsair", name: "Corsair Vengeance RGB DDR5 32GB (2x16GB) 6000MHz CL30", model: "Vengeance RGB DDR5", price: 13499,
    specs: { type: "DDR5", capacity_gb: 32, kit: "2x16GB", speed_mts: 6000, cas_latency: 30, rgb: true } },
  { category: "ram", brand: "G.Skill", name: "G.Skill Trident Z5 RGB DDR5 32GB (2x16GB) 6400MHz CL32", model: "Trident Z5 RGB", price: 15999,
    specs: { type: "DDR5", capacity_gb: 32, kit: "2x16GB", speed_mts: 6400, cas_latency: 32, rgb: true } },
  { category: "ram", brand: "Kingston", name: "Kingston Fury Beast DDR5 32GB (2x16GB) 5600MHz CL36", model: "Fury Beast DDR5", price: 11499,
    specs: { type: "DDR5", capacity_gb: 32, kit: "2x16GB", speed_mts: 5600, cas_latency: 36, rgb: false } },
  { category: "ram", brand: "Crucial", name: "Crucial Pro DDR5 32GB (2x16GB) 5600MHz CL46", model: "Crucial Pro DDR5", price: 10499,
    specs: { type: "DDR5", capacity_gb: 32, kit: "2x16GB", speed_mts: 5600, cas_latency: 46, rgb: false } },
  { category: "ram", brand: "XPG", name: "XPG Lancer RGB DDR5 32GB (2x16GB) 6000MHz CL30", model: "Lancer RGB", price: 12999,
    specs: { type: "DDR5", capacity_gb: 32, kit: "2x16GB", speed_mts: 6000, cas_latency: 30, rgb: true } },
  { category: "ram", brand: "Kingston", name: "Kingston Fury Beast DDR4 16GB (2x8GB) 3200MHz CL16", model: "Fury Beast DDR4", price: 4299,
    specs: { type: "DDR4", capacity_gb: 16, kit: "2x8GB", speed_mts: 3200, cas_latency: 16, rgb: false } },
  { category: "ram", brand: "Corsair", name: "Corsair Vengeance LPX DDR4 16GB (2x8GB) 3200MHz CL16", model: "Vengeance LPX DDR4", price: 4099,
    specs: { type: "DDR4", capacity_gb: 16, kit: "2x8GB", speed_mts: 3200, cas_latency: 16, rgb: false } },

  // ── SSDs (8) ──────────────────────────────────────────
  { category: "ssd", brand: "Samsung", name: "Samsung 990 PRO 2TB PCIe 4.0 NVMe M.2 SSD", model: "990 PRO", price: 17999,
    specs: { capacity_gb: 2000, interface: "PCIe 4.0 NVMe", form_factor: "M.2 2280", read_mbs: 7450, write_mbs: 6900, dram_cache: true } },
  { category: "ssd", brand: "Samsung", name: "Samsung 990 EVO Plus 1TB NVMe M.2 SSD", model: "990 EVO Plus", price: 8499,
    specs: { capacity_gb: 1000, interface: "PCIe 4.0 NVMe", form_factor: "M.2 2280", read_mbs: 7150, write_mbs: 6300, dram_cache: false } },
  { category: "ssd", brand: "Western Digital", name: "WD_BLACK SN850X 2TB NVMe M.2 SSD", model: "SN850X", price: 15499,
    specs: { capacity_gb: 2000, interface: "PCIe 4.0 NVMe", form_factor: "M.2 2280", read_mbs: 7300, write_mbs: 6600, dram_cache: true } },
  { category: "ssd", brand: "Western Digital", name: "WD Blue SN5000 1TB NVMe M.2 SSD", model: "SN5000", price: 6999,
    specs: { capacity_gb: 1000, interface: "PCIe 4.0 NVMe", form_factor: "M.2 2280", read_mbs: 5150, write_mbs: 4900, dram_cache: false } },
  { category: "ssd", brand: "Crucial", name: "Crucial T705 2TB PCIe 5.0 NVMe M.2 SSD", model: "T705", price: 26999,
    specs: { capacity_gb: 2000, interface: "PCIe 5.0 NVMe", form_factor: "M.2 2280", read_mbs: 14500, write_mbs: 12700, dram_cache: true } },
  { category: "ssd", brand: "Crucial", name: "Crucial P3 Plus 1TB PCIe 4.0 NVMe M.2 SSD", model: "P3 Plus", price: 6299,
    specs: { capacity_gb: 1000, interface: "PCIe 4.0 NVMe", form_factor: "M.2 2280", read_mbs: 5000, write_mbs: 3600, dram_cache: false } },
  { category: "ssd", brand: "Kingston", name: "Kingston NV3 1TB PCIe 4.0 NVMe M.2 SSD", model: "NV3", price: 5799,
    specs: { capacity_gb: 1000, interface: "PCIe 4.0 NVMe", form_factor: "M.2 2280", read_mbs: 6000, write_mbs: 4000, dram_cache: false } },
  { category: "ssd", brand: "Samsung", name: "Samsung 870 EVO 1TB 2.5\" SATA SSD", model: "870 EVO", price: 8299,
    specs: { capacity_gb: 1000, interface: "SATA", form_factor: "2.5\"", read_mbs: 560, write_mbs: 530, dram_cache: true } },

  // ── Laptops (9) ───────────────────────────────────────
  { category: "laptops", brand: "ASUS", name: "ASUS TUF Gaming A15 (2025) Ryzen 7 260 RTX 5060 16GB 1TB", model: "TUF Gaming A15", price: 109990,
    specs: { processor: "AMD Ryzen 7 260", gpu: "NVIDIA RTX 5060 8GB", ram_gb: 16, storage_gb: 1000, screen_in: 15.6, refresh_hz: 144, weight_kg: 2.2, os: "Windows 11 Home" } },
  { category: "laptops", brand: "Lenovo", name: "Lenovo LOQ 15 Core i5-13450HX RTX 5050 16GB 512GB", model: "LOQ 15", price: 84990,
    specs: { processor: "Intel Core i5-13450HX", gpu: "NVIDIA RTX 5050 8GB", ram_gb: 16, storage_gb: 512, screen_in: 15.6, refresh_hz: 144, weight_kg: 2.4, os: "Windows 11 Home" } },
  { category: "laptops", brand: "HP", name: "HP Victus 15 Ryzen 5 8645HS RTX 5050 16GB 512GB", model: "Victus 15", price: 79990,
    specs: { processor: "AMD Ryzen 5 8645HS", gpu: "NVIDIA RTX 5050 8GB", ram_gb: 16, storage_gb: 512, screen_in: 15.6, refresh_hz: 144, weight_kg: 2.3, os: "Windows 11 Home" } },
  { category: "laptops", brand: "MSI", name: "MSI Katana 15 HX Core i7-14650HX RTX 5060 16GB 1TB", model: "Katana 15 HX", price: 119990,
    specs: { processor: "Intel Core i7-14650HX", gpu: "NVIDIA RTX 5060 8GB", ram_gb: 16, storage_gb: 1000, screen_in: 15.6, refresh_hz: 165, weight_kg: 2.3, os: "Windows 11 Home" } },
  { category: "laptops", brand: "Lenovo", name: "Lenovo Legion 5 Gen 10 Ryzen 7 260 RTX 5070 32GB 1TB", model: "Legion 5 Gen 10", price: 159990,
    specs: { processor: "AMD Ryzen 7 260", gpu: "NVIDIA RTX 5070 8GB", ram_gb: 32, storage_gb: 1000, screen_in: 15.1, refresh_hz: 165, weight_kg: 1.9, os: "Windows 11 Home" } },
  { category: "laptops", brand: "Apple", name: "Apple MacBook Air 13\" M4 16GB 256GB", model: "MacBook Air 13 M4", price: 99900,
    specs: { processor: "Apple M4 (10-core CPU)", gpu: "Apple M4 8-core GPU", ram_gb: 16, storage_gb: 256, screen_in: 13.6, refresh_hz: 60, weight_kg: 1.24, os: "macOS" } },
  { category: "laptops", brand: "Apple", name: "Apple MacBook Air 15\" M4 16GB 512GB", model: "MacBook Air 15 M4", price: 144900,
    specs: { processor: "Apple M4 (10-core CPU)", gpu: "Apple M4 10-core GPU", ram_gb: 16, storage_gb: 512, screen_in: 15.3, refresh_hz: 60, weight_kg: 1.51, os: "macOS" } },
  { category: "laptops", brand: "Apple", name: "Apple MacBook Pro 14\" M4 16GB 512GB", model: "MacBook Pro 14 M4", price: 169900,
    specs: { processor: "Apple M4 (10-core CPU)", gpu: "Apple M4 10-core GPU", ram_gb: 16, storage_gb: 512, screen_in: 14.2, refresh_hz: 120, weight_kg: 1.55, os: "macOS" } },
  { category: "laptops", brand: "Dell", name: "Dell Inspiron 14 Core 5 120U 16GB 512GB", model: "Inspiron 14", price: 64990,
    specs: { processor: "Intel Core 5 120U", gpu: "Intel Graphics", ram_gb: 16, storage_gb: 512, screen_in: 14, refresh_hz: 60, weight_kg: 1.5, os: "Windows 11 Home" } },

  // ── Software & licences (7, digital) ──────────────────
  { category: "software", brand: "Microsoft", name: "Microsoft Windows 11 Home (Digital Licence)", model: "Windows 11 Home", price: 14999, digital: true,
    specs: { license_type: "Retail", duration: "Lifetime", devices: 1, delivery: "Digital key", platform: ["Windows"] } },
  { category: "software", brand: "Microsoft", name: "Microsoft Windows 11 Pro (Digital Licence)", model: "Windows 11 Pro", price: 19999, digital: true,
    specs: { license_type: "Retail", duration: "Lifetime", devices: 1, delivery: "Digital key", platform: ["Windows"] } },
  { category: "software", brand: "Microsoft", name: "Microsoft 365 Personal – 1 Year", model: "Microsoft 365 Personal", price: 4899, digital: true,
    specs: { license_type: "Subscription", duration: "1 year", devices: 5, delivery: "Digital key", platform: ["Windows", "macOS", "Android", "iOS"] } },
  { category: "software", brand: "Microsoft", name: "Microsoft 365 Family – 1 Year (up to 6 people)", model: "Microsoft 365 Family", price: 6199, digital: true,
    specs: { license_type: "Subscription", duration: "1 year", devices: 6, delivery: "Digital key", platform: ["Windows", "macOS", "Android", "iOS"] } },
  { category: "software", brand: "Microsoft", name: "Microsoft Office Home 2024", model: "Office Home 2024", price: 10999, digital: true,
    specs: { license_type: "Retail", duration: "Lifetime", devices: 1, delivery: "Digital key", platform: ["Windows", "macOS"] } },
  { category: "software", brand: "Norton", name: "Norton 360 Deluxe – 5 Devices, 1 Year", model: "Norton 360 Deluxe", price: 2999, digital: true,
    specs: { license_type: "Subscription", duration: "1 year", devices: 5, delivery: "Digital key", platform: ["Windows", "macOS", "Android", "iOS"] } },
  { category: "software", brand: "Quick Heal", name: "Quick Heal Total Security – 1 User, 1 Year", model: "Quick Heal Total Security", price: 1399, digital: true,
    specs: { license_type: "Subscription", duration: "1 year", devices: 1, delivery: "Digital key", platform: ["Windows"] } },
];
