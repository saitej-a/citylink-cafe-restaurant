export type LanguageCode = 'en' | 'te' | 'hi';

export type MenuCategoryId =
  | 'all'
  | 'espresso-bar'
  | 'cold-brews'
  | 'continental-plates'
  | 'bakery-bites';

export type MenuFilterId = 'veg' | 'chef-pick' | 'quick-bite';

export type MenuItemId =
  | 'double-espresso'
  | 'cinnamon-cortado'
  | 'hazelnut-latte'
  | 'filter-kaapi-reserve'
  | 'citylink-cold-coffee'
  | 'orange-zest-tonic'
  | 'biscoff-frappe'
  | 'iced-hibiscus-tea'
  | 'basil-pesto-penne'
  | 'arrabbiata-rigatoni'
  | 'herb-grilled-chicken'
  | 'truffle-mushroom-toast'
  | 'peri-peri-fries'
  | 'pesto-paneer-panini'
  | 'warm-fudge-brownie';

export type SpaceGalleryCardId =
  | 'espresso-counter'
  | 'window-tables'
  | 'outdoor-patio'
  | 'brass-pendants'
  | 'group-table';

export type AmenityId =
  | 'outdoor-seating'
  | 'street-parking'
  | 'groups-kids'
  | 'upi-nfc';

export interface LocalizedMenuItem {
  name: string;
  description: string;
  tastingNote: string;
}

export interface StoryChapterCopy {
  index: string;
  timeWindow: string;
  kelvinLabel: string;
  title: string;
  subtitle: string;
  body: string;
  sensoryNote: string;
  seatingCue: string;
}

export interface SpaceGalleryCardCopy {
  title: string;
  caption: string;
  tag: string;
}

export interface GuestNoteQuote {
  id: string;
  quote: string;
  author: string;
  context: string;
}

export interface TranslationDictionary {
  meta: {
    title: string;
    description: string;
  };
  brand: {
    name: string;
    subline: string;
    locationTag: string;
  };
  nav: {
    story: string;
    menu: string;
    space: string;
    visit: string;
    reserveCta: string;
  };
  status: {
    openNow: string;
    closedNow: string;
    hoursLabel: string;
  };
  atmosphere: {
    dayLabel: string;
    nightLabel: string;
    toggleAria: string;
  };
  language: {
    enShort: string;
    teShort: string;
    hiShort: string;
    switcherLabel: string;
  };
  preloader: {
    eyebrow: string;
    line: string;
  };
  heroPreview: {
    eyebrow: string;
    headlineLine1: string;
    headlineLine2: string;
    subcopy: string;
    primaryCta: string;
    secondaryCta: string;
    scrollHint: string;
    phaseNotice: string;
    orbitCue: string;
  };
  story: {
    sectionEyebrow: string;
    sectionHeading: string;
    chapterProgressLabel: string;
    chapters: [StoryChapterCopy, StoryChapterCopy, StoryChapterCopy];
  };
  menu: {
    sectionEyebrow: string;
    sectionHeading: string;
    sectionSubcopy: string;
    priceNote: string;
    categories: Record<MenuCategoryId, string>;
    filters: Record<MenuFilterId, string>;
    nonVegLabel: string;
    emptyState: string;
    resetFilters: string;
    addToNote: string;
    addedLabel: string;
    prepLabel: string;
    tastingLabel: string;
    shortlistTitle: string;
    shortlistSubtitle: string;
    shortlistEmpty: string;
    shortlistCountSuffix: string;
    estimatedTotalLabel: string;
    carryToBooking: string;
    clearNote: string;
    items: Record<MenuItemId, LocalizedMenuItem>;
  };
  space: {
    sectionEyebrow: string;
    sectionHeading: string;
    sectionSubcopy: string;
    dragHint: string;
    instagramEyebrow: string;
    instagramCta: string;
    cards: Record<SpaceGalleryCardId, SpaceGalleryCardCopy>;
  };
  guestNotes: {
    sectionEyebrow: string;
    ratingSummary: string;
    quotes: [GuestNoteQuote, GuestNoteQuote, GuestNoteQuote];
  };
  visit: {
    sectionEyebrow: string;
    sectionHeading: string;
    sectionSubcopy: string;
    addressLabel: string;
    hoursTitle: string;
    amenitiesTitle: string;
    amenities: Record<AmenityId, string>;
    directionsCta: string;
    reserveCta: string;
    shortlistReadyHint: string;
    phoneLabel: string;
  };
  reservation: {
    drawerTitle: string;
    drawerSubtitle: string;
    closeAria: string;
    guestNameLabel: string;
    guestNamePlaceholder: string;
    dateLabel: string;
    timeLabel: string;
    partySizeLabel: string;
    seatingLabel: string;
    seatingIndoor: string;
    seatingOutdoor: string;
    notesLabel: string;
    notesPlaceholder: string;
    shortlistSectionTitle: string;
    shortlistEmptyHint: string;
    messagePreviewTitle: string;
    whatsappCta: string;
    copyCta: string;
    copiedFeedback: string;
    whatsappNotice: string;
    greetingLine: string;
    closingLine: string;
  };
  footer: {
    tagline: string;
    backToTop: string;
    copyrightNote: string;
    instagramLabel: string;
  };
  common: {
    karimnagarAddress: string;
    directions: string;
    skipToContent: string;
  };
}
