export interface MediaItem {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  year: number | null;
  genres: string[];
  poster_path: string | null;
  vote_average: number | null;
  popularity: number | null;
}

export interface TrackedItem {
  id?: string;
  user_id?: string;
  vertical: string;
  tmdb_id: string;
  media_type: string;
  title: string;
  year: number | null;
  genres: string[];
  poster_path: string | null;
  status: "want" | "watching" | "watched";
  rating?: number | null;
  answers?: unknown;
  rated_at?: string | null;
  updated_at?: string;
}

export interface DiningItem {
  id: number;
  name: string;
  cuisine: string;
  format: string;
  neighborhood: string;
  borough: string;
  price: number;
  rope: number;
  occasion: string[];
  recognition: string;
  signature: string;
  blurb: string;
  // multi-city
  city?: string;
  country?: string;
  // geo (present on curated NYC items; used by the pairing engine)
  lat?: number;
  lng?: number;
  // richer traits
  chef?: string;
  noise?: string;
  dress?: string;
  bestTables?: string;
  arrival?: string;
  privateDining?: string;
  scores?: {
    food?: number; service?: number; ambiance?: number; clientele?: number;
    privacy?: number; beverage?: number; view?: number; value?: number;
    consistency?: number; romantic?: number; business?: number;
  };
  /** How this table releases reservations — drives Table Watch (roadmap #8). */
  booking?: BookingPolicy;
}

/**
 * A restaurant's reservation-release convention.
 *
 * This is editorial, not scraped, so `confidence` governs how specifically the
 * app is allowed to speak. At "high" it may name the day and hour; at "low" it
 * softens to "usually about a month ahead" and tells the member to confirm.
 * Absent entirely — which is the case for everything predating the backfill —
 * Table Watch falls back to guidance derived from `rope` alone.
 */
export interface BookingPolicy {
  /**
   * rolling  — a window opens a fixed number of days ahead, every day
   * monthly  — the whole month drops on one date
   * walk-in  — no reservations; queue or turn up
   * waitlist — request-only, notified if something frees up
   */
  mode: "rolling" | "monthly" | "walk-in" | "waitlist";
  /** For rolling: how many days ahead the window opens (e.g. 30). */
  daysAhead?: number;
  /** For monthly: which day of the month the drop lands on (1–28). */
  dayOfMonth?: number;
  /** Local release time in 24h "HH:MM". */
  time?: string;
  /** Where the booking actually happens. */
  platform?: "Resy" | "OpenTable" | "Tock" | "SevenRooms" | "Direct" | "Phone";
  /** How much the app is allowed to claim. */
  confidence: "high" | "medium" | "low";
}

export interface PlaceItem {
  id: number;
  name: string;
  area: string;
  vibe: string;
  styles: string[];
  moods: string[];
  best: string;
  dur: number;
  crowd: string;
  price: string;
  dress: string;
  hours: string;
  resv: string;
  photo: string;
  cafe: string;
  dinner: string;
  insider: string;
  worth: string;
  skip: string;
  badges: string[];
  scores: {
    b: number; u: number; e: number; c: number; v: number; l: number;
    mustVisit?: number; timeWorth?: number; authenticity?: number; significance?: number;
    safety?: number; access?: number; photoWorth?: number; view?: number; hidden?: number;
    family?: number; night?: number; memory?: number;
  };
  rain: boolean;
  // richer traits
  effort?: string;
  accessibility?: string;
  nearby?: string;
  seasonal?: string;
  weather?: string;
  img: string | null;
  placeId?: string | null;
  photoName?: string | null;
  country?: string;
  imgAttr?: string;
  imgLink?: string;
  lat?: number;
  lng?: number;
  city?: string;
}

export const IMG_BASE = "https://image.tmdb.org/t/p/w342";
export const IMG_POSTER = "https://image.tmdb.org/t/p/w185";     // small grid poster (small phones)
export const IMG_POSTER_LG = "https://image.tmdb.org/t/p/w500";  // crisp poster for retina / desktop
export const IMG_BACKDROP = "https://image.tmdb.org/t/p/w1280";
export const IMG_PROFILE = "https://image.tmdb.org/t/p/w185";
