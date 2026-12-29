import { defaultSettings, defsOf, type SettingDef, type Settings } from "./settingDefs";

/**
 * Ready-made designs shown in the section editor: a full look for one section type
 * (values for its own settings), so a merchant can
 * start from a finished design instead of the default. Proof belongs to the
 * section type, never to a design: cards must not show a lift per design.
 *
 * Copy rules: no currency amounts (stores differ) and no review or customer
 * counts (a merchant would publish numbers that aren't theirs).
 *
 * Add a design: append an entry; the id must be unique and stay stable.
 */
export interface SectionTemplate {
  id: string;
  type: string;
  name: string;
  /** One short line: what the look is good for. */
  blurb: string;
  /** Section settings this design changes (keys the section doesn't have are ignored). */
  settings: Settings;
}

const SECTION_TEMPLATES: SectionTemplate[] = [
  /* Free-shipping bar */
  {
    id: "ship-ring",
    type: "free-shipping-bar",
    name: "Progress ring",
    blurb: "A ring fills up around the truck as the cart grows.",
    settings: {
      look: "ring",
      show_icon: true,
      accent_color: "#2563eb",
      background_color: "",
      text_color: "",
      show_border: true,
      corner_radius: 16,
    },
  },
  {
    id: "ship-road",
    type: "free-shipping-bar",
    name: "Road trip",
    blurb: "The truck drives along a road to the free-shipping finish.",
    settings: {
      look: "road",
      show_icon: true,
      accent_color: "#16a34a",
      background_color: "",
      text_color: "",
      show_border: true,
      corner_radius: 14,
    },
  },
  {
    id: "ship-pill",
    type: "free-shipping-bar",
    name: "Fill-up pill",
    blurb: "One slim capsule that fills with color, great in carts.",
    settings: {
      look: "pill",
      show_icon: true,
      accent_color: "#7c3aed",
      background_color: "",
      text_color: "",
      show_border: false,
      corner_radius: 12,
    },
  },

  /* Trust badges */
  {
    id: "trust-tiles",
    type: "trust-badges",
    name: "Icon tiles",
    blurb: "Big icon tiles that make each promise easy to scan.",
    settings: {
      look: "tiles",
      accent_color: "#1f3a5f",
      background_color: "#f4f7fb",
      corner_radius: 16,
    },
  },
  {
    id: "trust-split",
    type: "trust-badges",
    name: "Split panel",
    blurb: "Checkout trust on the left, your promises on the right.",
    settings: {
      look: "split",
      accent_color: "#2d4f8a",
      background_color: "#f6f8fc",
      corner_radius: 14,
    },
  },
  {
    id: "trust-strip",
    type: "trust-badges",
    name: "Slim strip",
    blurb: "A quiet one-line trust bar under the buy button.",
    settings: {
      look: "strip",
      heading: "Secure checkout",
      max_icons: 5,
      accent_color: "#7a4b2a",
      show_border: false,
      corner_radius: 8,
    },
  },

  /* Delivery promise */
  {
    id: "delivery-ticket",
    type: "delivery-promise",
    name: "Dispatch ticket",
    blurb: "Makes the order-by time the hero, like a boarding pass.",
    settings: {
      look: "ticket",
      accent_color: "#1f3a5f",
      show_border: true,
      corner_radius: 14,
    },
  },
  {
    id: "delivery-journey",
    type: "delivery-promise",
    name: "Delivery journey",
    blurb: "Each step from order to doorstep, with its date.",
    settings: {
      look: "timeline",
      accent_color: "#2f6b4f",
      show_progress: true,
      show_border: true,
      corner_radius: 16,
    },
  },
  {
    id: "delivery-chip",
    type: "delivery-promise",
    name: "Quiet chip",
    blurb: "A small line near the buy button that doesn't crowd it.",
    settings: {
      look: "chip",
      accent_color: "#7a4a1f",
      show_border: true,
      corner_radius: 12,
    },
  },

  /* Announcement bar */
  {
    id: "bar-ticker",
    type: "announcement-bar",
    name: "Scrolling ticker",
    blurb: "Every message glides past in one endless row.",
    settings: {
      look: "ticker",
      background_color: "#111111",
      text_color: "#ffffff",
      accent_color: "#ffd84d",
      text_1: "Free shipping on every order",
      icon_1: "truck",
      text_2: "New arrivals every week",
      icon_2: "sparkle",
      text_3: "Easy 30-day returns",
      icon_3: "return",
    },
  },
  {
    id: "bar-float",
    type: "announcement-bar",
    name: "Floating pill",
    blurb: "A soft capsule that floats inside the page edges.",
    settings: {
      look: "float",
      background_color: "#ffffff",
      text_color: "#1f2937",
      accent_color: "#2f6b4f",
      corner_radius: 28,
      mode: "rotate",
      padding_top: 12,
      padding_bottom: 12,
      text_1: "Free shipping on every order",
      icon_1: "truck",
      text_2: "New arrivals every week",
      icon_2: "sparkle",
      text_3: "Easy 30-day returns",
      icon_3: "return",
    },
  },
  {
    id: "bar-badge",
    type: "announcement-bar",
    name: "Two-tone badges",
    blurb: "Each message as a tag with a bold icon block.",
    settings: {
      look: "badge",
      background_color: "#f4efe6",
      text_color: "#3b2f22",
      accent_color: "#c2410c",
      corner_radius: 6,
      text_1: "Free shipping on every order",
      icon_1: "truck",
      text_2: "New arrivals every week",
      icon_2: "sparkle",
      text_3: "Easy 30-day returns",
      icon_3: "return",
    },
  },

  /* Benefit checklist */
  {
    id: "benefits-tiles",
    type: "benefit-checklist",
    name: "Icon tiles",
    blurb: "Each benefit on its own card, big icon on top.",
    settings: {
      look: "tiles",
      heading: "Why shop with us",
      text_1: "On every order",
      accent_color: "#2f6b4f",
      icon_style: "badge",
    },
  },
  {
    id: "benefits-numbered",
    type: "benefit-checklist",
    name: "Numbered list",
    blurb: "Big numbers lead each benefit, lines in between.",
    settings: {
      look: "numbered",
      heading: "What you get",
      text_1: "On every order",
      accent_color: "#1f3a5f",
    },
  },
  {
    id: "benefits-panel",
    type: "benefit-checklist",
    name: "Heading panel",
    blurb: "A bold color panel beside a clean checklist.",
    settings: {
      look: "panel",
      heading: "Shop worry-free",
      text_1: "On every order",
      accent_color: "#7a3b1e",
      background_color: "#f6f1ea",
      icon_style: "badge",
    },
  },

  /* Guarantee seal */
  {
    id: "seal-certificate",
    type: "guarantee-seal",
    name: "Certificate",
    blurb: "A centered certificate card with a ribboned seal on top.",
    settings: {
      look: "certificate",
      accent_color: "#7a5a1f",
      background_color: "#fbf7ee",
      corner_radius: 6,
    },
  },
  {
    id: "seal-ticket",
    type: "guarantee-seal",
    name: "Big number ticket",
    blurb: "A bold day count on a solid stub, text beside it.",
    settings: { look: "panel", accent_color: "#1f3a5f", corner_radius: 12 },
  },
  {
    id: "seal-strip",
    type: "guarantee-seal",
    name: "Slim strip",
    blurb: "A one-line guarantee bar with a small seal.",
    settings: {
      look: "strip",
      accent_color: "#2f6b4f",
      link_label: "Return policy",
    },
  },

  /* Review highlights */
  {
    id: "reviews-spotlight",
    type: "review-highlights",
    name: "Featured quote",
    blurb: "One standout review leads, the others stack beside it.",
    settings: {
      look: "spotlight",
      heading: "What customers say",
      rating_text: "average rating",
      accent_color: "#c2410c",
      corner_radius: 16,
    },
  },
  {
    id: "reviews-feed",
    type: "review-highlights",
    name: "Score and feed",
    blurb: "A clear score panel next to a clean list of reviews.",
    settings: {
      look: "feed",
      eyebrow: "Reviews",
      heading: "What customers say",
      rating_text: "average rating",
      accent_color: "#1f2937",
      corner_radius: 10,
    },
  },
  {
    id: "reviews-bubbles",
    type: "review-highlights",
    name: "Chat bubbles",
    blurb: "Reviews shown as friendly speech bubbles.",
    settings: {
      look: "bubbles",
      heading: "In their own words",
      rating_text: "average rating",
      accent_color: "#2f6b4f",
      corner_radius: 20,
    },
  },

  /* Bestseller badge */
  {
    id: "best-ribbon",
    type: "bestseller-badge",
    name: "Ribbon label",
    blurb: "A bold ribbon with a short caption underneath.",
    settings: {
      look: "ribbon",
      icon: "fire",
      label: "Bestseller",
      text: "A customer favourite",
      accent_color: "#b91c1c",
    },
  },
  {
    id: "best-seal",
    type: "bestseller-badge",
    name: "Award seal",
    blurb: "A small stamped seal that feels earned.",
    settings: {
      look: "seal",
      icon: "award",
      label: "Top pick",
      text: "One of our most-loved pieces",
      accent_color: "#a16207",
    },
  },
  {
    id: "best-tag",
    type: "bestseller-badge",
    name: "Hang tag",
    blurb: "A punched price-tag style label beside the title.",
    settings: {
      look: "tag",
      icon: "star",
      label: "Fan favourite",
      text: "Picked again and again",
      accent_color: "#92400e",
      background_color: "#fde68a",
    },
  },

  /* Stock urgency */
  {
    id: "stock-strip",
    type: "stock-urgency",
    name: "Accent strip",
    blurb: "A bold accent band with the stock bar along its edge.",
    settings: { look: "strip", accent_color: "#b91c1c", corner_radius: 10 },
  },
  {
    id: "stock-meter",
    type: "stock-urgency",
    name: "Battery meter",
    blurb: "A battery gauge that drains as real stock runs low.",
    settings: {
      look: "meter",
      accent_color: "#c2410c",
      background_color: "#fff7ed",
      show_border: true,
      corner_radius: 14,
    },
  },
  {
    id: "stock-tag",
    type: "stock-urgency",
    name: "Compact tag",
    blurb: "A small chip with a stock underline that sits neatly by the price.",
    settings: {
      look: "tag",
      accent_color: "#1d4ed8",
      show_border: false,
      corner_radius: 14,
    },
  },

  /* Sale countdown */
  {
    id: "count-ticket",
    type: "sale-countdown",
    name: "Coupon ticket",
    blurb: "A tear-off coupon with the countdown on the ticket.",
    settings: {
      look: "ticket",
      eyebrow: "Limited-time offer",
      message: "Our seasonal sale ends in:",
      accent_color: "#c2410c",
      corner_radius: 12,
    },
  },
  {
    id: "count-tiles",
    type: "sale-countdown",
    name: "Big tiles",
    blurb: "Centred flip-style digit tiles that grab attention.",
    settings: {
      look: "tiles",
      eyebrow: "Sale ends soon",
      message: "Last chance to shop the sale.",
      accent_color: "#f59e0b",
      background_color: "#111827",
      text_color: "#ffffff",
      show_border: false,
      corner_radius: 16,
    },
  },
  {
    id: "count-open",
    type: "sale-countdown",
    name: "Open numbers",
    blurb: "Large, light numerals in a clean editorial row.",
    settings: {
      look: "open",
      eyebrow: "Seasonal sale",
      message: "The offer closes in:",
      accent_color: "#0f766e",
      corner_radius: 8,
    },
  },

  /* Comparison table */
  {
    id: "cmp-versus",
    type: "comparison-table",
    name: "Head to head",
    blurb: "Your brand and the alternative face off feature by feature.",
    settings: {
      look: "versus",
      eyebrow: "Head to head",
      accent_color: "#2f6b4f",
      show_border: true,
      corner_radius: 20,
    },
  },
  {
    id: "cmp-panel",
    type: "comparison-table",
    name: "Bold pillar",
    blurb: "A big heading beside a table with your column in solid color.",
    settings: {
      look: "panel",
      accent_color: "#1f2a44",
      show_border: true,
      corner_radius: 12,
    },
  },
  {
    id: "cmp-cards",
    type: "comparison-table",
    name: "Feature cards",
    blurb:
      "Each feature gets its own card with a clear you-versus-them answer.",
    settings: {
      look: "cards",
      accent_color: "#7c3aed",
      show_border: false,
      corner_radius: 18,
    },
  },

  /* Category cards */
  {
    id: "cats-mosaic",
    type: "category-cards",
    name: "Bento mosaic",
    blurb: "One hero collection with smaller tiles arranged around it.",
    settings: {
      look: "mosaic",
      accent_color: "#2f6b4f",
      corner_radius: 18,
      show_count: true,
    },
  },
  {
    id: "cats-index",
    type: "category-cards",
    name: "Numbered list",
    blurb: "An editorial index of collections with small photos and arrows.",
    settings: {
      look: "index",
      accent_color: "#b45309",
      corner_radius: 10,
      show_count: true,
    },
  },
  {
    id: "cats-panels",
    type: "category-cards",
    name: "Expanding panels",
    blurb: "Tall photo panels that widen as shoppers explore them.",
    settings: {
      look: "panels",
      accent_color: "#0f766e",
      corner_radius: 20,
      columns: 5,
    },
  },

  /* Savings price */
  {
    id: "save-coupon",
    type: "savings-price",
    name: "Sale coupon",
    blurb: "A tear-off ticket that frames the saving like a coupon.",
    settings: {
      look: "coupon",
      accent_color: "#b42318",
      corner_radius: 10,
      show_note: false,
    },
  },
  {
    id: "save-card",
    type: "savings-price",
    name: "Savings card",
    blurb: "A full-width card with an icon badge, the saving and a short note.",
    settings: {
      look: "card",
      accent_color: "#0f766e",
      corner_radius: 12,
      show_note: true,
      note: "Sale price on this item",
    },
  },
  {
    id: "save-headline",
    type: "savings-price",
    name: "Big savings",
    blurb: "The saving as a bold headline with highlighted amounts.",
    settings: { look: "headline", accent_color: "#1d4ed8", show_note: false },
  },

  /* Price per portion */
  {
    id: "ppu-stat",
    type: "price-per-unit",
    name: "Unit price tile",
    blurb: "The price per unit as one big, easy-to-read number.",
    settings: { look: "stat", accent_color: "#2f6b4f", corner_radius: 14 },
  },
  {
    id: "ppu-receipt",
    type: "price-per-unit",
    name: "Till receipt",
    blurb: "A torn receipt slip with a dotted line to the unit price.",
    settings: {
      look: "receipt",
      accent_color: "#7c3aed",
      corner_radius: 8,
      show_sizes: true,
    },
  },
  {
    id: "ppu-banner",
    type: "price-per-unit",
    name: "Value banner",
    blurb: "A centred band that puts the unit price front and centre.",
    settings: {
      look: "banner",
      accent_color: "#facc15",
      background_color: "#1f2937",
      text_color: "#f9fafb",
      note: "",
    },
  },

  /* Feature callouts */
  {
    id: "callouts-diagram",
    type: "feature-callouts",
    name: "Spec diagram",
    blurb: "Callouts arranged around the product like a spec sheet.",
    settings: { look: "diagram", accent_color: "#2f6b4f", corner_radius: 18 },
  },
  {
    id: "callouts-overlay",
    type: "feature-callouts",
    name: "Image with panel",
    blurb: "A full-width photo with the details on a frosted panel.",
    settings: {
      look: "overlay",
      subheading: "The small details that make a big difference.",
      accent_color: "#1f3a5f",
      corner_radius: 22,
    },
  },
  {
    id: "callouts-row",
    type: "feature-callouts",
    name: "Feature row",
    blurb: "Product photo up top, numbered features side by side below.",
    settings: { look: "row", accent_color: "#b4532a", corner_radius: 12 },
  },

  /* Promo banner */
  {
    id: "promo-ticket",
    type: "promo-banner",
    name: "Coupon ticket",
    blurb: "A tear-off coupon with the code on its own stub.",
    settings: {
      look: "ticket",
      layout: "split",
      badge: "Members",
      heading: "Extra savings this week",
      new_text: "",
      code_label: "Use code",
      accent_color: "#7a3cff",
      corner_radius: 14,
    },
  },
  {
    id: "promo-poster",
    type: "promo-banner",
    name: "Image poster",
    blurb: "Your photo fills the banner with the offer on top.",
    settings: {
      look: "poster",
      heading: "The season sale is on",
      new_text: "",
      text: "Fresh markdowns on favourites. While stocks last.",
      accent_color: "#d7262e",
      corner_radius: 20,
    },
  },
  {
    id: "promo-headline",
    type: "promo-banner",
    name: "Big headline",
    blurb: "Oversized sale type with a countdown up top.",
    settings: {
      look: "headline",
      layout: "full",
      new_text: "",
      heading: "Sale now on",
      accent_color: "#111111",
      show_border: false,
      corner_radius: 8,
    },
  },

  /* Sticky add to cart */
  {
    id: "sticky-capsule",
    type: "sticky-atc",
    name: "Floating capsule",
    blurb: "A compact pill that floats in the corner with the price up front.",
    settings: {
      look: "capsule",
      accent_color: "#c2410c",
      corner_radius: 14,
      show_border: true,
    },
  },
  {
    id: "sticky-dock",
    type: "sticky-atc",
    name: "Docked bar",
    blurb: "A full-width bar docked to the screen edge with a bold button.",
    settings: {
      look: "dock",
      accent_color: "#2f6b4f",
      background_color: "#f6f1ea",
      show_border: false,
      corner_radius: 12,
    },
  },
  {
    id: "sticky-express",
    type: "sticky-atc",
    name: "Express button",
    blurb: "One big button that shows the live price as you scroll.",
    settings: {
      look: "express",
      accent_color: "#1d4ed8",
      corner_radius: 20,
      button_label: "Add to cart",
    },
  },

  /* Details accordion */
  {
    id: "acc-cards",
    type: "details-accordion",
    name: "Separate cards",
    blurb: "Each detail sits on its own card that lifts when opened.",
    settings: {
      look: "cards",
      accent_color: "#2f6b4f",
      corner_radius: 14,
      show_icons: true,
    },
  },
  {
    id: "acc-editorial",
    type: "details-accordion",
    name: "Numbered editorial",
    blurb: "Big numbered rows with a magazine-style heading column.",
    settings: {
      look: "editorial",
      heading: "The details",
      accent_color: "#9a3412",
      corner_radius: 0,
    },
  },
  {
    id: "acc-tiles",
    type: "details-accordion",
    name: "Icon tiles",
    blurb: "A grid of icon tiles that open into full-width answers.",
    settings: {
      look: "tiles",
      accent_color: "#2f6b4f",
      corner_radius: 14,
      show_icons: true,
      first_open: false,
    },
  },

  /* added-popup */
  {
    id: "addp-drawer",
    type: "added-popup",
    name: "Side panel",
    blurb:
      "A full-height panel slides in from the right with the buttons pinned to its foot.",
    settings: { look: "drawer", accent_color: "#1f2937", corner_radius: 18 },
  },
  {
    id: "addp-corner",
    type: "added-popup",
    name: "Corner card",
    blurb:
      "A light notification card in the corner that keeps the page in view.",
    settings: { look: "corner", accent_color: "#111111", corner_radius: 14 },
  },
  {
    id: "addp-showcase",
    type: "added-popup",
    name: "Product showcase",
    blurb: "A wide card with the product photo filling one side.",
    settings: {
      look: "showcase",
      accent_color: "#7c2d12",
      background_color: "#fffaf5",
      corner_radius: 20,
    },
  },

  /* addon-extras */
  {
    id: "addon-chips",
    type: "addon-extras",
    name: "Quick chips",
    blurb: "Each extra as a small pill that turns into a tick when picked.",
    settings: {
      look: "chips",
      accent_color: "#2f6b4f",
      show_border: true,
      corner_radius: 12,
    },
  },
  {
    id: "addon-panel",
    type: "addon-extras",
    name: "Switch panel",
    blurb: "One tidy card with a row per extra and an on/off switch.",
    settings: {
      look: "panel",
      accent_color: "#1f4e79",
      show_border: true,
      corner_radius: 14,
    },
  },
  {
    id: "addon-rail",
    type: "addon-extras",
    name: "Photo rail",
    blurb: "A swipeable row of tall photo cards with a round add button.",
    settings: {
      look: "rail",
      accent_color: "#7a4b2a",
      show_image: true,
      image_fit: "cover",
      show_border: true,
      corner_radius: 16,
    },
  },

  /* atc-cheer */
  {
    id: "cheer-banner",
    type: "atc-cheer",
    name: "Accent banner",
    blurb:
      "A full-width notice with an accent edge and the message over the subline.",
    settings: { look: "banner", accent_color: "#1d4ed8", corner_radius: 10 },
  },
  {
    id: "cheer-stamp",
    type: "atc-cheer",
    name: "Centred stamp",
    blurb: "A big ringed tick with the message centred under it.",
    settings: {
      look: "stamp",
      accent_color: "#2e7d32",
      animation: "confetti",
      corner_radius: 16,
    },
  },
  {
    id: "cheer-bubble",
    type: "atc-cheer",
    name: "Speech bubble",
    blurb: "A compact filled bubble that points at the Add to cart button.",
    settings: {
      look: "bubble",
      accent_color: "#111111",
      animation: "bounce",
      corner_radius: 14,
    },
  },

  /* before-after */
  {
    id: "ba-panel",
    type: "before-after",
    name: "Colour panel",
    blurb: "Your story on a bold colour panel joined to the slider.",
    settings: {
      look: "panel",
      text_position: "left",
      accent_color: "#1f3d33",
      handle_style: "light",
      corner_radius: 20,
      pairs_layout: "row",
    },
  },
  {
    id: "ba-zigzag",
    type: "before-after",
    name: "Story rows",
    blurb: "One numbered row per result, photos alternating left and right.",
    settings: {
      look: "zigzag",
      accent_color: "#b4532a",
      handle_style: "knob",
      aspect: "landscape",
      corner_radius: 14,
    },
  },
  {
    id: "ba-legend",
    type: "before-after",
    name: "Framed prints",
    blurb:
      "Each comparison framed like a print, with a clear legend underneath.",
    settings: {
      look: "legend",
      pairs_layout: "grid",
      text_position: "above",
      handle_style: "line",
      accent_color: "#2f4b6e",
      corner_radius: 10,
    },
  },

  /* bento-gallery */
  {
    id: "bn-film",
    type: "bento-gallery",
    name: "Film strip",
    blurb: "A swipeable strip of tall, numbered photos beside your heading.",
    settings: {
      look: "film",
      captions: "overlay",
      gap: "medium",
      accent_color: "#c2572b",
      corner_radius: 18,
    },
  },
  {
    id: "bn-masonry",
    type: "bento-gallery",
    name: "Masonry wall",
    blurb: "Staggered columns of mixed-shape photos, like a mood board.",
    settings: {
      look: "masonry",
      captions: "below",
      gap: "small",
      header_align: "center",
      accent_color: "#3d4a3f",
      corner_radius: 8,
    },
  },
  {
    id: "bn-spotlight",
    type: "bento-gallery",
    name: "Spotlight banner",
    blurb: "One wide hero photo with an even row of looks underneath.",
    settings: {
      look: "spotlight",
      captions: "overlay",
      gap: "small",
      accent_color: "#1e3a5f",
      corner_radius: 12,
    },
  },

  /* blog-posts */
  {
    id: "blog-list",
    type: "blog-posts",
    name: "Journal list",
    blurb: "Text-led rows with the date up front and a small photo at the end.",
    settings: {
      look: "list",
      accent_color: "#7a4b2a",
      corner_radius: 10,
      show_excerpt: true,
      read_more: "Read more",
    },
  },
  {
    id: "blog-cover",
    type: "blog-posts",
    name: "Cover stories",
    blurb: "Full-photo cards with the headline on the image, first story wide.",
    settings: {
      look: "cover",
      accent_color: "#1f4d3a",
      corner_radius: 18,
      count: 3,
      show_read_time: true,
    },
  },
  {
    id: "blog-numbered",
    type: "blog-posts",
    name: "Numbered picks",
    blurb: "Big outlined numbers lead each post, like an editor's top picks.",
    settings: {
      look: "numbered",
      accent_color: "#2f4b6e",
      columns: 3,
      corner_radius: 8,
      heading: "Worth a read",
    },
  },

  /* cart-savings */
  {
    id: "csv-receipt",
    type: "cart-savings",
    name: "Receipt slip",
    blurb:
      "A paper slip with a torn edge, the saving on top and dotted lines below.",
    settings: {
      look: "receipt",
      icon: "tag",
      subtext: "Already taken off your total.",
      show_breakdown: true,
      accent_color: "#1b7f3b",
      corner_radius: 10,
    },
  },
  {
    id: "csv-bignum",
    type: "cart-savings",
    name: "Big saving",
    blurb: "The amount saved as a large headline, the breakdown beside it.",
    settings: {
      look: "bignum",
      subtext: "Already taken off your total.",
      show_breakdown: true,
      accent_color: "#166534",
      show_border: true,
      corner_radius: 12,
    },
  },
  {
    id: "csv-chips",
    type: "cart-savings",
    name: "Compact chips",
    blurb: "One slim line with each saving as a small pill.",
    settings: {
      look: "chips",
      icon: "sparkle",
      subtext: "",
      show_breakdown: true,
      accent_color: "#047857",
      show_border: false,
      corner_radius: 22,
    },
  },

  /* cart-timer */
  {
    id: "hld-strip",
    type: "cart-timer",
    name: "Slim strip",
    blurb:
      "A quiet centred line between two thin rules at the top of the cart.",
    settings: {
      look: "strip",
      mode: "note",
      icon: "clock",
      note_text: "Items in your cart aren't reserved",
      note_subtext: "Check out when you're ready to make them yours.",
      accent_color: "#475569",
    },
  },
  {
    id: "hld-stack",
    type: "cart-timer",
    name: "Centred card",
    blurb:
      "A calm card with the icon in a circle and the message centred below.",
    settings: {
      look: "stack",
      mode: "note",
      icon: "clock",
      note_text: "Items in your cart aren't reserved",
      note_subtext:
        "Stock isn't held for carts, so check out when you're ready.",
      accent_color: "#1d4ed8",
      corner_radius: 16,
    },
  },
  {
    id: "hld-tab",
    type: "cart-timer",
    name: "Icon tab",
    blurb: "The icon on a solid side panel, the message beside it.",
    settings: {
      look: "tab",
      mode: "note",
      icon: "clock",
      note_text: "Items in your cart aren't reserved",
      note_subtext: "Check out to make them yours.",
      accent_color: "#b45309",
      corner_radius: 10,
    },
  },

  /* certified-seals */
  {
    id: "seals-medals",
    type: "certified-seals",
    name: "Medallions",
    blurb:
      "Each seal on a large round disc, with the heading between two rules.",
    settings: {
      look: "medals",
      layout: "row",
      accent_color: "#1d4ed8",
      show_border: true,
      corner_radius: 16,
    },
  },
  {
    id: "seals-list",
    type: "certified-seals",
    name: "Seal checklist",
    blurb: "One row per seal with its explanation written out beside it.",
    settings: {
      look: "list",
      layout: "row",
      popovers: false,
      accent_color: "#166534",
      show_border: true,
      corner_radius: 12,
    },
  },
  {
    id: "seals-ribbon",
    type: "certified-seals",
    name: "Seal ribbon",
    blurb: "A slim solid band with your seals as small inline marks.",
    settings: {
      look: "ribbon",
      layout: "row",
      accent_color: "#1e3a8a",
      corner_radius: 10,
    },
  },

  /* complete-the-look */
  {
    id: "ctl-board",
    type: "complete-the-look",
    name: "Outfit board",
    blurb: "One hero product with the rest of the outfit stacked beside it.",
    settings: {
      look: "board",
      heading: "Complete the look",
      limit: 3,
      accent_color: "#2f2a26",
      show_border: false,
      corner_radius: 14,
    },
  },
  {
    id: "ctl-bundle",
    type: "complete-the-look",
    name: "Bundle row",
    blurb: "Round product photos joined by plus signs, like a ready-made set.",
    settings: {
      look: "bundle",
      heading: "Wear it together",
      limit: 3,
      accent_color: "#2f6b4f",
      background_color: "#f6f8f5",
      show_border: false,
      corner_radius: 18,
    },
  },
  {
    id: "ctl-editorial",
    type: "complete-the-look",
    name: "Editorial side",
    blurb: "A bold heading column beside tall product tiles with quick add.",
    settings: {
      look: "editorial",
      heading: "Finish the outfit",
      limit: 3,
      accent_color: "#9a4b2f",
      background_color: "#faf6f1",
      show_border: false,
      corner_radius: 10,
    },
  },

  /* customer-photos */
  {
    id: "ugc-polaroid",
    type: "customer-photos",
    name: "Polaroid wall",
    blurb:
      "Buyer photos as taped, tilted instant prints with the words underneath.",
    settings: {
      look: "polaroid",
      layout: "grid",
      captions: "below",
      accent_color: "#c98a3a",
      corner_radius: 4,
    },
  },
  {
    id: "ugc-quotes",
    type: "customer-photos",
    name: "Quote cards",
    blurb: "Each photo paired with the buyer's own words in a large quote.",
    settings: {
      look: "quotes",
      layout: "strip",
      captions: "below",
      accent_color: "#7a3e5c",
      corner_radius: 18,
    },
  },
  {
    id: "ugc-feature",
    type: "customer-photos",
    name: "Feature mosaic",
    blurb: "One big buyer photo leads a mosaic of the rest.",
    settings: {
      look: "feature",
      layout: "grid",
      captions: "overlay",
      accent_color: "#24465f",
      corner_radius: 12,
    },
  },

  /* discount-applied */
  {
    id: "dsc-card",
    type: "discount-applied",
    name: "Alert card",
    blurb:
      "A light floating card with an accent rail confirms the code is active.",
    settings: {
      look: "card",
      style: "bar",
      accent_color: "#1f7a4d",
      corner_radius: 12,
      margin_top: 10,
      margin_bottom: 10,
    },
  },
  {
    id: "dsc-pill",
    type: "discount-applied",
    name: "Floating pill",
    blurb:
      "A compact capsule that sizes to its message, with the close button inline.",
    settings: {
      look: "pill",
      style: "toast",
      toast_seconds: 8,
      accent_color: "#111827",
    },
  },
  {
    id: "dsc-split",
    type: "discount-applied",
    name: "Split banner",
    blurb:
      "A full-width two-tone strip with an angled accent panel holding the tag icon.",
    settings: {
      look: "split",
      style: "bar",
      accent_color: "#b45309",
      corner_radius: 0,
    },
  },

  /* empty-cart */
  {
    id: "empty-hero",
    type: "empty-cart",
    name: "Split hero",
    blurb:
      "A tinted message panel beside a two-by-two grid of quick-add picks.",
    settings: {
      look: "hero",
      align: "left",
      layout: "grid",
      link_style: "chips",
      accent_color: "#1f2a24",
      corner_radius: 16,
    },
  },
  {
    id: "empty-list",
    type: "empty-cart",
    name: "Compact list",
    blurb: "One tidy column with slim product rows and an add button on each.",
    settings: {
      look: "list",
      align: "left",
      link_style: "chips",
      picks_heading: "Popular right now",
      accent_color: "#3b4b8c",
      corner_radius: 12,
    },
  },
  {
    id: "empty-spotlight",
    type: "empty-cart",
    name: "Spotlight",
    blurb:
      "A big framed icon and headline over tinted tiles with add buttons on the photos.",
    settings: {
      look: "spotlight",
      align: "center",
      layout: "grid",
      link_style: "chips",
      accent_color: "#9a3412",
      corner_radius: 18,
    },
  },

  /* exit-intent */
  {
    id: "exit-split",
    type: "exit-intent",
    name: "Split panel",
    blurb:
      "The message sits on a tinted side panel with the products beside it.",
    settings: { look: "split", accent_color: "#1e3a8a", corner_radius: 18 },
  },
  {
    id: "exit-sheet",
    type: "exit-intent",
    name: "Bottom sheet",
    blurb:
      "A full-width panel along the bottom with a swipeable row of products.",
    settings: { look: "sheet", accent_color: "#111111", corner_radius: 20 },
  },
  {
    id: "exit-ranked",
    type: "exit-intent",
    name: "Top picks list",
    blurb: "A narrow card that ranks your favourites in a numbered list.",
    settings: {
      look: "ranked",
      accent_color: "#b45309",
      heading: "Our top picks",
      corner_radius: 16,
    },
  },

  /* expert-pick */
  {
    id: "ep-spotlight",
    type: "expert-pick",
    name: "Centered spotlight",
    blurb: "The expert's portrait on top with their words centered below.",
    settings: {
      look: "spotlight",
      layout: "card",
      accent_color: "#7a4b2a",
      background_color: "#faf6f1",
      corner_radius: 20,
      show_border: false,
    },
  },
  {
    id: "ep-letter",
    type: "expert-pick",
    name: "Signed note",
    blurb:
      "The quote reads like a personal note, signed with the expert's face and name.",
    settings: {
      look: "letter",
      layout: "card",
      accent_color: "#1f4e79",
      background_color: "#f5f8fb",
      corner_radius: 6,
      show_border: false,
    },
  },
  {
    id: "ep-split",
    type: "expert-pick",
    name: "Photo panel",
    blurb: "A large photo of the expert beside a bold colored quote panel.",
    settings: {
      look: "split",
      layout: "card",
      accent_color: "#2f4f3e",
      corner_radius: 18,
      show_border: false,
    },
  },

  /* faq */
  {
    id: "faq-numbered",
    type: "faq",
    name: "Numbered index",
    blurb: "An editorial list with big 01, 02 numbers and a tinted open row.",
    settings: {
      look: "numbered",
      align: "left",
      topic_style: "pills",
      accent_color: "#1f3a5f",
      corner_radius: 10,
    },
  },
  {
    id: "faq-chat",
    type: "faq",
    name: "Chat bubbles",
    blurb: "Questions read like messages and answers pop back as replies.",
    settings: {
      look: "chat",
      eyebrow: "Ask us anything",
      topic_style: "pills",
      accent_color: "#5b3fd1",
      corner_radius: 18,
    },
  },
  {
    id: "faq-tiles",
    type: "faq",
    name: "Tile grid",
    blurb: "Every question is its own tile in a tidy two-up grid.",
    settings: {
      look: "tiles",
      columns: "2",
      topic_style: "headings",
      accent_color: "#b4532a",
      corner_radius: 16,
    },
  },

  /* fit-confidence */
  {
    id: "fit-gauge",
    type: "fit-confidence",
    name: "Fit gauge",
    blurb: "A half-dial with a needle that points at this product's fit.",
    settings: {
      look: "gauge",
      heading: "How does it fit?",
      show_stat: false,
      returns_text: "Not the right fit? Exchanges are easy.",
      accent_color: "#2f6b4f",
      show_border: true,
      corner_radius: 16,
    },
  },
  {
    id: "fit-dots",
    type: "fit-confidence",
    name: "Dot scale",
    blurb: "The fit verdict as a headline over a clean dotted scale.",
    settings: {
      look: "dots",
      heading: "Fit",
      show_stat: false,
      returns_text: "Not the right fit? Exchanges are easy.",
      accent_color: "#1f2937",
      show_border: true,
      corner_radius: 12,
    },
  },
  {
    id: "fit-split",
    type: "fit-confidence",
    name: "Verdict panel",
    blurb: "A solid color panel with the verdict beside the size scale.",
    settings: {
      look: "split",
      heading: "How does it fit?",
      show_stat: false,
      returns_text: "Not the right fit? Exchanges are easy.",
      accent_color: "#7a3e5b",
      background_color: "#faf7f2",
      show_border: true,
      corner_radius: 14,
    },
  },

  /* free-gift-progress */
  {
    id: "gift-ticket",
    type: "free-gift-progress",
    name: "Gift ticket",
    blurb:
      "A voucher with a perforated stub that holds the gift and its value.",
    settings: {
      look: "ticket",
      eyebrow: "Your gift",
      accent_color: "#9d174d",
      show_border: true,
      corner_radius: 14,
    },
  },
  {
    id: "gift-reveal",
    type: "free-gift-progress",
    name: "Gift reveal",
    blurb:
      "A centred card with the gift in a ring that rises above the top edge.",
    settings: {
      look: "reveal",
      eyebrow: "Free gift",
      accent_color: "#6d28d9",
      show_border: false,
      corner_radius: 18,
    },
  },
  {
    id: "gift-goal",
    type: "free-gift-progress",
    name: "Goal line",
    blurb: "A bold progress line with the gift waiting as the finish marker.",
    settings: {
      look: "goal",
      eyebrow: "Free gift",
      accent_color: "#0f766e",
      show_border: false,
      corner_radius: 12,
    },
  },

  /* hero-slideshow */
  {
    id: "hs-split",
    type: "hero-slideshow",
    name: "Split screen",
    blurb:
      "Photo on one half, the headline and buttons on a calm panel beside it.",
    settings: {
      look: "split",
      accent_color: "#2f6b4f",
      background_color: "#f4f1ea",
      text_color: "#1d2420",
      corner_radius: 18,
      heading_size: "medium",
      button_style: "accent",
    },
  },
  {
    id: "hs-overlap",
    type: "hero-slideshow",
    name: "Overlap card",
    blurb:
      "An inset photo with a white card that overlaps its edge, editorial style.",
    settings: {
      look: "overlap",
      accent_color: "#1f2937",
      corner_radius: 16,
      heading_size: "large",
      button_style: "dark",
    },
  },
  {
    id: "hs-caption",
    type: "hero-slideshow",
    name: "Bottom caption",
    blurb:
      "Full photo with a frosted caption bar, progress bars and a slide counter.",
    settings: {
      look: "caption",
      accent_color: "#c2410c",
      corner_radius: 8,
      height: "large",
      text_color_1: "#ffffff",
      text_color_2: "#ffffff",
      text_color_3: "#ffffff",
      overlay_1: 10,
      overlay_2: 10,
      overlay_3: 10,
    },
  },

  /* how-it-works */
  {
    id: "how-zigzag",
    type: "how-it-works",
    name: "Zigzag path",
    blurb: "Steps take turns on each side of a centre line.",
    settings: {
      look: "zigzag",
      marker: "icon",
      accent_color: "#2f6b4f",
      corner_radius: 16,
    },
  },
  {
    id: "how-panels",
    type: "how-it-works",
    name: "Big number panels",
    blurb: "Outlined 01 to 04 numerals lead each step panel.",
    settings: {
      look: "panels",
      align: "left",
      accent_color: "#1f3a5f",
      corner_radius: 12,
    },
  },
  {
    id: "how-arrows",
    type: "how-it-works",
    name: "Arrow band",
    blurb: "Arrow segments deepen in colour toward the final step.",
    settings: {
      look: "arrows",
      marker: "number",
      accent_color: "#b4532a",
      corner_radius: 14,
    },
  },

  /* ingredients */
  {
    id: "ing-index",
    type: "ingredients",
    name: "Editorial index",
    blurb: "Numbered rows between fine lines, like a magazine index.",
    settings: {
      look: "index",
      media_style: "circle",
      detail_mode: "expand",
      accent_color: "#1f3a5f",
      corner_radius: 12,
    },
  },
  {
    id: "ing-mosaic",
    type: "ingredients",
    name: "Photo mosaic",
    blurb: "Photo tiles with one big feature tile and names over the image.",
    settings: {
      look: "mosaic",
      detail_mode: "popup",
      accent_color: "#2f6b4f",
      corner_radius: 18,
    },
  },
  {
    id: "ing-badges",
    type: "ingredients",
    name: "Round badges",
    blurb: "Centred round medallions with a ring and the amount as a pill.",
    settings: {
      look: "badges",
      detail_mode: "popup",
      accent_color: "#b4532a",
      corner_radius: 16,
    },
  },

  /* limited-edition */
  {
    id: "ltd-seal",
    type: "limited-edition",
    name: "Centered seal",
    blurb: "A double-framed stamp with the line set beneath it.",
    settings: { look: "seal", icon: "award", accent_color: "#7c2d12" },
  },
  {
    id: "ltd-bar",
    type: "limited-edition",
    name: "Split bar",
    blurb:
      "One joined bar: a solid label block on the left, the line on the right.",
    settings: {
      look: "bar",
      icon: "sparkle",
      accent_color: "#111827",
      corner_radius: 8,
    },
  },
  {
    id: "ltd-tab",
    type: "limited-edition",
    name: "Tab card",
    blurb: "An outlined card with the label sitting on its top edge.",
    settings: {
      look: "tab",
      icon: "star",
      accent_color: "#6d28d9",
      corner_radius: 14,
    },
  },

  /* popularity-badge */
  {
    id: "pop-medal",
    type: "popularity-badge",
    name: "Centered medal",
    blurb: "A ringed icon disc over the claim, framed by two thin rules.",
    settings: {
      look: "medal",
      claim: "A customer favourite",
      sub_line: "Chosen again and again",
      icon: "award",
      accent_color: "#b45309",
    },
  },
  {
    id: "pop-duo",
    type: "popularity-badge",
    name: "Two-part chip",
    blurb: "A solid icon block joined to the claim and its second line.",
    settings: {
      look: "duo",
      claim: "A customer favourite",
      sub_line: "One of our most loved pieces",
      icon: "heart",
      accent_color: "#be123c",
      corner_radius: 10,
    },
  },
  {
    id: "pop-headline",
    type: "popularity-badge",
    name: "Editorial headline",
    blurb: "A small eyebrow over a big claim with an accent rule on the left.",
    settings: {
      look: "headline",
      claim: "Our community's top pick",
      sub_line: "Staff and shopper favourite",
      icon: "star",
      accent_color: "#1e3a8a",
    },
  },

  /* press-logos */
  {
    id: "press-wall",
    type: "press-logos",
    name: "Logo wall",
    blurb: "Every logo in its own cell of a neat ruled grid.",
    settings: {
      look: "wall",
      layout: "strip",
      greyscale: true,
      corner_radius: 12,
    },
  },
  {
    id: "press-label",
    type: "press-logos",
    name: "Side label",
    blurb: "Your heading as a label on the left, logos lined up beside it.",
    settings: {
      look: "label",
      layout: "strip",
      accent_color: "#b45309",
      greyscale: true,
      corner_radius: 10,
    },
  },
  {
    id: "press-band",
    type: "press-logos",
    name: "Dark band",
    blurb: "Logos knocked out in white on a solid dark band.",
    settings: {
      look: "band",
      layout: "strip",
      accent_color: "#111827",
      greyscale: true,
      corner_radius: 14,
    },
  },

  /* product-spotlight */
  {
    id: "spt-overlay",
    type: "product-spotlight",
    name: "Photo overlay",
    blurb: "A big product photo with the buy panel floating over it.",
    settings: {
      look: "overlay",
      image_ratio: "portrait",
      accent_color: "#1c1c1c",
      corner_radius: 20,
      eyebrow: "Featured",
    },
  },
  {
    id: "spt-centered",
    type: "product-spotlight",
    name: "Centered column",
    blurb: "Name and price first, then the photo and buying, all centered.",
    settings: {
      look: "centered",
      card_style: "plain",
      image_ratio: "square",
      accent_color: "#5b3a8c",
      corner_radius: 14,
      eyebrow: "Our pick",
    },
  },
  {
    id: "spt-compact",
    type: "product-spotlight",
    name: "Compact row",
    blurb: "A small photo beside a tight buy panel that fits anywhere.",
    settings: {
      look: "compact",
      card_style: "card",
      image_ratio: "square",
      accent_color: "#b4532a",
      corner_radius: 12,
      show_quantity: false,
    },
  },

  /* product-tabs */
  {
    id: "tabs-rail",
    type: "product-tabs",
    name: "Side tabs",
    blurb: "Tabs as a side menu next to the product row, underlined on phones.",
    settings: {
      look: "rail",
      heading: "Shop by category",
      accent_color: "#1f2937",
      columns: 3,
      show_rating: false,
    },
  },
  {
    id: "tabs-bento",
    type: "product-tabs",
    name: "Feature grid",
    blurb: "One big featured product with four smaller ones beside it.",
    settings: {
      look: "bento",
      heading: "Our favorites",
      accent_color: "#2f2a26",
      show_rating: false,
      corner_radius: 16,
    },
  },
  {
    id: "tabs-stack",
    type: "product-tabs",
    name: "Compact list",
    blurb: "A tidy two-column list of product rows with quick add.",
    settings: {
      look: "stack",
      heading: "Shop the range",
      limit: 6,
      accent_color: "#2f6b4f",
      show_rating: false,
      corner_radius: 10,
    },
  },

  /* promo-code-box */
  {
    id: "cod-ticket",
    type: "promo-code-box",
    name: "Ticket stub",
    blurb:
      "A tear-off ticket with the saving on a striped stub and notched edges.",
    settings: {
      look: "ticket",
      badge: "10% OFF",
      offer: "Your welcome offer",
      details: "Use it at checkout. One code per order.",
      show_border: false,
      accent_color: "#c2410c",
      corner_radius: 14,
    },
  },
  {
    id: "cod-card",
    type: "promo-code-box",
    name: "Gift card",
    blurb:
      "A centred card with the saving up top and the code as one big tap-to-copy field.",
    settings: {
      look: "card",
      badge: "10% OFF",
      offer: "A little welcome gift",
      details: "Use it at checkout. One code per order.",
      show_border: false,
      accent_color: "#7c3aed",
      corner_radius: 18,
    },
  },
  {
    id: "cod-sticker",
    type: "promo-code-box",
    name: "Sticker",
    blurb: "A round tilted sticker with the saving next to a pill-shaped code.",
    settings: {
      look: "sticker",
      badge: "10% OFF",
      offer: "Treat yourself today",
      details: "Use it at checkout. One code per order.",
      show_border: true,
      accent_color: "#0f766e",
      corner_radius: 16,
    },
  },

  /* purchase-counter */
  {
    id: "sld-stat",
    type: "purchase-counter",
    name: "Stat tile",
    blurb:
      "The rounded number stands big in a bordered tile with the message under it.",
    settings: {
      look: "stat",
      icon: "trend",
      accent_color: "#047857",
      corner_radius: 14,
    },
  },
  {
    id: "sld-banner",
    type: "purchase-counter",
    name: "Solid banner",
    blurb: "A full-width centered bar in your accent color.",
    settings: {
      look: "banner",
      icon: "users",
      accent_color: "#1f2937",
      corner_radius: 8,
    },
  },
  {
    id: "sld-tag",
    type: "purchase-counter",
    name: "Number tag",
    blurb: "The number sits in a small price-tag shape before plain words.",
    settings: { look: "tag", icon: "cart", accent_color: "#c2410c" },
  },

  /* quality-highlights */
  {
    id: "qlt-tiles",
    type: "quality-highlights",
    name: "Icon tiles",
    blurb: "Equal tiles with a filled icon disc above each claim.",
    settings: {
      look: "tiles",
      accent_color: "#2f6b4f",
      corner_radius: 14,
      alignment: "center",
      text_1: "Natural materials",
      text_2: "Made in Europe",
      text_3: "Built to last",
      text_4: "Easy care",
    },
  },
  {
    id: "qlt-strip",
    type: "quality-highlights",
    name: "Divided strip",
    blurb: "One framed bar with each claim in its own cell.",
    settings: {
      look: "strip",
      accent_color: "#1f3a5f",
      corner_radius: 10,
      text_1: "Natural materials",
      text_2: "Made in Europe",
      text_3: "Built to last",
    },
  },
  {
    id: "qlt-ledger",
    type: "quality-highlights",
    name: "Spec list",
    blurb: "A ruled value line over checked rows, like a spec sheet.",
    settings: {
      look: "ledger",
      show_line: true,
      line: "Natural materials, made in Europe to last for years",
      line_color: "text",
      accent_color: "#8a5a2b",
      corner_radius: 8,
    },
  },

  /* second-item-offer */
  {
    id: "duo-pair",
    type: "second-item-offer",
    name: "Centered pair",
    blurb:
      "A centred offer card with two overlapping discs and a full-width button.",
    settings: {
      look: "pair",
      accent_color: "#0f766e",
      show_border: true,
      corner_radius: 16,
    },
  },
  {
    id: "duo-stamp",
    type: "second-item-offer",
    name: "Coupon ticket",
    blurb: "A coupon with a coloured stub, a dashed tear line and notches.",
    settings: {
      look: "stamp",
      accent_color: "#b4532a",
      show_border: true,
      corner_radius: 12,
    },
  },
  {
    id: "duo-strip",
    type: "second-item-offer",
    name: "Slim strip",
    blurb: "One slim bar with the offer inline and the button as a link.",
    settings: {
      look: "strip",
      accent_color: "#1f4e79",
      show_border: true,
      corner_radius: 8,
    },
  },

  /* shop-the-look */
  {
    id: "lok-lookbook",
    type: "shop-the-look",
    name: "Lookbook strip",
    blurb: "A centered photo with the products in a swipeable row below.",
    settings: {
      look: "lookbook",
      mode: "section",
      accent_color: "#2b2b2b",
      show_border: false,
      corner_radius: 14,
    },
  },
  {
    id: "lok-tiles",
    type: "shop-the-look",
    name: "Product tiles",
    blurb: "The photo beside a neat grid of product tiles.",
    settings: {
      look: "tiles",
      mode: "section",
      accent_color: "#3a5a40",
      show_border: true,
      corner_radius: 12,
    },
  },
  {
    id: "lok-index",
    type: "shop-the-look",
    name: "Numbered index",
    blurb:
      "An editorial list with big numbers that match the dots on the photo.",
    settings: {
      look: "index",
      mode: "section",
      accent_color: "#8a3b2e",
      show_border: false,
      corner_radius: 4,
      image_side: "right",
    },
  },

  /* spec-meters */
  {
    id: "mtr-cards",
    type: "spec-meters",
    name: "Meter cards",
    blurb: "One tile per meter with the level word big and the scale beneath.",
    settings: {
      look: "cards",
      style: "segments",
      show_ends: true,
      accent_color: "#2f6b4f",
      corner_radius: 14,
    },
  },
  {
    id: "mtr-gauge",
    type: "spec-meters",
    name: "Half gauges",
    blurb: "Each meter as a segmented half dial with its two ends at the tips.",
    settings: { look: "gauge", show_ends: true, accent_color: "#1f4e79" },
  },
  {
    id: "mtr-bars",
    type: "spec-meters",
    name: "Level bars",
    blurb: "Meters stand side by side as rising five-step columns.",
    settings: {
      look: "bars",
      accent_color: "#b4532a",
      show_border: true,
      corner_radius: 16,
    },
  },

  /* spec-table */
  {
    id: "spec-cards",
    type: "spec-table",
    name: "Group cards",
    blurb: "Each spec group in its own card, side by side when there is room.",
    settings: {
      look: "cards",
      bordered: false,
      zebra: false,
      collapse_after: 0,
      accent_color: "#2f6b4f",
      corner_radius: 16,
    },
  },
  {
    id: "spec-tiles",
    type: "spec-table",
    name: "Spec tiles",
    blurb: "Every spec as a small tile with the value big and easy to scan.",
    settings: {
      look: "tiles",
      bordered: true,
      collapse_after: 0,
      density: "comfortable",
      accent_color: "#1f4e79",
      corner_radius: 12,
    },
  },
  {
    id: "spec-leaders",
    type: "spec-table",
    name: "Dotted leaders",
    blurb:
      "Label and value joined by a dotted line, like a printed spec sheet.",
    settings: {
      look: "leaders",
      bordered: false,
      zebra: false,
      group_style: "text",
      collapse_after: 0,
      accent_color: "#7a4b2a",
    },
  },

  /* split-hero */
  {
    id: "hro-versus",
    type: "split-hero",
    name: "Head to head",
    blurb: 'Two picks joined in one card with an "or" badge between them.',
    settings: {
      look: "versus",
      accent_color: "#111827",
      background_color: "#f6f5f2",
      corner_radius: 18,
    },
  },
  {
    id: "hro-rows",
    type: "split-hero",
    name: "Zigzag rows",
    blurb: "Wide numbered strips with the photo switching sides on each row.",
    settings: {
      look: "rows",
      accent_color: "#7c2d12",
      background_color: "#f7efe6",
      corner_radius: 12,
      height: "medium",
    },
  },
  {
    id: "hro-arch",
    type: "split-hero",
    name: "Arch cards",
    blurb: "Numbered tinted cards with arch-shaped photos and outline buttons.",
    settings: {
      look: "arch",
      accent_color: "#3f5f4a",
      background_color: "#eef1ea",
      corner_radius: 20,
    },
  },

  /* stats-counter */
  {
    id: "num-spotlight",
    type: "stats-counter",
    name: "Spotlight tile",
    blurb:
      "Your strongest fact in a bold accent tile, the rest in soft tiles below.",
    settings: {
      look: "spotlight",
      align: "left",
      eyebrow: "Why it lasts",
      heading: "Made to last, made to love",
      accent_color: "#1f4e79",
      corner_radius: 18,
    },
  },
  {
    id: "num-ledger",
    type: "stats-counter",
    name: "Ledger list",
    blurb:
      "Heading on the left and each fact as a ruled row, like an annual report.",
    settings: {
      look: "ledger",
      align: "left",
      eyebrow: "The details",
      heading: "What goes into every piece",
      number_size: 52,
      accent_color: "#2b2b2b",
    },
  },
  {
    id: "num-milestones",
    type: "stats-counter",
    name: "Milestone line",
    blurb:
      "Facts hang from one connecting line, which runs down the page on phones.",
    settings: {
      look: "milestones",
      align: "center",
      eyebrow: "By the numbers",
      heading: "From fibre to finished piece",
      accent_color: "#b4532a",
      count_up: true,
    },
  },

  /* store-rating */
  {
    id: "rating-scorecard",
    type: "store-rating",
    name: "Big scorecard",
    blurb: "Your score large and centred, with the reviews as cards below.",
    settings: {
      look: "scorecard",
      mode: "inline",
      show_border: true,
      corner_radius: 16,
    },
  },
  {
    id: "rating-split",
    type: "store-rating",
    name: "Split panel",
    blurb: "A solid score panel beside a tidy list of your reviews.",
    settings: {
      look: "split",
      mode: "inline",
      accent_color: "#14532d",
      star_color: "#14532d",
      show_border: true,
      corner_radius: 14,
    },
  },
  {
    id: "rating-capsule",
    type: "store-rating",
    name: "Score capsule",
    blurb:
      "Your score in a round coin inside a pill, reviews as a quiet quote list.",
    settings: {
      look: "capsule",
      mode: "inline",
      accent_color: "#1f2937",
      star_color: "#f5a623",
      show_border: false,
      corner_radius: 12,
    },
  },

  /* story-circles */
  {
    id: "cir-arch",
    type: "story-circles",
    name: "Arch windows",
    blurb: "Tall arch-topped photos with the label on a frosted tag.",
    settings: {
      look: "arch",
      ring: "accent",
      accent_color: "#8a5a3b",
      size: "medium",
      corner_radius: 12,
    },
  },
  {
    id: "cir-tiles",
    type: "story-circles",
    name: "Photo tiles",
    blurb: "A tidy grid of rounded photo tiles, each with a label and arrow.",
    settings: {
      look: "tiles",
      ring: "accent",
      accent_color: "#1f4d3a",
      align: "left",
      corner_radius: 16,
    },
  },
  {
    id: "cir-pills",
    type: "story-circles",
    name: "Pill chips",
    blurb: "Small photo chips that wrap like tags, quick to scan and tap.",
    settings: {
      look: "pills",
      ring: "gradient",
      accent_color: "#b4532a",
      size: "medium",
      align: "center",
    },
  },

  /* subscribe-save */
  {
    id: "sub-toggle",
    type: "subscribe-save",
    name: "Plan toggle",
    blurb: "Two side-by-side segments, with the plan details opening below.",
    settings: { look: "toggle", accent_color: "#2f6b4f", corner_radius: 12 },
  },
  {
    id: "sub-columns",
    type: "subscribe-save",
    name: "Side by side",
    blurb: "Two plan cards next to each other with the price big and clear.",
    settings: { look: "columns", accent_color: "#1f4e79", corner_radius: 16 },
  },
  {
    id: "sub-spotlight",
    type: "subscribe-save",
    name: "Spotlight offer",
    blurb:
      "The subscription as a feature card, one-time purchase as a quiet line.",
    settings: { look: "spotlight", accent_color: "#7a3e5c", corner_radius: 14 },
  },

  /* text-marquee */
  {
    id: "mq-ribbon",
    type: "text-marquee",
    name: "Tilted ribbon",
    blurb: "A slanted tape of short promises with an accent stripe underneath.",
    settings: {
      look: "ribbon",
      background_color: "#111111",
      text_color: "#ffffff",
      accent_color: "#f5c542",
      text_size: "l",
      weight: "800",
      uppercase: true,
      separator: "star",
      text_5: "Made for everyday wear",
    },
  },
  {
    id: "mq-chips",
    type: "text-marquee",
    name: "Pill chips",
    blurb: "Each line rides in its own soft pill, no separators needed.",
    settings: {
      look: "chips",
      background_color: "",
      text_color: "#1f2937",
      accent_color: "#c2410c",
      uppercase: false,
      weight: "500",
      text_size: "m",
      gap: 14,
      text_5: "Made for everyday wear",
    },
  },
  {
    id: "mq-capsule",
    type: "text-marquee",
    name: "Badge capsule",
    blurb: "A floating rounded band that starts with a bright accent badge.",
    settings: {
      look: "capsule",
      background_color: "#1d3329",
      text_color: "#f7f4ee",
      accent_color: "#b9dcae",
      full_width: false,
      uppercase: true,
      text_size: "s",
      weight: "650",
      text_5: "Made for everyday wear",
    },
  },

  /* video-reels */
  {
    id: "reel-spotlight",
    type: "video-reels",
    name: "Feature reel",
    blurb: "One big lead video with the other clips lined up beside it.",
    settings: {
      look: "spotlight",
      accent_color: "#c2410c",
      corner_radius: 16,
      caption_position: "overlay",
    },
  },
  {
    id: "reel-split",
    type: "video-reels",
    name: "Side panel",
    blurb: "Your heading on a tinted panel next to a swipe row of clips.",
    settings: {
      look: "split",
      layout: "row",
      accent_color: "#1f4d3a",
      corner_radius: 20,
      heading: "See it in motion",
      subheading:
        "Short clips of our pieces in real life. Tap one to watch and shop.",
    },
  },
  {
    id: "reel-list",
    type: "video-reels",
    name: "Shop list",
    blurb: "Each clip as a compact card with the product right beside it.",
    settings: {
      look: "list",
      accent_color: "#2f4b6e",
      corner_radius: 12,
      show_product: true,
      shape: "vertical",
    },
  },

  /* video-spotlight */
  {
    id: "vid-overlay",
    type: "video-spotlight",
    name: "Text on video",
    blurb: "A full-width frame with the story laid over the footage.",
    settings: {
      look: "overlay",
      aspect: "landscape",
      accent_color: "#2f6b4f",
      corner_radius: 20,
      bullet_1: "Shows the real fabric up close",
      bullet_2: "Shows how it moves",
      bullet_3: "",
    },
  },
  {
    id: "vid-cinema",
    type: "video-spotlight",
    name: "Centered cinema",
    blurb: "A centered title, a wide video, and the key points in a row below.",
    settings: {
      look: "cinema",
      aspect: "landscape",
      accent_color: "#1f2937",
      corner_radius: 12,
      bullet_1: "Shows the real fabric up close",
      bullet_2: "Shows the fit on a real body",
      bullet_3: "Shows how it moves",
    },
  },
  {
    id: "vid-reel",
    type: "video-spotlight",
    name: "Phone reel",
    blurb: "A tall phone-framed clip breaking out of a tinted panel.",
    settings: {
      look: "reel",
      aspect: "portrait",
      accent_color: "#b4532a",
      background_color: "#f6efe7",
      corner_radius: 18,
      bullet_1: "Shows the real fabric up close",
      bullet_2: "Shows the fit on a real body",
      bullet_3: "Shows how it moves",
    },
  },

  /* why-loved */
  {
    id: "why-bento",
    type: "why-loved",
    name: "Bento grid",
    blurb:
      "One big photo tile with smaller tiles around it and text on the photos.",
    settings: {
      look: "bento",
      heading: "Why it's a favorite",
      accent_color: "#2f6b4f",
      corner_radius: 16,
    },
  },
  {
    id: "why-split",
    type: "why-loved",
    name: "Numbered list",
    blurb:
      "The heading on the left and numbered reasons with small thumbnails on the right.",
    settings: {
      look: "split",
      heading: "Why it's a favorite",
      align: "left",
      accent_color: "#8a5a2b",
      corner_radius: 12,
    },
  },
  {
    id: "why-swipe",
    type: "why-loved",
    name: "Swipe cards",
    blurb:
      "A sideways strip of tall photo cards with the text on lifted cards.",
    settings: {
      look: "swipe",
      heading: "Why it's a favorite",
      eyebrow: "Made for everyday",
      align: "left",
      accent_color: "#1f3a5f",
      background_color: "#f3efe8",
      corner_radius: 14,
    },
  },

  /* article-summary */
  {
    id: "sum-rail",
    type: "article-summary",
    name: "Contents rail",
    blurb:
      "Title, reading time and contents sit in an accent rail beside the takeaways.",
    settings: { look: "rail", accent_color: "#1f4e5f", corner_radius: 16 },
  },
  {
    id: "sum-tiles",
    type: "article-summary",
    name: "Numbered tiles",
    blurb:
      "A centred title over big 01, 02, 03 takeaway tiles and pill-shaped jump links.",
    settings: { look: "tiles", accent_color: "#8a4b2a", corner_radius: 14 },
  },
  {
    id: "sum-memo",
    type: "article-summary",
    name: "Ruled memo",
    blurb: "A ruled note with a reading-time stamp and run-in contents links.",
    settings: {
      look: "memo",
      accent_color: "#7a1f3d",
      corner_radius: 6,
      title: "The short version",
    },
  },

  /* care-guide */
  {
    id: "care-timeline",
    type: "care-guide",
    name: "Care timeline",
    blurb: "Filled icon steps joined by a line, down the column or across it.",
    settings: {
      look: "timeline",
      display: "open",
      accent_color: "#2f5d8a",
      corner_radius: 14,
    },
  },
  {
    id: "care-tag",
    type: "care-guide",
    name: "Care label",
    blurb: "A stitched garment tag with care symbols in a ruled grid.",
    settings: {
      look: "tag",
      display: "open",
      accent_color: "#3f3a36",
      background_color: "#faf7f2",
      corner_radius: 6,
    },
  },
  {
    id: "care-editorial",
    type: "care-guide",
    name: "Big numbers",
    blurb: "An editorial list with a large numeral for each step.",
    settings: {
      look: "editorial",
      display: "always",
      accent_color: "#9a3412",
      show_border: false,
    },
  },

  /* chat-button */
  {
    id: "chat-profile",
    type: "chat-button",
    name: "Profile card",
    blurb:
      "A centred profile with a coloured header band and a full-width start bar.",
    settings: {
      look: "profile",
      button_color: "#1f5f8b",
      button_text_color: "#ffffff",
      accent_color: "#1f5f8b",
      corner_radius: 18,
      label: "Ask us",
    },
  },
  {
    id: "chat-toast",
    type: "chat-button",
    name: "Compact toast",
    blurb:
      "A small message pops up beside the button with a quick start button.",
    settings: {
      look: "toast",
      button_color: "#0f7d42",
      button_text_color: "#ffffff",
      accent_color: "#0f7d42",
      corner_radius: 20,
      label: "",
    },
  },
  {
    id: "chat-tab",
    type: "chat-button",
    name: "Side tab",
    blurb:
      "A slim vertical tab on the screen edge that opens the chat card beside it.",
    settings: {
      look: "tab",
      button_color: "#2b2b2b",
      button_text_color: "#ffffff",
      accent_color: "#0f7d42",
      corner_radius: 14,
      label: "Chat with us",
    },
  },

  /* compatibility-check */
  {
    id: "chk-hero",
    type: "compatibility-check",
    name: "Big search",
    blurb:
      "A centred question with one big search pill and the reasons as chips.",
    settings: {
      look: "hero",
      accent_color: "#1f4fd1",
      background_color: "#f4f7ff",
      show_border: false,
      corner_radius: 18,
    },
  },
  {
    id: "chk-split",
    type: "compatibility-check",
    name: "Split panel",
    blurb: "An accent panel with the question and reasons beside the checker.",
    settings: {
      look: "split",
      accent_color: "#1d4d3c",
      show_border: true,
      corner_radius: 16,
    },
  },
  {
    id: "chk-inline",
    type: "compatibility-check",
    name: "Inline bar",
    blurb:
      "A compact bar with the question and a joined search field side by side.",
    settings: {
      look: "inline",
      accent_color: "#2b2b2b",
      background_color: "#f6f5f2",
      show_border: true,
      corner_radius: 8,
    },
  },

  /* free-returns */
  {
    id: "ret-label",
    type: "free-returns",
    name: "Return label",
    blurb:
      "A parcel label with a perforated accent stub and the steps as small chips.",
    settings: { look: "label", accent_color: "#1f4d3a", corner_radius: 10 },
  },
  {
    id: "ret-timeline",
    type: "free-returns",
    name: "Side timeline",
    blurb:
      "The promise on one side and the return steps as a vertical timeline.",
    settings: {
      look: "timeline",
      accent_color: "#e8c07a",
      background_color: "#1f2a24",
      text_color: "#f5f1e8",
      corner_radius: 20,
    },
  },
  {
    id: "ret-tiles",
    type: "free-returns",
    name: "Step tiles",
    blurb: "A centered promise, three numbered step tiles and a pill button.",
    settings: {
      look: "tiles",
      accent_color: "#3b4a8c",
      background_color: "#f3f4fb",
      corner_radius: 16,
    },
  },

  /* info-tooltips */
  {
    id: "tips-tiles",
    type: "info-tooltips",
    name: "Icon tiles",
    blurb:
      "Each promise is a tile with its icon in a soft circle above the label.",
    settings: {
      look: "tiles",
      accent_color: "#2f6b4f",
      corner_radius: 14,
      show_icons: true,
    },
  },
  {
    id: "tips-strip",
    type: "info-tooltips",
    name: "Divided strip",
    blurb:
      "One bordered bar split evenly into the terms, centred with dividers.",
    settings: {
      look: "strip",
      accent_color: "#1f3a5f",
      corner_radius: 10,
      show_icons: true,
    },
  },
  {
    id: "tips-rows",
    type: "info-tooltips",
    name: "List rows",
    blurb:
      "A full-width list with solid icon discs and the info mark on the right.",
    settings: {
      look: "rows",
      heading: "Good to know",
      accent_color: "#8a4b16",
      corner_radius: 28,
      show_icons: true,
    },
  },

  /* jump-nav */
  {
    id: "jump-tabs",
    type: "jump-nav",
    name: "Underline tabs",
    blurb: "Plain text links on a hairline, the part being read underlined.",
    settings: { look: "tabs", accent_color: "#111111", corner_radius: 0 },
  },
  {
    id: "jump-dock",
    type: "jump-nav",
    name: "Floating dock",
    blurb:
      "One dark capsule that floats centred under the header as shoppers scroll.",
    settings: { look: "dock", accent_color: "#1c1c1e", corner_radius: 28 },
  },
  {
    id: "jump-index",
    type: "jump-nav",
    name: "Numbered index",
    blurb:
      "01, 02, 03 columns split by hairlines, the active part topped in colour.",
    settings: { look: "index", accent_color: "#2f5d8a", corner_radius: 12 },
  },

  /* option-guide */
  {
    id: "optg-cards",
    type: "option-guide",
    name: "Option cards",
    blurb: "Every option is a tappable card with its own best-for note.",
    settings: {
      look: "cards",
      heading: "Which one is right for me?",
      accent_color: "#7a3e9d",
      corner_radius: 14,
    },
  },
  {
    id: "optg-bubble",
    type: "option-guide",
    name: "Speech bubble",
    blurb: "The note reads like friendly advice, with a ruled list to compare.",
    settings: {
      look: "bubble",
      icon: "star",
      accent_color: "#c2562b",
      corner_radius: 16,
    },
  },
  {
    id: "optg-segments",
    type: "option-guide",
    name: "Segmented bar",
    blurb: "Options sit in one segmented control with the note just below.",
    settings: {
      look: "segments",
      heading: "Pick the one that suits you",
      icon: "check",
      accent_color: "#1f3a5f",
      show_border: false,
      corner_radius: 12,
    },
  },

  /* personal-welcome */
  {
    id: "hey-card",
    type: "personal-welcome",
    name: "Greeting card",
    blurb: "A centred card with a big greeting and the link as a button.",
    settings: {
      look: "card",
      accent_color: "#c2410c",
      corner_radius: 16,
      margin_top: 16,
      margin_bottom: 16,
    },
  },
  {
    id: "hey-split",
    type: "personal-welcome",
    name: "Split banner",
    blurb:
      "A solid accent panel with the icon, the greeting and a button beside it.",
    settings: { look: "split", accent_color: "#0f766e", corner_radius: 10 },
  },
  {
    id: "hey-bubble",
    type: "personal-welcome",
    name: "Chat bubble",
    blurb: "A round avatar that says hello in a friendly speech bubble.",
    settings: {
      look: "bubble",
      accent_color: "#7c3aed",
      margin_top: 8,
      margin_bottom: 8,
    },
  },

  /* pickup-highlight */
  {
    id: "pik-pass",
    type: "pickup-highlight",
    name: "Pick-up pass",
    blurb:
      "A ticket with the store on top and the ready time below a perforation.",
    settings: { look: "pass", accent_color: "#14532d", corner_radius: 14 },
  },
  {
    id: "pik-bar",
    type: "pickup-highlight",
    name: "Accent bar",
    blurb:
      "One filled strip with the store, a ready-time chip and a pill button.",
    settings: { look: "bar", accent_color: "#1d4ed8", corner_radius: 10 },
  },
  {
    id: "pik-finder",
    type: "pickup-highlight",
    name: "Store list",
    blurb: "Every pick-up store listed below the header with its availability.",
    settings: {
      look: "finder",
      accent_color: "#0f766e",
      show_border: true,
      corner_radius: 12,
    },
  },

  /* product-finder */
  {
    id: "fnd-split",
    type: "product-finder",
    name: "Side list",
    blurb:
      "The question sits on the left and the choices run down a clean ruled list.",
    settings: {
      look: "split",
      accent_color: "#1f3a5f",
      corner_radius: 10,
      show_border: false,
    },
  },
  {
    id: "fnd-chips",
    type: "product-finder",
    name: "Quick chips",
    blurb: "A compact band of tappable pills that fills with colour on hover.",
    settings: {
      look: "chips",
      accent_color: "#b4532a",
      corner_radius: 18,
      show_border: false,
    },
  },
  {
    id: "fnd-panel",
    type: "product-finder",
    name: "Spotlight panel",
    blurb:
      "A bold colour panel with swipeable goal cards and lettered quiz answers.",
    settings: { look: "panel", accent_color: "#2f6b4f", corner_radius: 20 },
  },

  /* recently-viewed */
  {
    id: "rv-list",
    type: "recently-viewed",
    name: "History list",
    blurb:
      "A numbered list of what the shopper looked at, two columns on wide screens.",
    settings: {
      look: "list",
      limit: 4,
      accent_color: "#1f3a5f",
      corner_radius: 8,
    },
  },
  {
    id: "rv-tiles",
    type: "recently-viewed",
    name: "Photo tiles",
    blurb: "Tall photo cards with the name and price laid over the image.",
    settings: {
      look: "tiles",
      layout: "row",
      limit: 4,
      accent_color: "#b4532a",
      corner_radius: 16,
    },
  },
  {
    id: "rv-pills",
    type: "recently-viewed",
    name: "Mini pills",
    blurb: "A light band of small rounded chips that takes little space.",
    settings: {
      look: "pills",
      limit: 4,
      accent_color: "#2f6b4f",
      corner_radius: 14,
    },
  },

  /* results-timeline */
  {
    id: "tml-cards",
    type: "results-timeline",
    name: "Progress cards",
    blurb:
      "One card per milestone with a bar on top that fills a little more each step.",
    settings: {
      look: "cards",
      marker: "number",
      accent_color: "#2f6b4f",
      corner_radius: 16,
      show_border: false,
    },
  },
  {
    id: "tml-bars",
    type: "results-timeline",
    name: "Growth bars",
    blurb: "Each milestone is a row whose bar grows longer as the weeks go by.",
    settings: {
      look: "bars",
      accent_color: "#b4532a",
      corner_radius: 14,
      show_border: true,
    },
  },
  {
    id: "tml-zigzag",
    type: "results-timeline",
    name: "Zigzag path",
    blurb:
      "Milestones alternate left and right of a centre line on wide screens.",
    settings: {
      look: "zigzag",
      marker: "check",
      accent_color: "#4b3fa0",
      corner_radius: 18,
      show_border: false,
    },
  },

  /* sale-tiles */
  {
    id: "off-tickets",
    type: "sale-tiles",
    name: "Coupon tickets",
    blurb: "Tear-off coupons with the deal on the stub and details beside it.",
    settings: { look: "tickets", accent_color: "#c8102e", corner_radius: 12 },
  },
  {
    id: "off-ladder",
    type: "sale-tiles",
    name: "Deal ladder",
    blurb: "Stacked rows with a bar under each that grows with the deal.",
    settings: { look: "ladder", accent_color: "#1d4ed8", corner_radius: 0 },
  },
  {
    id: "off-stickers",
    type: "sale-tiles",
    name: "Round stickers",
    blurb: "Every deal as a tilted round sticker with a stitched ring.",
    settings: { look: "stickers", accent_color: "#e2541b" },
  },

  /* scenario-switcher */
  {
    id: "scn-sidebar",
    type: "scenario-switcher",
    name: "Side menu",
    blurb:
      "Situations in a vertical menu, with the picked one opening beside it.",
    settings: {
      look: "sidebar",
      layout: "tabs",
      accent_color: "#2f5d8a",
      show_border: false,
      corner_radius: 12,
    },
  },
  {
    id: "scn-overlay",
    type: "scenario-switcher",
    name: "Photo overlay",
    blurb: "Underlined tabs and a large photo with the copy on a glass card.",
    settings: {
      look: "overlay",
      layout: "tabs",
      accent_color: "#111111",
      show_border: false,
      corner_radius: 16,
    },
  },
  {
    id: "scn-arch",
    type: "scenario-switcher",
    name: "Arch showcase",
    blurb: "A centred tab track with each photo framed in a soft arch.",
    settings: {
      look: "arch",
      layout: "tabs",
      accent_color: "#8a5a3c",
      background_color: "#faf6f1",
      show_border: false,
      corner_radius: 14,
    },
  },

  /* size-guide */
  {
    id: "size-inline",
    type: "size-guide",
    name: "Text link",
    blurb:
      "A quiet text link that opens a centred dialog, or a bottom sheet on phones.",
    settings: {
      look: "inline",
      accent_color: "#1f3a5f",
      corner_radius: 18,
      link_text: "Size guide",
      link_sub: "",
    },
  },
  {
    id: "size-feature",
    type: "size-guide",
    name: "Feature card",
    blurb:
      "A bold card with an icon tile, and a drawer with a coloured header.",
    settings: {
      look: "feature",
      accent_color: "#1f4e79",
      corner_radius: 16,
      show_border: true,
    },
  },
  {
    id: "size-pill",
    type: "size-guide",
    name: "Pill button",
    blurb: "A compact outlined pill that opens a drawer from the left.",
    settings: {
      look: "pill",
      accent_color: "#7a3b2e",
      corner_radius: 12,
      link_text: "Find my size",
    },
  },

  /* sold-out-alternatives */
  {
    id: "alt-banner",
    type: "sold-out-alternatives",
    name: "Alert banner",
    blurb: "A coloured notice band on top with a swipe row of in-stock picks.",
    settings: {
      look: "banner",
      limit: 3,
      accent_color: "#1f3a5f",
      corner_radius: 12,
    },
  },
  {
    id: "alt-cards",
    type: "sold-out-alternatives",
    name: "Product cards",
    blurb:
      "A centred message above roomy product cards with full-width buttons.",
    settings: {
      look: "cards",
      limit: 3,
      accent_color: "#b4532a",
      corner_radius: 16,
    },
  },
  {
    id: "alt-split",
    type: "sold-out-alternatives",
    name: "Side by side",
    blurb:
      "The message and other sizes on the left, a tidy list of picks on the right.",
    settings: { look: "split", accent_color: "#2f6b4f", corner_radius: 8 },
  },

  /* whats-inside */
  {
    id: "box-packing",
    type: "whats-inside",
    name: "Packing list",
    blurb: "A dashed slip with numbered rows and a small picture of each item.",
    settings: {
      look: "packing",
      accent_color: "#2f6b4f",
      show_border: false,
      corner_radius: 12,
    },
  },
  {
    id: "box-unboxing",
    type: "whats-inside",
    name: "Open box",
    blurb: "A solid lid band over a tray of dashed compartments.",
    settings: {
      look: "unboxing",
      accent_color: "#7a4b2a",
      show_border: false,
      corner_radius: 16,
    },
  },
  {
    id: "box-zigzag",
    type: "whats-inside",
    name: "Feature rows",
    blurb: "One big row per item, with picture and text swapping sides.",
    settings: {
      look: "zigzag",
      accent_color: "#1f3a5f",
      show_border: false,
      corner_radius: 18,
    },
  },
];

function templatesFor(type: string) {
  return SECTION_TEMPLATES.filter((template) => template.type === type);
}

/**
 * The "Original" design: the section's own defaults (the look that won the
 * tests) for every setting the other designs change, and no Design-tab styles.
 */
function originalTemplate(
  type: string,
  defaults: Settings,
): SectionTemplate {
  const keys = new Set(
    templatesFor(type).flatMap((template) => Object.keys(template.settings)),
  );
  return {
    id: `${type}--original`,
    type,
    name: "Original",
    blurb: "The look that won the A/B tests.",
    settings: Object.fromEntries(
      [...keys]
        .filter((key) => key in defaults)
        .map((key) => [key, defaults[key]]),
    ),
  };
}

/** Original first, then the ready-made designs; empty when the type has none. */
export function designsFor(
  type: string,
  defaults: Settings,
): SectionTemplate[] {
  const templates = templatesFor(type);
  return templates.length
    ? [originalTemplate(type, defaults), ...templates]
    : [];
}

/** Settings that are the merchant's content: words, photos, links, products, and a list item's icon. */
const CONTENT = new Set(["text", "textarea", "richtext", "inline_richtext", "url", "image_picker", "video", "video_url", "product", "product_list", "collection"]);
const isContent = (def: SettingDef) => CONTENT.has(def.type) || /icon(_\d+)?$/.test(def.id ?? "");
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");

/** The layout the section uses now: each layout has its own `look`. */
export const currentLayout = (settings: Settings, designs: SectionTemplate[]) =>
  designs.find((design) => same(design.settings.look, settings.look));

/**
 * Another layout for a section. It never undoes the merchant's work (user, 2026-12-29):
 * - a colour, size or switch they changed stays; only values the old layout (or the defaults)
 *   gave are replaced by the new layout's;
 * - once any text, photo, link or product is theirs, no content changes at all;
 * - Design tab styles stay.
 */
export function applyTemplate(
  base: Settings,
  template: SectionTemplate,
  designs: SectionTemplate[],
): Settings {
  const defs = defsOf(template.type).filter((def) => def.id);
  const defaults = defaultSettings(template.type);
  const from = currentLayout(base, designs)?.settings ?? {};
  const given = (key: string) => (key in from ? from[key] : defaults[key]);
  const content = new Set(defs.filter(isContent).map((def) => def.id!));
  const ownContent = [...content].some((key) => key in base && !same(base[key], given(key)));
  const next: Settings = { ...base };
  for (const key of new Set(designs.flatMap((design) => Object.keys(design.settings)))) {
    if (!(key in base)) continue;
    if (key !== "look" && (content.has(key) ? ownContent : !same(base[key], given(key)))) continue;
    next[key] = key in template.settings ? template.settings[key] : defaults[key];
  }
  return next;
}
