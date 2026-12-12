import type { DigitalSellerType, ShopKind } from "../../src/generated/prisma/enums";

/**
 * FAKE shops for local testing. Their websites use the reserved ".example"
 * domain, so no link can ever reach a real business.
 */
export type SeedShop = {
  slug: string;
  name: string;
  websiteUrl: string;
  kind: ShopKind;
  digitalSellerType?: DigitalSellerType;
  city: string;
  rating: number;
  ratingCount: number;
  description: string;
  shippingFee: number; // ₹
  freeShippingFrom: number | null; // ₹, null = always free
  deliveryDays: number;
  sellsHardware: boolean;
  sellsDigital: boolean;
  /** Typical price level vs. the market (1 = average). */
  priceLevel: number;
  color: string; // logo placeholder colour
  /** false = no simulated offers: the shop gets its prices from the sample feeds in samples/feeds. */
  demoOffers?: boolean;
};

export const shops: SeedShop[] = [
  {
    slug: "bytebazaar",
    name: "ByteBazaar",
    websiteUrl: "https://bytebazaar.example",
    kind: "RETAILER",
    digitalSellerType: "AUTHORIZED",
    city: "Mumbai",
    rating: 4.5,
    ratingCount: 1820,
    description: "Demo shop: large PC component retailer with fast metro delivery.",
    shippingFee: 99,
    freeShippingFrom: 500,
    deliveryDays: 2,
    sellsHardware: true,
    sellsDigital: true,
    priceLevel: 1.0,
    color: "#4f46e5",
  },
  {
    slug: "circuitkart",
    name: "CircuitKart",
    websiteUrl: "https://circuitkart.example",
    kind: "RETAILER",
    city: "New Delhi",
    rating: 4.2,
    ratingCount: 960,
    description: "Demo shop: online store for components and laptops, frequent flash sales.",
    shippingFee: 149,
    freeShippingFrom: 2000,
    deliveryDays: 3,
    sellsHardware: true,
    sellsDigital: false,
    priceLevel: 0.985,
    color: "#0891b2",
  },
  {
    slug: "neotech",
    name: "NeoTech Store",
    websiteUrl: "https://neotech.example",
    kind: "RETAILER",
    digitalSellerType: "AUTHORIZED",
    city: "Bengaluru",
    rating: 4.6,
    ratingCount: 2410,
    description: "Demo shop: authorised reseller with free shipping on every order.",
    shippingFee: 0,
    freeShippingFrom: null,
    deliveryDays: 2,
    sellsHardware: true,
    sellsDigital: true,
    priceLevel: 1.02,
    color: "#059669",
  },
  {
    slug: "pixelpeak",
    name: "PixelPeak Computers",
    websiteUrl: "https://pixelpeak.example",
    kind: "RETAILER",
    city: "Chennai",
    rating: 4.0,
    ratingCount: 540,
    description: "Demo shop: South India PC builder shop, keen prices on CPUs and RAM.",
    shippingFee: 79,
    freeShippingFrom: 1000,
    deliveryDays: 4,
    sellsHardware: true,
    sellsDigital: false,
    priceLevel: 0.975,
    color: "#ea580c",
  },
  {
    slug: "keykart",
    name: "KeyKart",
    websiteUrl: "https://keykart.example",
    kind: "MARKETPLACE",
    digitalSellerType: "MARKETPLACE",
    city: "Online",
    rating: 3.6,
    ratingCount: 310,
    description: "Demo marketplace: third-party sellers of software keys. Cheaper, but keys come from independent sellers.",
    shippingFee: 0,
    freeShippingFrom: null,
    deliveryDays: 0,
    sellsHardware: false,
    sellsDigital: true,
    priceLevel: 1.0,
    color: "#db2777",
  },
  // ── Feed-only demo shops: empty after seeding, filled by importing samples/feeds/* in Admin → Feeds.
  {
    slug: "lamingtonbits",
    name: "Lamington Bits",
    websiteUrl: "https://lamingtonbits.example",
    kind: "RETAILER",
    city: "Mumbai",
    rating: 4.3,
    ratingCount: 540,
    description: "Demo shop for the CSV feed sample (samples/feeds/lamington-bits.csv).",
    shippingFee: 79,
    freeShippingFrom: 1000,
    deliveryDays: 2,
    sellsHardware: false,
    sellsDigital: false,
    priceLevel: 1,
    color: "#0891b2",
    demoOffers: false,
  },
  {
    slug: "nehruplacetech",
    name: "Nehru Place Tech",
    websiteUrl: "https://nehruplacetech.example",
    kind: "RETAILER",
    city: "New Delhi",
    rating: 4.0,
    ratingCount: 275,
    description: "Demo shop for the Google Merchant XML sample (samples/feeds/nehru-place-tech.xml).",
    shippingFee: 120,
    freeShippingFrom: 1500,
    deliveryDays: 3,
    sellsHardware: false,
    sellsDigital: false,
    priceLevel: 1,
    color: "#65a30d",
    demoOffers: false,
  },
  {
    slug: "licencelane",
    name: "LicenceLane",
    websiteUrl: "https://licencelane.example",
    kind: "RETAILER",
    digitalSellerType: "AUTHORIZED",
    city: "Online",
    rating: 4.4,
    ratingCount: 190,
    description: "Demo shop for the JSON feed sample (samples/feeds/licencelane.json).",
    shippingFee: 0,
    freeShippingFrom: null,
    deliveryDays: 0,
    sellsHardware: false,
    sellsDigital: false,
    priceLevel: 1,
    color: "#9333ea",
    demoOffers: false,
  },
];
