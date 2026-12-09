import {
  DEFAULT_SPINNER_SEGMENTS,
  PASSWORD_MAX_MAX,
  PASSWORD_MAX_MIN,
  RACE_LENGTH_DEFAULT,
  SEP,
  sanitizeSpinnerSegments,
  snapRaceLength,
} from "./logic.js";

const STORAGE_KEY = "animalrace";

function read() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function write(patch) {
  const next = { ...read(), ...patch };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

function splitList(raw) {
  if (raw == null || raw === "") return [];
  return String(raw).split(SEP).map((s) => s.trim()).filter((s) => s.length > 0);
}

export function loadState() {
  const p = read();
  const ranks = splitList(p.drink_ranks ?? "").map((s) => Number(s)).filter((n) => n >= 1 && n <= 8);
  const lengthTenths = p.race_length_x10 == null ? Math.round(RACE_LENGTH_DEFAULT * 10) : Number(p.race_length_x10);
  const spinnerRaw = p.spinner_segments;
  const spinner = spinnerRaw == null
    ? DEFAULT_SPINNER_SEGMENTS.slice()
    : sanitizeSpinnerSegments(splitList(spinnerRaw));
  let passwordMax = p.password_max == null ? 100 : Number(p.password_max);
  if (!Number.isFinite(passwordMax)) passwordMax = 100;
  passwordMax = Math.min(PASSWORD_MAX_MAX, Math.max(PASSWORD_MAX_MIN, passwordMax));
  let maxCups = p.max_cups == null ? 0 : Number(p.max_cups);
  if (!Number.isFinite(maxCups)) maxCups = 0;
  maxCups = Math.min(10, Math.max(0, maxCups | 0));
  return {
    drinkLastPlace: p.drink_last_place == null ? true : !!p.drink_last_place,
    drinkRanks: [...new Set(ranks)].sort((a, b) => a - b),
    maxCups,
    showPenalty: p.show_penalty == null ? true : !!p.show_penalty,
    raceLengthScale: snapRaceLength(lengthTenths / 10),
    spinnerSegments: spinner,
    passwordMax,
    customCards: splitList(p.custom_party_cards ?? ""),
    disabledCardIds: splitList(p.disabled_party_cards ?? ""),
    removedCardIds: splitList(p.removed_builtin_cards ?? ""),
  };
}

export function saveSettings(partial) {
  const patch = {};
  if ("drinkLastPlace" in partial) patch.drink_last_place = partial.drinkLastPlace;
  if ("drinkRanks" in partial) {
    const clean = [...new Set(partial.drinkRanks.filter((n) => n >= 1 && n <= 8))].sort((a, b) => a - b);
    patch.drink_ranks = clean.join(",");
  }
  if ("maxCups" in partial) patch.max_cups = Math.min(10, Math.max(0, partial.maxCups | 0));
  if ("showPenalty" in partial) patch.show_penalty = partial.showPenalty;
  if ("raceLengthScale" in partial) {
    const v = snapRaceLength(partial.raceLengthScale);
    patch.race_length_x10 = Math.round(v * 10);
  }
  if ("spinnerSegments" in partial) {
    patch.spinner_segments = sanitizeSpinnerSegments(partial.spinnerSegments).join(SEP);
  }
  if ("passwordMax" in partial) {
    patch.password_max = Math.min(PASSWORD_MAX_MAX, Math.max(PASSWORD_MAX_MIN, partial.passwordMax | 0));
  }
  if ("customCards" in partial) {
    patch.custom_party_cards = partial.customCards.map((s) => s.trim()).filter(Boolean).join(SEP);
  }
  if ("disabledCardIds" in partial) patch.disabled_party_cards = partial.disabledCardIds.join(SEP);
  if ("removedCardIds" in partial) patch.removed_builtin_cards = partial.removedCardIds.join(SEP);
  write(patch);
}
