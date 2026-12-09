import { BUILTIN_CARD_ROWS } from "./cards-data.js";

export const RACE_LENGTH_MIN = 1;
export const RACE_LENGTH_MAX = 4;
export const RACE_LENGTH_DEFAULT = 1.5;
export const RACE_LENGTH_STEP = 0.5;
export const MIN_RACERS = 2;
export const MAX_RACERS = 8;
export const TRACK_LANE_COUNT = 8;
export const METERS_PER_LENGTH = 100;
export const STRIDE_K = 27;

export const PASSWORD_MAX_MIN = 20;
export const PASSWORD_MAX_MAX = 999;
export const PASSWORD_CHOICES = [50, 100, 200];

export const SPINNER_SEGMENTS_MIN = 2;
export const SPINNER_SEGMENTS_MAX = 12;
export const SPINNER_LABEL_MAX = 8;
export const CARD_TEXT_MAX = 40;
export const CARD_CUSTOM_MAX = 200;
export const TOAST_AUTO_HIDE_MS = 2500;

export const SEP = "\u001e";

export const POP_COLORS = ["#F2541B", "#FFC21A", "#9D5CE6", "#23B27F"];
export const WHEEL_COLORS = [
  "#F2541B", "#FFC21A", "#23B27F", "#9D5CE6", "#2E9BD6", "#FF8A1F",
  "#F2541B", "#FFC21A", "#23B27F", "#9D5CE6", "#2E9BD6", "#FF8A1F",
];

export function popColor(i) {
  const n = POP_COLORS.length;
  return POP_COLORS[((i % n) + n) % n];
}

export function snapRaceLength(value) {
  const stepped = Math.round(value / RACE_LENGTH_STEP) * RACE_LENGTH_STEP;
  return Math.min(RACE_LENGTH_MAX, Math.max(RACE_LENGTH_MIN, stepped));
}

export function raceMeters(value) {
  return Math.round(snapRaceLength(value) * METERS_PER_LENGTH);
}

export function formatRaceLength(value) {
  return `${raceMeters(value)} 公尺`;
}

export function trackPxFor(width, lengthScale) {
  return width * 2.05 * (snapRaceLength(lengthScale) / RACE_LENGTH_DEFAULT);
}

export const ANIMALS = [
  { id: 0, name: "烏龜", artKey: "turtle" },
  { id: 1, name: "兔子", artKey: "rabbit" },
  { id: 2, name: "馬", artKey: "horse" },
  { id: 3, name: "狗", artKey: "dog" },
  { id: 4, name: "豬", artKey: "pig" },
  { id: 5, name: "雞", artKey: "chicken" },
  { id: 6, name: "長頸鹿", artKey: "giraffe" },
  { id: 7, name: "鱷魚", artKey: "crocodile" },
  { id: 8, name: "大象", artKey: "elephant" },
  { id: 9, name: "企鵝", artKey: "penguin" },
  { id: 10, name: "熊貓", artKey: "panda" },
  { id: 11, name: "鸚鵡", artKey: "parrot" },
];

export function cupsFor(rank, total, rules, maxCups) {
  if (maxCups <= 0) return 0;
  const cap = Math.min(10, Math.max(1, maxCups));
  if (rank < 1 || rank > total) return 0;
  const hit = rules.ranks.includes(rank) || (rules.lastPlace && rank === total);
  return hit ? cap : 0;
}

export function penaltySummary(rules, maxCups, total) {
  const parts = [];
  [...rules.ranks].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b).forEach((n) => parts.push(`第${n}名`));
  if (rules.lastPlace) parts.push("最後一名");
  const who = parts.length === 0 ? "未選名次" : parts.join("、");
  if (maxCups <= 0) return who;
  return `${who}　上限 ${maxCups} 杯`;
}

export function cupsText(cups) {
  return cups <= 0 ? "免喝" : `喝 ${cups} 杯`;
}

export function passwordHitMessage(prefix, showPenalty, maxCups) {
  if (showPenalty && maxCups > 0) return `${prefix}答對了！${cupsText(maxCups)}`;
  return `${prefix}答對了！`;
}

export const DEFAULT_SPINNER_SEGMENTS = [
  "喝 1 杯",
  "喝 2 杯",
  "指定一人喝",
  "免喝",
  "跟旁邊的人喝",
  "自己喝一口",
  "全部喝",
  "再轉一次",
];

export function sanitizeSpinnerSegments(value) {
  const clean = value
    .map((s) => s.trim().slice(0, SPINNER_LABEL_MAX))
    .filter((s) => s.length > 0)
    .slice(0, SPINNER_SEGMENTS_MAX);
  return clean.length >= SPINNER_SEGMENTS_MIN ? clean : DEFAULT_SPINNER_SEGMENTS.slice();
}

/** Kotlin XorWowRandom, so a race seed produces the same strides as the Android app. */
export class XorWowRandom {
  constructor(seed) {
    const s = BigInt(Math.trunc(seed));
    const seed1 = Number(BigInt.asIntN(32, s));
    const seed2 = Number(BigInt.asIntN(32, s >> 32n));
    this.x = seed1;
    this.y = seed2;
    this.z = 0;
    this.w = 0;
    this.v = (~seed1) | 0;
    this.addend = ((seed1 << 10) ^ (seed2 >>> 4)) | 0;
    for (let i = 0; i < 64; i++) this.nextInt();
  }

  nextInt() {
    let t = this.x;
    t = (t ^ (t >>> 2)) | 0;
    this.x = this.y;
    this.y = this.z;
    this.z = this.w;
    const v0 = this.v;
    this.w = v0;
    t = ((t ^ (t << 1)) ^ v0 ^ (v0 << 4)) | 0;
    this.v = t;
    this.addend = (this.addend + 362437) | 0;
    return (t + this.addend) | 0;
  }

  nextFloat() {
    return (this.nextInt() >>> 8) / 16777216;
  }

  /** Kotlin Random.nextInt(from, until) with until exclusive. */
  nextIntRange(from, until) {
    const n = until - from;
    if (n <= 0) {
      while (true) {
        const rnd = this.nextInt();
        if (rnd >= from && rnd < until) return rnd;
      }
    }
    if ((n & -n) === n) {
      const bitCount = 31 - Math.clz32(n);
      return from + ((Math.imul(n, this.nextBits(bitCount)) >> 31) >>> 0);
    }
    while (true) {
      const bits = this.nextInt() >>> 1;
      const v = bits % n;
      if (bits - v + (n - 1) >= 0) return from + v;
    }
  }

  nextBits(bitCount) {
    const mask = (-bitCount >> 31);
    return (this.nextInt() >>> (32 - bitCount)) & mask;
  }
}

export function guessRangeStart(max) {
  return { low: 1, high: max, lowOpen: false, highOpen: false };
}

export function rangeMin(range) {
  return range.lowOpen ? range.low + 1 : range.low;
}
export function rangeMax(range) {
  return range.highOpen ? range.high - 1 : range.high;
}
export function rangeRemaining(range) {
  return Math.max(0, rangeMax(range) - rangeMin(range) + 1);
}
export function rangeValid(range, guess) {
  return guess >= rangeMin(range) && guess <= rangeMax(range);
}

export function passwordGuess(range, secret, guess) {
  if (!rangeValid(range, guess)) return { type: "invalid", range };
  if (guess < secret) return { type: "low", guess, range: { ...range, low: guess, lowOpen: true } };
  if (guess > secret) return { type: "high", guess, range: { ...range, high: guess, highOpen: true } };
  return { type: "hit", guess };
}

export function randomGuess(range, rng = null) {
  const remaining = rangeRemaining(range);
  if (remaining <= 0) return null;
  if (remaining === 1) return rangeMin(range);
  const min = rangeMin(range);
  const max = rangeMax(range);
  if (rng) return rng.nextIntRange(min, max + 1);
  return min + Math.floor(Math.random() * (max - min + 1));
}

export const ItemEdits = {
  add(items, draft, maxItems, maxLen) {
    const t = draft.trim();
    if (!t) return { ok: false, message: "請先輸入內容" };
    if (t.length > maxLen) return { ok: false, message: `最多 ${maxLen} 個字（目前 ${t.length} 字）` };
    if (items.length >= maxItems) return { ok: false, message: `最多 ${maxItems} 項，請先刪掉一項` };
    if (items.some((s) => s.trim() === t)) return { ok: false, message: `已經有「${t}」了` };
    return { ok: true, items: items.concat(t), index: items.length };
  },
  rename(items, index, text, maxLen) {
    if (index < 0 || index >= items.length) return { ok: false, message: "找不到這一項" };
    const t = text.trim();
    if (!t) return { ok: false, message: "內容不能是空的" };
    if (t.length > maxLen) return { ok: false, message: `最多 ${maxLen} 個字（目前 ${t.length} 字）` };
    if (items.some((s, i) => i !== index && s.trim() === t)) return { ok: false, message: `已經有「${t}」了` };
    return { ok: true, items: items.map((s, i) => (i === index ? t : s)), index };
  },
  remove(items, index, minItems) {
    if (index < 0 || index >= items.length) return { ok: false, message: "找不到這一項" };
    if (items.length <= minItems) return { ok: false, message: `至少要留 ${minItems} 項` };
    return { ok: true, items: items.filter((_, i) => i !== index), index: -1 };
  },
};

export function partyCard(category, text, custom = false) {
  return {
    category,
    text,
    custom,
    id: custom ? `c:${text}` : `b:${category}:${text}`,
  };
}

export function builtinPartyCards() {
  return BUILTIN_CARD_ROWS.map(([category, text]) => partyCard(category, text, false));
}

export function allPartyCards(customCards, removedIds = []) {
  const removed = new Set(removedIds);
  const builtin = builtinPartyCards().filter((c) => !removed.has(c.id));
  return builtin.concat(customCards.map((text) => partyCard("自訂", text, true)));
}

export function enabledPartyCards(customCards, disabledIds, removedIds = []) {
  const disabled = new Set(disabledIds);
  return allPartyCards(customCards, removedIds).filter((c) => !disabled.has(c.id));
}

export function shuffleDeck(customCards, disabledIds, removedIds = []) {
  const deck = enabledPartyCards(customCards, disabledIds, removedIds);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export const CATEGORY_ORDER = ["真心話", "大冒險", "國王令", "指定喝", "趣味規則", "自訂"];

export function categoryColor(category) {
  switch (category) {
    case "真心話": return "#B02860";
    case "大冒險": return "#0B6B42";
    case "國王令": return "#9A4E00";
    case "指定喝": return "#7A2A8A";
    case "趣味規則": return "#1F4A38";
    default: return "#18181B";
  }
}

export const CardDeckEdits = {
  delete(state, card) {
    const wasDisabled = state.disabled.includes(card.id);
    const disabled = state.disabled.filter((id) => id !== card.id);
    if (card.custom) {
      const i = state.custom.indexOf(card.text);
      return [
        { custom: state.custom.filter((_, j) => j !== i), disabled, removed: state.removed.slice() },
        { card, customIndex: i, wasDisabled },
      ];
    }
    return [
      { custom: state.custom.slice(), disabled, removed: state.removed.concat(card.id) },
      { card, customIndex: -1, wasDisabled },
    ];
  },
  undo(state, d) {
    const disabled = d.wasDisabled ? state.disabled.concat(d.card.id) : state.disabled.slice();
    if (d.card.custom) {
      if (state.custom.includes(d.card.text)) return { ...state, disabled };
      const at = Math.min(state.custom.length, Math.max(0, d.customIndex));
      const custom = state.custom.slice(0, at).concat(d.card.text, state.custom.slice(at));
      return { custom, disabled, removed: state.removed.slice() };
    }
    return { custom: state.custom.slice(), disabled, removed: state.removed.filter((id) => id !== d.card.id) };
  },
  countIn(cards, disabled, category) {
    const off = new Set(disabled);
    const g = cards.filter((c) => category == null || c.category === category);
    return [g.filter((c) => !off.has(c.id)).length, g.length];
  },
  triState(cards, disabled, category) {
    const [on, total] = this.countIn(cards, disabled, category);
    if (total === 0 || on === 0) return "none";
    if (on === total) return "all";
    return "some";
  },
  toggleCategory(cards, disabled, category) {
    const ids = new Set(cards.filter((c) => category == null || c.category === category).map((c) => c.id));
    if (ids.size === 0) return disabled.slice();
    const off = new Set(disabled);
    if (this.triState(cards, disabled, category) === "none") {
      return disabled.filter((id) => !ids.has(id));
    }
    const next = new Set(disabled);
    ids.forEach((id) => next.add(id));
    return [...next];
  },
  reset(state) {
    return { custom: state.custom.slice(), disabled: [], removed: [] };
  },
};

export class DrawCardDeal {
  constructor(initialDeck, startIndex = 0, startFaceUp = false) {
    this.deck = initialDeck;
    this.index = startIndex;
    this.faceUp = startFaceUp;
    this.animating = false;
    this.pendingAdvance = false;
    this.pendingReshuffle = false;
  }
  get current() {
    return this.deck[this.index] ?? null;
  }
  get remaining() {
    return Math.max(0, this.deck.length - this.index);
  }
  get isLast() {
    return this.deck.length > 0 && this.index >= this.deck.length - 1;
  }
  get isEmpty() {
    return this.deck.length === 0;
  }
  requestFlipUp() {
    if (this.animating || this.faceUp || this.current == null) return "none";
    this.animating = true;
    return "flipUp";
  }
  requestAdvance() {
    if (this.animating || this.deck.length === 0) return "none";
    if (this.isLast) {
      if (this.faceUp) {
        this.animating = true;
        this.pendingReshuffle = true;
        return "flipDownThenReshuffle";
      }
      return "immediateReshuffle";
    }
    if (this.faceUp) {
      this.animating = true;
      this.pendingAdvance = true;
      return "flipDownThenAdvance";
    }
    this.index += 1;
    return "immediateAdvance";
  }
  requestReshuffle() {
    if (this.animating) {
      this.pendingAdvance = false;
      this.pendingReshuffle = true;
      return "none";
    }
    if (this.faceUp) {
      this.animating = true;
      this.pendingAdvance = false;
      this.pendingReshuffle = true;
      return "flipDownThenReshuffle";
    }
    return "immediateReshuffle";
  }
  onFlipFinished(nowFaceUp, reshuffle) {
    this.animating = false;
    this.faceUp = nowFaceUp;
    if (!nowFaceUp) {
      if (this.pendingAdvance) {
        this.index += 1;
        this.pendingAdvance = false;
      }
      if (this.pendingReshuffle) {
        this.deck = reshuffle();
        this.index = 0;
        this.pendingReshuffle = false;
      }
    }
  }
  replaceDeck(newDeck) {
    this.deck = newDeck;
    this.index = 0;
    this.faceUp = false;
    this.animating = false;
    this.pendingAdvance = false;
    this.pendingReshuffle = false;
  }
}

export function segmentUnderPointer(rotation, n) {
  if (n <= 0) return 0;
  const slice = 360 / n;
  const already = ((rotation % 360) + 360) % 360;
  const local = (360 - already) % 360;
  return Math.floor(local / slice) % n;
}

export class ResultToast {
  constructor(visible = false, token = 0) {
    this.visible = visible;
    this.token = token;
  }
  show() {
    return new ResultToast(true, this.token + 1);
  }
  dismiss() {
    return new ResultToast(false, this.token);
  }
  onTimeout(firedToken) {
    if (this.visible && firedToken === this.token) return this.dismiss();
    return this;
  }
}
