import type {
  AmenityId,
  MenuCategoryId,
  MenuFilterId,
  MenuItemId,
  SpaceGalleryCardId,
} from '@/i18n/types';
import dayEntrancePhoto from '@/assets/maps/01-day-entrance.jpg';
import thatchedSeatingPhoto from '@/assets/maps/02-thatched-seating.jpg';
import photoStandeePhoto from '@/assets/maps/03-photo-standee.jpg';
import printedMenu1Photo from '@/assets/maps/04-printed-menu-1.jpg';
import outdoorShelterPhoto from '@/assets/maps/05-outdoor-shelter.jpg';
import nightExteriorPhoto from '@/assets/maps/06-night-exterior.jpg';
import telanganaSpecialsPhoto from '@/assets/maps/07-telangana-specials.jpg';
import printedMenu2Photo from '@/assets/maps/08-printed-menu-2.jpg';
import shelterCourtyardPhoto from '@/assets/maps/09-shelter-courtyard.jpg';
import serviceCounterPhoto from '@/assets/maps/10-service-counter.jpg';

/**
 * Verified Ground Truth & Owner-Verification Configuration
 * CityLink Café and Restaurant — Sapthagiri Colony, Karimnagar, Telangana
 */

export interface VenueHours {
  openHour: number; // 24h format
  openMinute: number;
  closeHour: number;
  closeMinute: number;
  displayEn: string;
}

export interface MenuItemConfig {
  id: MenuItemId;
  category: Exclude<MenuCategoryId, 'all'>;
  /** Canonical English dish title used for staff-readable WhatsApp Table Notes */
  titleEn: string;
  /** // TODO: VERIFY exact INR (₹) menu prices with CityLink owner */
  priceInr: number;
  isVeg: boolean;
  tags: readonly MenuFilterId[];
  prepMinutes: number;
  accentHex: string;
  /** // TODO: VERIFY real dish photo URL from @citylink_cafe_and_restaurant (null = editorial plate artwork) */
  photoUrl: string | null;
}

export interface CityLinkConfig {
  brand: {
    nameEn: string;
    nameTe: string;
    nameHi: string;
    shortWordmark: string;
    instagramHandle: string;
    instagramUrl: string;
    rating: string;
  };
  location: {
    colony: string;
    city: string;
    state: string;
    postalCode: string;
    vicinity: string;
    coordinatesLabel: string;
    // TODO: VERIFY exact Google Place / Maps share URL with owner
    mapsUrl: string;
  };
  contact: {
    // TODO: VERIFY official WhatsApp reservation number with owner (digits only with country code for wa.me)
    whatsappDigits: string;
    whatsappDisplay: string;
    // TODO: VERIFY café landline or mobile phone if different from WhatsApp
    phoneDisplay: string;
  };
  hours: VenueHours;
  assets3d: {
    // Drop-in GLB path overrides for Phase 2 ModelSlot.tsx (null = use sculpted procedural CAD geometry)
    heroCenterpieceGlb: string | null;
    menuCategoryGlbs: Partial<Record<Exclude<MenuCategoryId, 'all'>, string | null>>;
  };
  storyVisuals: {
    morningPhotoUrl: string | null;
    afternoonPhotoUrl: string | null;
    eveningPhotoUrl: string | null;
  };
  heroVisuals: {
    dayPhotoUrl: string;
    nightPhotoUrl: string;
    entrancePhotoUrl: string;
  };
}

export const CITYLINK_CONFIG: CityLinkConfig = {
  brand: {
    nameEn: 'CityLink Café & Restaurant',
    nameTe: 'సిటీలింక్ కేఫ్ & రెస్టారెంట్',
    nameHi: 'सिटीलिंक कैफे एंड रेस्टोरेंट',
    shortWordmark: 'CityLink',
    instagramHandle: '@citylink_cafe_and_restaurant',
    instagramUrl: 'https://www.instagram.com/citylink_cafe_and_restaurant',
    rating: '4.8',
  },
  location: {
    colony: 'Sapthagiri Colony',
    city: 'Karimnagar',
    state: 'Telangana',
    postalCode: '505001',
    vicinity: 'Redhills / Sapthagiri Colony · Bypass Road',
    coordinatesLabel: '18.4172° N, 79.1144° E',
    mapsUrl:
      'https://www.google.com/maps/place/CityLink+Caf%C3%A9+and+Restaurant/@18.417176,79.1118226,17z/data=!3m1!4b1!4m6!3m5!1s0x3bccd90033e9911f:0xbb3143b701b516f0!8m2!3d18.417176!4d79.1143975!16s%2Fg%2F11y16_fs2d',
  },
  contact: {
    // TODO: VERIFY WhatsApp booking confirmation preference with owner
    whatsappDigits: '919676192461',
    whatsappDisplay: '+91 96761 92461',
    phoneDisplay: '+91 96761 92461',
  },
  hours: {
    // TODO: VERIFY daily opening & closing hours with owner (default 8:30 AM – 11:30 PM IST)
    openHour: 8,
    openMinute: 30,
    closeHour: 23,
    closeMinute: 30,
    displayEn: '8:30 AM – 11:30 PM',
  },
  assets3d: {
    heroCenterpieceGlb: null,
    menuCategoryGlbs: {
      'espresso-bar': null,
      'cold-brews': null,
      'continental-plates': null,
      'bakery-bites': null,
    },
  },
  storyVisuals: {
    morningPhotoUrl: dayEntrancePhoto,
    afternoonPhotoUrl: shelterCourtyardPhoto,
    eveningPhotoUrl: nightExteriorPhoto,
  },
  heroVisuals: {
    dayPhotoUrl: dayEntrancePhoto,
    nightPhotoUrl: nightExteriorPhoto,
    entrancePhotoUrl: dayEntrancePhoto,
  },
};

export const MENU_CATEGORY_ORDER: readonly MenuCategoryId[] = [
  'all',
  'espresso-bar',
  'cold-brews',
  'continental-plates',
  'bakery-bites',
] as const;

export const MENU_FILTER_ORDER: readonly MenuFilterId[] = [
  'veg',
  'chef-pick',
  'quick-bite',
] as const;

/**
 * Curated CityLink Menu Data
 * // TODO: VERIFY exact items, INR prices, and real dish photos with owner before launch
 */
export const MENU_ITEMS: readonly MenuItemConfig[] = [
  // Espresso Bar
  {
    id: 'double-espresso',
    category: 'espresso-bar',
    titleEn: 'Classic Double Espresso',
    priceInr: 110,
    isVeg: true,
    tags: ['veg', 'quick-bite'],
    prepMinutes: 4,
    accentHex: '#B55635',
    photoUrl: photoStandeePhoto,
  },
  {
    id: 'cinnamon-cortado',
    category: 'espresso-bar',
    titleEn: 'Cinnamon Spiced Cortado',
    priceInr: 150,
    isVeg: true,
    tags: ['veg', 'chef-pick'],
    prepMinutes: 5,
    accentHex: '#C9A46B',
    photoUrl: printedMenu1Photo,
  },
  {
    id: 'hazelnut-latte',
    category: 'espresso-bar',
    titleEn: 'Roasted Hazelnut Latte',
    priceInr: 175,
    isVeg: true,
    tags: ['veg'],
    prepMinutes: 6,
    accentHex: '#A77449',
    photoUrl: serviceCounterPhoto,
  },
  {
    id: 'filter-kaapi-reserve',
    category: 'espresso-bar',
    titleEn: 'Brass-Cup Filter Kaapi',
    priceInr: 95,
    isVeg: true,
    tags: ['veg', 'quick-bite'],
    prepMinutes: 4,
    accentHex: '#8C5230',
    photoUrl: dayEntrancePhoto,
  },

  // Cold Brews & Iced Coffee
  {
    id: 'citylink-cold-coffee',
    category: 'cold-brews',
    titleEn: 'CityLink Thick Cold Coffee',
    priceInr: 165,
    isVeg: true,
    tags: ['veg', 'chef-pick'],
    prepMinutes: 5,
    accentHex: '#6F4E37',
    photoUrl: photoStandeePhoto,
  },
  {
    id: 'orange-zest-tonic',
    category: 'cold-brews',
    titleEn: 'Espresso & Valencia Tonic',
    priceInr: 185,
    isVeg: true,
    tags: ['veg'],
    prepMinutes: 5,
    accentHex: '#C86440',
    photoUrl: printedMenu2Photo,
  },
  {
    id: 'biscoff-frappe',
    category: 'cold-brews',
    titleEn: 'Caramelised Cookie Frappé',
    priceInr: 210,
    isVeg: true,
    tags: ['veg', 'chef-pick'],
    prepMinutes: 6,
    accentHex: '#B67B44',
    photoUrl: printedMenu1Photo,
  },
  {
    id: 'iced-hibiscus-tea',
    category: 'cold-brews',
    titleEn: 'Chilled Berry & Hibiscus Cooler',
    priceInr: 145,
    isVeg: true,
    tags: ['veg', 'quick-bite'],
    prepMinutes: 4,
    accentHex: '#9C4146',
    photoUrl: printedMenu2Photo,
  },

  // Continental Plates
  {
    id: 'basil-pesto-penne',
    category: 'continental-plates',
    titleEn: 'Creamy Basil Pesto Penne',
    priceInr: 260,
    isVeg: true,
    tags: ['veg', 'chef-pick'],
    prepMinutes: 15,
    accentHex: '#303B31',
    photoUrl: telanganaSpecialsPhoto,
  },
  {
    id: 'arrabbiata-rigatoni',
    category: 'continental-plates',
    titleEn: 'Roasted Garlic Arrabbiata',
    priceInr: 245,
    isVeg: true,
    tags: ['veg'],
    prepMinutes: 14,
    accentHex: '#B55635',
    photoUrl: thatchedSeatingPhoto,
  },
  {
    id: 'herb-grilled-chicken',
    category: 'continental-plates',
    titleEn: 'Herb-Seared Chicken & Mash',
    priceInr: 340,
    isVeg: false,
    tags: ['chef-pick'],
    prepMinutes: 18,
    accentHex: '#8E5835',
    photoUrl: telanganaSpecialsPhoto,
  },
  {
    id: 'truffle-mushroom-toast',
    category: 'continental-plates',
    titleEn: 'Garlic Mushroom Sourdough Melt',
    priceInr: 225,
    isVeg: true,
    tags: ['veg', 'quick-bite'],
    prepMinutes: 10,
    accentHex: '#7A634E',
    photoUrl: shelterCourtyardPhoto,
  },

  // Bakery & Quick Bites
  {
    id: 'peri-peri-fries',
    category: 'bakery-bites',
    titleEn: 'Hand-Cut Peri-Peri Fries',
    priceInr: 155,
    isVeg: true,
    tags: ['veg', 'quick-bite'],
    prepMinutes: 8,
    accentHex: '#C86440',
    photoUrl: printedMenu2Photo,
  },
  {
    id: 'pesto-paneer-panini',
    category: 'bakery-bites',
    titleEn: 'Charred Paneer & Pesto Panini',
    priceInr: 210,
    isVeg: true,
    tags: ['veg', 'quick-bite'],
    prepMinutes: 10,
    accentHex: '#3B4A3C',
    photoUrl: printedMenu1Photo,
  },
  {
    id: 'warm-fudge-brownie',
    category: 'bakery-bites',
    titleEn: 'Warm Dark-Chocolate Walnut Brownie',
    priceInr: 160,
    isVeg: true,
    tags: ['veg', 'chef-pick'],
    prepMinutes: 6,
    accentHex: '#4E3326',
    photoUrl: serviceCounterPhoto,
  },
] as const;

export interface SpaceGallerySlotConfig {
  id: SpaceGalleryCardId;
  aspectClass: string;
  accentHex: string;
  surfaceHex: string;
  photoUrl: string | null;
}

export const SPACE_GALLERY_SLOTS: readonly SpaceGallerySlotConfig[] = [
  {
    id: 'espresso-counter',
    aspectClass: 'w-[78vw] sm:w-[380px] lg:w-[420px] aspect-[4/4.6]',
    accentHex: '#B55635',
    surfaceHex: '#E5D8C5',
    photoUrl: serviceCounterPhoto,
  },
  {
    id: 'window-tables',
    aspectClass: 'w-[78vw] sm:w-[420px] lg:w-[470px] aspect-[5/4]',
    accentHex: '#303B31',
    surfaceHex: '#DDE0D5',
    photoUrl: shelterCourtyardPhoto,
  },
  {
    id: 'outdoor-patio',
    aspectClass: 'w-[78vw] sm:w-[360px] lg:w-[390px] aspect-[4/5]',
    accentHex: '#8E5835',
    surfaceHex: '#E7DAC6',
    photoUrl: outdoorShelterPhoto,
  },
  {
    id: 'brass-pendants',
    aspectClass: 'w-[78vw] sm:w-[430px] lg:w-[480px] aspect-[16/11]',
    accentHex: '#C9A46B',
    surfaceHex: '#231C18',
    photoUrl: thatchedSeatingPhoto,
  },
  {
    id: 'group-table',
    aspectClass: 'w-[78vw] sm:w-[380px] lg:w-[420px] aspect-[4/4.5]',
    accentHex: '#C86440',
    surfaceHex: '#EADCCB',
    photoUrl: nightExteriorPhoto,
  },
] as const;

export const AMENITY_ORDER: readonly AmenityId[] = [
  'outdoor-seating',
  'street-parking',
  'groups-kids',
  'upi-nfc',
] as const;

/**
 * Computes whether CityLink is currently open in IST (Asia/Kolkata).
 */
export function isVenueOpenNow(now: Date = new Date()): boolean {
  const istFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  });
  const parts = istFormatter.formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const currentMinutes = (hour % 24) * 60 + minute;
  const openMinutes = CITYLINK_CONFIG.hours.openHour * 60 + CITYLINK_CONFIG.hours.openMinute;
  const closeMinutes = CITYLINK_CONFIG.hours.closeHour * 60 + CITYLINK_CONFIG.hours.closeMinute;
  return currentMinutes >= openMinutes && currentMinutes <= closeMinutes;
}
