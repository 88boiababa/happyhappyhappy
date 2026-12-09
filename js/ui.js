import {
  ANIMALS,
  CARD_CUSTOM_MAX,
  CARD_TEXT_MAX,
  CATEGORY_ORDER,
  CardDeckEdits,
  DEFAULT_SPINNER_SEGMENTS,
  ItemEdits,
  MAX_RACERS,
  MIN_RACERS,
  PASSWORD_CHOICES,
  RACE_LENGTH_MAX,
  RACE_LENGTH_MIN,
  ResultToast,
  SPINNER_LABEL_MAX,
  SPINNER_SEGMENTS_MAX,
  SPINNER_SEGMENTS_MIN,
  TOAST_AUTO_HIDE_MS,
  allPartyCards,
  categoryColor,
  cupsFor,
  cupsText,
  formatRaceLength,
  guessRangeStart,
  passwordGuess,
  passwordHitMessage,
  penaltySummary,
  popColor,
  randomGuess,
  rangeMax,
  rangeMin,
  rangeRemaining,
  sanitizeSpinnerSegments,
  segmentUnderPointer,
  shuffleDeck,
  snapRaceLength,
  DrawCardDeal,
} from "./logic.js";
import { PauseAwareClock, RaceEngine, raceDistanceLabel } from "./race-engine.js";
import { drawComicWheel, drawMiniRace, drawRaceWorld, drawSpinnerWheel, resizeCanvas, sprites } from "./race-draw.js";
import { loadState, saveSettings } from "./store.js";

const S = loadState();
S.screen = "home";
S.selectedOrder = [];
S.results = [];

const nav = ["home"];
const raceUi = {
  phase: "left",
  engine: null,
  paused: false,
  queue: [],
  qi: 0,
  clock: null,
  announced: false,
  afterLeft: 1,
};
const pass = { max: 100, secret: 1, range: guessRangeStart(100), draft: "", hit: false, message: "輪流猜一個數字" };
const spin = {
  rotation: 0,
  spinning: false,
  tweening: false,
  from: 0,
  dest: 0,
  result: null,
  winnerIndex: null,
  toast: new ResultToast(),
  toastTimer: 0,
  editing: false,
  editor: null,
  glow: 0,
  lastSeg: -1,
};
const cards = { deal: null, flip: false, settings: false, editor: null, confirm: false };
let root;
let rafId = 0;
let audioCtx;

const svg = {
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="#18181b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>`,
  gear: `<svg viewBox="0 0 24 24" fill="none" stroke="#18181b" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.6h3.4l.5 2.1a6.8 6.8 0 0 1 1.6.9l2-1 1.7 1.7-1 2c.4.5.7 1 1 1.6l2.1.5v3.4l-2.1.5a6.8 6.8 0 0 1-.9 1.6l1 2-1.7 1.7-2-1a6.8 6.8 0 0 1-1.6.9l-.5 2.1h-3.4l-.5-2.1a6.8 6.8 0 0 1-1.6-.9l-2 1-1.7-1.7 1-2a6.8 6.8 0 0 1-.9-1.6l-2.1-.5V9.3l2.1-.5c.2-.6.5-1.1.9-1.6l-1-2 1.7-1.7 2 1c.5-.4 1-.7 1.6-.9l.5-2.1z"/><circle cx="12" cy="12" r="2.6"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1" fill="#18181b"/><rect x="13.8" y="5" width="4.2" height="14" rx="1" fill="#18181b"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="#18181b" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 16.5V20h3.5L19 8.5 15.5 5 4 16.5z"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="#d7380f" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M9 7V5h6v2M8 7l1 13h6l1-13"/></svg>`,
  die: `<svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true"><rect width="22" height="22" fill="#fff"/><circle cx="6" cy="6" r="2" fill="#18181b"/><circle cx="16" cy="6" r="2" fill="#18181b"/><circle cx="11" cy="11" r="2" fill="#18181b"/><circle cx="6" cy="16" r="2" fill="#18181b"/><circle cx="16" cy="16" r="2" fill="#18181b"/></svg>`,
};

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function fontFamily() {
  return getComputedStyle(document.body).fontFamily || "sans-serif";
}
function rules() {
  return { ranks: S.drinkRanks.slice(), lastPlace: S.drinkLastPlace };
}
function iconBtn(act, label, icon, extra = "") {
  return `<button class="box circle icon-btn" style="--fill:#fffffd" data-act="${act}" ${extra} aria-label="${label}"><span class="face">${icon}</span></button>`;
}
function ribbon(text, notch = false) {
  return `<span class="ribbon${notch ? " notch" : ""}">${esc(text)}</span>`;
}
function btn(text, act, { gold = false, enabled = true, extra = "" } = {}) {
  const fill = gold ? "#ffc21a" : "#fffffd";
  let style = `--fill:${fill}`;
  const m = extra.match(/style="([^"]*)"/);
  if (m) { style += `;${m[1]}`; extra = extra.replace(m[0], ""); }
  return `<button class="box${enabled ? "" : " off"}" style="${style}" data-act="${act}" ${enabled ? "" : "disabled"} ${extra}><span class="face"><span class="btn-label">${esc(text)}</span></span></button>`;
}

function show(screen, how = "push") {
  if (how === "push") {
    nav.push(screen);
    history.pushState({ screen }, "");
  } else if (how === "replace") {
    nav[nav.length - 1] = screen;
    history.replaceState({ screen }, "");
  }
  S.screen = screen;
  if (screen === "password" && how !== "paint") freshPassword(S.passwordMax);
  if (screen === "cards" && how !== "paint") bootCards();
  if (screen === "spinner" && how !== "paint") resetSpinner();
  paint();
}

function freshPassword(max) {
  pass.max = max;
  pass.secret = 1 + Math.floor(Math.random() * max);
  pass.range = guessRangeStart(max);
  pass.draft = "";
  pass.hit = false;
  pass.message = "輪流猜一個數字";
}
function bootCards() {
  const deck = shuffleDeck(S.customCards, S.disabledCardIds, S.removedCardIds);
  cards.deal = new DrawCardDeal(deck);
  cards.flip = false;
  cards.settings = false;
  cards.confirm = false;
  cards.editor = null;
}

function resetSpinner() {
  spin.rotation = 0;
  spin.spinning = false;
  spin.tweening = false;
  spin.result = null;
  spin.winnerIndex = null;
  spin.toast = new ResultToast();
  spin.editing = false;
  spin.editor = null;
  spin.glow = 0;
  clearTimeout(spin.toastTimer);
}

// 動物賽跑相關畫面（選角、比賽、結果、賽跑設定）在直向手機上整個轉 90 度顯示。
function isRaceScreen() {
  const sc = S.screen;
  return sc === "setup" || sc === "race" || sc === "results" || (sc === "settings" && S.settingsMode === "race");
}

function paint() {
  cancelAnimationFrame(rafId);
  rafId = 0;
  document.body.classList.toggle("rot", isRaceScreen());
  document.body.dataset.screen = S.screen;
  root.innerHTML = views[S.screen] ? views[S.screen]() : views.home();
  afterPaint();
}

function afterPaint() {
  if (S.screen === "home") loopHome();
  if (S.screen === "race") loopRace();
  if (S.screen === "spinner") drawWheelFrame();
  if (S.screen === "spinner" && spin.spinning && !spin.tweening) runSpinTween();
  if (S.screen === "spinner" && spin.result && !spin.spinning) pulseGlow();
  const card = root.querySelector(".playing-card .inner");
  if (card) {
    card.addEventListener("transitionend", (e) => {
      if (e.propertyName !== "transform" || !cards.deal) return;
      cards.deal.onFlipFinished(cards.flip, () => shuffleDeck(S.customCards, S.disabledCardIds, S.removedCardIds));
      paint();
    });
  }
  root.querySelectorAll('input[type="range"]').forEach((el) => {
    const pct = el.dataset.slider === "cups"
      ? (Number(el.value) / 10) * 100
      : ((Number(el.value) - RACE_LENGTH_MIN) / (RACE_LENGTH_MAX - RACE_LENGTH_MIN)) * 100;
    el.style.setProperty("--pct", `${pct}%`);
  });
}

const views = {
  home() {
    return `<div class="screen">
      <header class="header home">
        <div class="box beer-badge" style="--fill:#fff"><div class="face"><img src="assets/prop_beer.webp" alt=""></div></div>
        <div class="app-title">喝酒遊戲</div>
        <div class="grow"></div>
        ${iconBtn("settings-global", "設定", svg.gear)}
      </header>
      <div class="screen-body">
        <div class="home-grid">
          <button class="box tile" style="--fill:#f2541b" data-act="open-race">
            <span class="face tile-face">
              ${ribbon("動物賽跑")}
              <span class="tile-art"><canvas data-canvas="mini"></canvas></span>
              <span class="box cream-foot"><span class="face">比賽吧！輸的人喝一杯 <img src="assets/prop_beer.webp" alt=""></span></span>
            </span>
          </button>
          <div class="home-right">
            <button class="box tile" style="--fill:#ffc21a" data-act="open-spin">
              <span class="face tile-face">
                ${ribbon("轉盤")}
                <span class="tile-art"><canvas data-canvas="wheel"></canvas></span>
                <div class="spin-caption">轉運還是轉酒？轉到誰，誰喝！</div>
              </span>
            </button>
            <div class="home-bottom">
              <button class="box tile" style="--fill:#9d5ce6" data-act="open-pass">
                <span class="face tile-face">
                  ${ribbon("終極密碼")}
                  <span class="tile-art"><img src="assets/prop_bomb.webp" alt=""></span>
                  <div class="black-foot">猜錯就罰酒！</div>
                </span>
              </button>
              <button class="box tile" style="--fill:#23b27f" data-act="open-card">
                <span class="face tile-face">
                  ${ribbon("抽卡")}
                  <span class="tile-art"><img src="assets/prop_cards.webp" alt=""></span>
                  <div class="black-foot">抽到什麼，就喝什麼！</div>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  },
  setup() {
    const n = S.selectedOrder.length;
    const atCap = n >= MAX_RACERS;
    const cells = ANIMALS.map((a) => {
      const idx = S.selectedOrder.indexOf(a.id);
      const selected = idx >= 0;
      const enabled = selected || !atCap;
      const fill = selected ? popColor(idx) : "#fffffd";
      return `<button class="box pick${enabled ? "" : " dim off"}" style="--fill:${fill}" data-act="toggle-animal" data-id="${a.id}" ${enabled ? "" : "disabled"}>
        <span class="face">
          ${selected ? `<span class="pick-badge">${idx + 1}</span>` : ""}
          <span class="pick-art"><img src="assets/animal_${a.artKey}_idle.webp" alt=""></span>
          <span class="pick-name">${esc(a.name)}</span>
        </span>
      </button>`;
    }).join("");
    return `<div class="screen">
      <header class="header">
        ${iconBtn("back", "回到主畫面", svg.back)}
        <div class="header-center">${ribbon("選擇動物", true)}</div>
        <div class="grow"></div>
        <div class="box count-chip" style="--fill:#fffffd"><div class="face">已選 ${n}/${MAX_RACERS}</div></div>
        ${iconBtn("settings-race", "設定", svg.gear)}
      </header>
      <div class="screen-body"><div class="pick-grid">${cells}</div></div>
      <footer class="screen-footer"><div class="btn-row">
        ${btn("重設選取", "reset-pick", { enabled: n > 0 })}
        ${btn("開始比賽", "start-race", { gold: true, enabled: n >= MIN_RACERS && n <= MAX_RACERS })}
      </div></footer>
    </div>`;
  },
  settings() {
    const globalOnly = S.settingsMode === "global";
    const cups = S.maxCups <= 0 ? "未設定" : `${S.maxCups} 杯`;
    const rankChips = [];
    for (let rank = 1; rank <= MAX_RACERS; rank++) {
      const on = S.drinkRanks.includes(rank);
      rankChips.push(`<button class="chip${on ? " on" : ""}" data-act="toggle-rank" data-rank="${rank}">第${rank}名</button>`);
    }
    rankChips.push(`<button class="chip last${S.drinkLastPlace ? " on" : ""}" data-act="toggle-last">最後一名</button>`);
    return `<div class="screen narrow">
      <header class="header">
        ${iconBtn("back", "返回", svg.back)}
        ${globalOnly ? ribbon("設定") : `<div class="header-title">設定</div>`}
      </header>
      <div class="screen-body settings-body">
        <div class="box panel" style="--fill:#fffffd"><div class="face">
          <div class="setting-row">
            <div class="label">顯示懲罰</div>
            <button class="switch${S.showPenalty ? " on" : ""}" data-act="toggle-penalty" role="switch" aria-checked="${S.showPenalty}" aria-label="顯示懲罰"><i></i></button>
          </div>
          ${globalOnly ? "" : `<div class="rules${S.showPenalty ? "" : " faded"}">${rankChips.join("")}</div>`}
          <div class="${globalOnly ? "" : ""}" style="${globalOnly ? "" : ""}">
            <div class="${S.showPenalty || globalOnly ? "" : "rules faded"}" style="display:contents">
              ${globalOnly ? "" : ""}
            </div>
          </div>
          <div class="${!globalOnly && !S.showPenalty ? "faded" : ""}">
            <div class="setting-row">
              <div class="label gold">杯數上限</div>
              <div class="value" data-cups-label>${cups}</div>
            </div>
            <input type="range" min="0" max="10" step="1" value="${S.maxCups}" data-slider="cups" aria-label="杯數上限">
          </div>
          ${globalOnly ? "" : `
            <div class="setting-row">
              <div class="label">賽程長度</div>
              <div class="value" data-length-label>${formatRaceLength(S.raceLengthScale)}</div>
            </div>
            <input type="range" min="${RACE_LENGTH_MIN}" max="${RACE_LENGTH_MAX}" step="0.5" value="${snapRaceLength(S.raceLengthScale)}" data-slider="length" aria-label="賽程長度">
          `}
        </div></div>
      </div>
    </div>`;
  },
  results() {
    const rows = liveResults();
    const head = S.showPenalty ? penaltySummary(rules(), S.maxCups, rows.length) : "只顯示名次";
    const showCups = S.showPenalty && S.maxCups > 0;
    const cardsHtml = rows.map((row) => {
      const drinks = showCups && row.cups > 0;
      const winner = row.rank === 1;
      const title = showCups ? `${row.animal.name}：${cupsText(row.cups)}` : row.animal.name;
      let color = "#18181b";
      if (!winner) color = !S.showPenalty ? "#18181b" : drinks ? "#f2541b" : "#2e8a5a";
      const bg = winner ? "#ffedb0" : drinks ? "#ffe0d1" : "#fffffd";
      const medal = row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : row.rank === 3 ? "🥉" : String(row.rank);
      return `<div class="box result${winner ? " win" : ""}" style="--fill:${bg}"><div class="face">
        <div class="medal">${medal}</div>
        <div class="who">${row.pickNumber}</div>
        <img class="ava" src="assets/animal_${row.animal.artKey}_idle.webp" alt="">
        <div class="meta">
          <div class="name" style="color:${color}">${esc(title)}</div>
          <div class="sub">第 ${row.rank} 名　${row.finishSeconds.toFixed(1)} 秒</div>
        </div>
      </div></div>`;
    }).join("");
    return `<div class="screen">
      <header class="header">
        ${iconBtn("back-home", "回到主畫面", svg.back)}
        <div class="header-title" style="font-weight:600;color:rgba(24,24,27,.78);font-size:14px">${esc(head)}</div>
        ${iconBtn("settings-race", "設定", svg.gear)}
      </header>
      <div class="screen-body scroll-y"><div class="results">${cardsHtml}</div></div>
      <footer class="screen-footer"><div class="btn-row">
        ${btn("再跑一次", "rerun", { gold: true })}
        ${btn("重新選擇", "reselect")}
      </div></footer>
    </div>`;
  },
  race() {
    const paused = raceUi.paused;
    return `<div class="screen bleed">
      <canvas class="race-canvas" data-canvas="race"></canvas>
      <div class="race-title">動物賽跑</div>
      <div class="race-hud ${paused ? "hidden" : ""}"></div>
      <div class="race-pause ${paused ? "hidden" : ""}">${iconBtn("pause-race", "暫停", svg.pause)}</div>
      <div class="pause-layer ${paused ? "" : "hidden"}">
        <div class="box pause-card" style="--fill:#fffffd"><div class="face">
          <h2>暫停</h2>
          <div class="btn-row">
            ${btn("繼續", "resume-race", { gold: true })}
            ${btn("重跑", "restart-race")}
            ${btn("取消", "cancel-race")}
          </div>
        </div></div>
      </div>
    </div>`;
  },
  password() {
    const chips = PASSWORD_CHOICES.map((c) => {
      const on = pass.max === c;
      return `<button class="box" style="--fill:${on ? "#ffc21a" : "#fffffd"}" data-act="pass-max" data-max="${c}" ${pass.hit ? "disabled" : ""}><span class="face">1–${c}</span></button>`;
    }).join("");
    const rangeText = pass.hit ? String(pass.secret) : `${pass.range.low}  ~  ${pass.range.high}`;
    const keys = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["清除", "0", "送出"]];
    const pad = keys.map((row) => `<div class="row">${row.map((k) => {
      const word = k.length > 1;
      const go = k === "送出";
      const enabled = !pass.hit || k === "清除";
      return `<button class="box key${word ? " word" : ""}${go ? " go" : ""}${enabled ? "" : " off"}" style="--fill:${go ? "#ffc21a" : "#fffffd"}" data-act="pass-key" data-key="${k}" ${enabled ? "" : "disabled"}><span class="face">${esc(k)}</span></button>`;
    }).join("")}</div>`).join("");
    const status = pass.hit
      ? `<div class="box status-chip hitbox"><div class="face">${esc(pass.message)}</div></div>`
      : `<div class="box status-chip"><div class="face">${esc(pass.message)}</div></div>`;
    const lower = pass.hit
      ? `<div class="replay-wrap">${btn("再玩一次", "pass-again", { gold: true })}</div>`
      : `<div class="guess-row">
          <div class="box guess-box" style="--fill:#fffffd"><div class="face ${pass.draft ? "" : "ph"}">${pass.draft ? esc(pass.draft) : "輸入猜測"}</div></div>
          <button class="box rand-btn" data-act="pass-random"><span class="face">${svg.die} 隨機</span></button>
        </div>`;
    return `<div class="screen">
      <header class="header">${iconBtn("back", "回到主畫面", svg.back)}${ribbon("終極密碼")}</header>
      <div class="screen-body"><div class="pass-split">
        <div class="box pass-panel"><div class="face">
          <div class="range-row">${chips}</div>
          <div class="bomb-row">
            <div class="bomb-wrap"><img src="assets/prop_bomb.webp" alt=""><div class="bomb-code">???</div></div>
            <div class="range-num${pass.hit ? " hit" : ""}">${esc(rangeText)}</div>
          </div>
          ${status}
          ${lower}
        </div></div>
        <div class="keypad">${pad}</div>
      </div></div>
    </div>`;
  },
  spinner() {
    if (spin.editing) return spinnerEditor();
    const items = sanitizeSpinnerSegments(S.spinnerSegments);
    const win = spin.winnerIndex;
    const rows = items.map((label, i) => `<div class="legend-row${i === win ? " win" : ""}"><span class="who">${i + 1}</span><span>${esc(label)}</span></div>`).join("");
    const spinLabel = spin.spinning ? "旋轉\n中…" : spin.result ? "再轉\n一次" : "開始\n旋轉";
    const toast = spin.toast.visible && spin.result && !spin.editing
      ? `<div class="toast-layer"><button class="box toast" data-act="toast-dismiss"><span class="face">
          ${ribbon("結果", true)}
          <div class="big"><span class="who" style="width:44px;height:44px;font-size:22px">${(win ?? 0) + 1}</span><span>${esc(spin.result)}</span></div>
          <div class="hint">點一下關閉</div>
        </span></button></div>`
      : "";
    return `<div class="screen">
      <div class="screen-body"><div class="spin-layout">
        <div class="rail">
          ${iconBtn("back", "回到主畫面", svg.back)}
          <div style="height:10px"></div>
          ${ribbon("轉盤")}
          <div class="spacer"></div>
          ${btn("✎ 編輯", "spin-edit", { enabled: !spin.spinning })}
          <button class="box spin-go${spin.spinning ? " off" : ""}" data-act="spin-go" ${spin.spinning ? "disabled" : ""}><span class="face">${spinLabel.split("\n").map(esc).join('<br class="lb">')}</span></button>
        </div>
        <div class="wheel-hold"><canvas data-canvas="spinner"></canvas></div>
        <div class="box legend" style="--fill:#fffffd"><div class="face">
          <div class="legend-h">規則</div>
          <div class="legend-list">${rows}</div>
        </div></div>
      </div>${toast}</div>
    </div>`;
  },
  cards() {
    if (!cards.deal) bootCards();
    if (cards.settings) return cardEditor();
    const deal = cards.deal;
    const empty = deal.isEmpty;
    const cur = deal.current;
    const label = !deal || empty ? "翻開" : (deal.faceUp || cards.flip) ? (deal.isLast ? "重新洗牌" : "下一張") : "翻開";
    const remain = empty ? "沒有卡片" : `剩餘 ${deal.remaining} 張`;
    const front = cur ? `<div class="side front"><div class="card-front"><span class="ribbon notch cat">${esc(cur.category)}</span><div class="paper"><span class="corner a">♠</span><p>${esc(cur.text)}</p><span class="corner b">◆</span></div></div></div>` : "";
    return `<div class="screen">
      <header class="header">
        ${iconBtn("back", "回到主畫面", svg.back)}
        ${ribbon("抽卡")}
        <div class="grow"></div>
        <div style="font-weight:700;font-size:14px">${esc(remain)}</div>
      </header>
      <div class="screen-body card-col">
        <div class="playing-card${cards.flip ? " up" : ""}" data-act="card-flip">
          <div class="inner">
            <div class="side"><div class="card-back"><div class="inset"></div><img src="assets/prop_cards.webp" alt="">${ribbon("點一下翻牌", true)}</div></div>
            ${front}
          </div>
        </div>
      </div>
      <footer class="screen-footer">
        ${empty ? `<p class="empty-note">請至少選一張卡片</p>` : ""}
        <div class="btn-row card-actions">
          ${btn("＋ 卡片設定", "card-settings")}
          ${btn(label, "card-flip", { gold: true, enabled: !empty && !deal.animating })}
        </div>
      </footer>
    </div>`;
  },
};

function spinnerEditor() {
  const ed = spin.editor;
  const list = ed.list.map((label, i) => {
    const cls = i === ed.editIndex ? "sel" : i === ed.highlight ? "hi" : "";
    return `<button class="erow ${cls}" data-act="spin-row" data-i="${i}"><span class="who">${i + 1}</span><span class="txt">${esc(label)}</span>${svg.edit}</button>`;
  }).join("");
  const over = ed.draft.trim().length > SPINNER_LABEL_MAX;
  return `<div class="screen"><div class="sheet-layer"><div class="box sheet"><div class="face"><div class="editor">
    <div class="editor-side">
      <div class="editor-head hide-kb">${ribbon("編輯轉盤")}<span class="count">${ed.list.length} / ${SPINNER_SEGMENTS_MAX} 項</span></div>
      <div class="input-row">
        <label class="field${ed.editIndex >= 0 ? " active" : ""}${over ? " over" : ""}">
          <input data-field="spin" maxlength="${SPINNER_LABEL_MAX + 20}" placeholder="${ed.list.length >= SPINNER_SEGMENTS_MAX && ed.editIndex < 0 ? `已滿 ${SPINNER_SEGMENTS_MAX} 項` : "例如：喝 3 杯"}" value="${esc(ed.draft)}" data-enter="spin-submit">
          <span class="len">${ed.draft.trim().length}/${SPINNER_LABEL_MAX}</span>
        </label>
        ${btn(ed.editIndex >= 0 ? "儲存" : "＋新增", "spin-submit", { gold: true })}
      </div>
      <div class="msg ${ed.message ? (ed.error ? "err" : "ok") : ""}">${esc(ed.message || `最多 ${SPINNER_LABEL_MAX} 個字・${SPINNER_SEGMENTS_MIN}～${SPINNER_SEGMENTS_MAX} 項・點項目可修改或刪除`)}</div>
      ${ed.editIndex >= 0 ? `<div class="btn-row">${btn("不改了", "spin-stop")}${btn("刪除這項", "spin-del", { enabled: ed.list.length > SPINNER_SEGMENTS_MIN, extra: 'style="--fill:#fffffd;color:#d7380f"' })}</div>` : ""}
      <div class="editor-actions hide-kb">
        ${btn("還原預設", "spin-reset")}
        ${btn("取消", "spin-cancel")}
        ${btn("完成", "spin-done", { gold: true })}
      </div>
    </div>
    <div class="list-grid spin-list" style="align-content:start;overflow:auto">${list}</div>
  </div></div></div></div></div>`;
}

function cardEditor() {
  const ed = cards.editor;
  const deckCards = allPartyCards(S.customCards, S.removedCardIds);
  const disabled = new Set(S.disabledCardIds);
  const enabledCount = deckCards.filter((c) => !disabled.has(c.id)).length;
  const groups = CATEGORY_ORDER.map((c) => [c, deckCards.filter((card) => card.category === c)]).filter(([, g]) => g.length);
  const rows = groups.flatMap(([, group]) => group).map((card) => {
    const on = !disabled.has(card.id);
    const selected = card.custom && ed.editIndex >= 0 && S.customCards[ed.editIndex] === card.text;
    const hi = card.custom && card.text === ed.highlight;
    const cat = card.category.length >= 4 ? `${card.category.slice(0, 2)}\n${card.category.slice(2)}` : card.category;
    return `<div class="erow ${selected ? "sel" : ""} ${hi ? "hi" : ""}">
      <button class="check${on ? " on" : ""}" data-act="card-check" data-id="${esc(card.id)}" aria-label="勾選"><i>${on ? "✓" : ""}</i></button>
      <span class="ctag" style="background:${categoryColor(card.category)}">${esc(cat)}</span>
      <button class="body${on ? "" : " off"}" data-act="card-check" data-id="${esc(card.id)}">${esc(card.text)}</button>
      ${card.custom ? `<button class="mini" data-act="card-edit" data-text="${esc(card.text)}" aria-label="修改"><i>${svg.edit}</i></button>` : ""}
      <button class="mini" data-act="card-delete" data-id="${esc(card.id)}" aria-label="刪除"><i>${svg.trash}</i></button>
    </div>`;
  }).join("");
  const opts = [null, ...CATEGORY_ORDER];
  const chipRows = [opts.slice(0, 4), opts.slice(4)];
  const chips = chipRows.map((row) => `<div class="line">${row.map((c) => {
    const [on, total] = CardDeckEdits.countIn(deckCards, S.disabledCardIds, c);
    const tri = CardDeckEdits.triState(deckCards, S.disabledCardIds, c);
    const name = c || "全部";
    return `<button class="cat-chip ${tri}" data-act="card-cat" data-cat="${c == null ? "*" : esc(c)}" style="flex:${c === "趣味規則" ? "1.3" : "1"}"><b>${name}</b><small>${on}/${total}</small></button>`;
  }).join("")}</div>`).join("");
  const over = ed.draft.trim().length > CARD_TEXT_MAX;
  const undo = ed.undo ? `<div class="undo"><span>已刪除「${esc(ed.undo.card.text)}」</span>${btn("復原", "card-undo", { gold: true })}</div>` : "";
  const dialog = cards.confirm ? `<div class="dialog-layer"><div class="box dialog"><div class="face">
      ${ribbon("重設卡片？")}
      <p>刪掉的內建卡片會全部回來，所有卡片重新打勾。\n你自己新增的自訂卡片會保留。</p>
      <div class="btn-row">${btn("取消", "card-reset-no")}${btn("重設", "card-reset-yes", { gold: false, extra: 'style="--fill:#d7380f;color:#fff"' })}</div>
    </div></div></div>` : "";
  const editing = ed.editIndex >= 0;
  return `<div class="screen"><div class="sheet-layer"><div class="box sheet"><div class="face"><div class="editor">
    <div class="editor-side">
      <div class="editor-head hide-kb">${ribbon("卡片設定")}<span class="count">已選 ${enabledCount} / ${deckCards.length}</span></div>
      <div class="input-row">
        <label class="field${editing ? " active" : ""}${over ? " over" : ""}">
          <input data-field="card" maxlength="${CARD_TEXT_MAX + 20}" placeholder="${editing ? "修改自訂卡片" : "新增自訂卡片…"}" value="${esc(ed.draft)}" data-enter="card-submit">
          <span class="len">${ed.draft.trim().length}/${CARD_TEXT_MAX}</span>
        </label>
        ${btn(editing ? "儲存" : "＋新增", "card-submit", { gold: true })}
      </div>
      <div class="msg ${ed.message ? (ed.error ? "err" : "ok") : ""}">${esc(ed.message || "點分類可整組打勾／取消；打勾的卡才會被抽到")}</div>
      ${editing ? `<div class="btn-row">${btn("不改了", "card-stop")}<button class="box" data-act="card-del-selected" style="--fill:#fffffd"><span class="face" style="color:#d7380f"><span class="btn-label">刪除這張</span></span></button></div>` : `<div class="cat-grid hide-kb">${chips}</div>`}
      <div class="editor-actions hide-kb">
        <button class="box" data-act="card-reset-ask" style="--fill:#fffffd"><span class="face" style="color:#d7380f"><span class="btn-label">重設</span></span></button>
        ${btn("完成", "card-done", { gold: true })}
      </div>
    </div>
    <div class="box list-box"><div class="face"><div class="card-list">${rows || `<div class="msg">還沒有自訂卡片\n在左邊輸入後按「＋新增」</div>`}${undo}</div></div></div>
  </div></div></div></div>${dialog}</div>`;
}

function liveResults() {
  const total = S.results.length;
  const r = rules();
  return S.results.map((row) => ({ ...row, cups: cupsFor(row.rank, total, r, S.maxCups) }));
}

function loopHome() {
  const mini = root.querySelector('[data-canvas="mini"]');
  const wheel = root.querySelector('[data-canvas="wheel"]');
  let t = 0.35;
  let last = 0;
  const frame = (now) => {
    if (S.screen !== "home") return;
    if (last) t += (now - last) / 1000;
    last = now;
    if (mini) {
      const { ctx, w, h } = resizeCanvas(mini);
      ctx.clearRect(0, 0, w, h);
      drawMiniRace(ctx, w, h, t);
    }
    if (wheel) {
      const { ctx, w, h } = resizeCanvas(wheel);
      ctx.clearRect(0, 0, w, h);
      drawComicWheel(ctx, w, h, 0);
    }
    rafId = requestAnimationFrame(frame);
  };
  rafId = requestAnimationFrame(frame);
}

function loopRace() {
  const canvas = root.querySelector('[data-canvas="race"]');
  if (!canvas || !raceUi.engine) return;
  const frame = (now) => {
    if (S.screen !== "race" || !raceUi.engine) return;
    const paused = raceUi.paused || document.hidden;
    const dt = raceUi.clock.tick(now * 1e6, paused);
    if (!paused) advanceRace(dt);
    const { ctx, w, h } = resizeCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const cam = average(raceUi.engine.racers.map((r) => r.progress));
    drawRaceWorld(ctx, {
      racers: raceUi.engine.racers,
      cam,
      elapsed: raceUi.engine.elapsed,
      racing: raceUi.phase === "running",
      lengthScale: raceUi.engine.lengthScale,
      font: fontFamily(),
      width: w,
      height: h,
    });
    updateHud();
    rafId = requestAnimationFrame(frame);
  };
  rafId = requestAnimationFrame(frame);
}

function average(xs) {
  if (!xs.length) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function advanceRace(dt) {
  if (raceUi.phase === "countdown") {
    const item = raceUi.queue[raceUi.qi];
    if (!item) return;
    item.left -= dt;
    if (item.left <= 0) {
      raceUi.qi += 1;
      buzz();
      if (raceUi.qi >= raceUi.queue.length) {
        raceUi.phase = "running";
        raceUi.clock.reset();
      }
    }
  } else if (raceUi.phase === "running") {
    if (dt > 0) raceUi.engine.step(dt);
    if (!raceUi.announced && raceUi.engine.finishedCount > 0) {
      raceUi.announced = true;
      buzz();
    }
    if (raceUi.engine.allFinished) {
      raceUi.phase = "done";
      raceUi.afterLeft = 1;
      buzz();
    }
  } else if (raceUi.phase === "done") {
    raceUi.afterLeft -= dt;
    if (raceUi.afterLeft <= 0) {
      const ranking = raceUi.engine.ranking(rules(), S.maxCups);
      S.results = ranking;
      raceUi.phase = "left";
      show("results", "replace");
    }
  }
}

function updateHud() {
  const hud = root.querySelector(".race-hud");
  if (!hud) return;
  if (raceUi.paused) return;
  let label = "";
  let big = false;
  if (raceUi.phase === "countdown") {
    label = raceUi.queue[raceUi.qi]?.label || "開始！";
    big = true;
  } else if (raceUi.phase === "running") {
    label = raceUi.engine.finishedCount === 0 ? raceDistanceLabel(raceUi.engine) : `已有 ${raceUi.engine.finishedCount} 隻衝線`;
  } else if (raceUi.phase === "done") label = "比賽結束";
  hud.classList.toggle("big", big);
  hud.innerHTML = big ? `<div class="count">${esc(label)}</div>` : ribbon(label, true);
}

function beginRace(seed) {
  const animals = S.selectedOrder.map((id) => ANIMALS.find((a) => a.id === id)).filter(Boolean);
  raceUi.engine = new RaceEngine(animals, seed, S.raceLengthScale);
  raceUi.phase = "countdown";
  raceUi.queue = [
    { label: "3", left: 0.7 },
    { label: "2", left: 0.7 },
    { label: "1", left: 0.7 },
    { label: "開始！", left: 0.45 },
  ];
  raceUi.qi = 0;
  raceUi.paused = false;
  raceUi.announced = false;
  raceUi.afterLeft = 1;
  raceUi.clock = new PauseAwareClock();
  buzz();
}

function drawWheelFrame() {
  const canvas = root.querySelector('[data-canvas="spinner"]');
  if (!canvas) return;
  const { ctx, w } = resizeCanvas(canvas);
  const size = Math.min(w, canvas.clientHeight || w);
  ctx.clearRect(0, 0, w, size);
  const items = sanitizeSpinnerSegments(S.spinnerSegments);
  drawSpinnerWheel(ctx, size, spin.rotation, items.length, spin.spinning ? null : spin.winnerIndex, spin.spinning, spin.glow, fontFamily());
}

function runSpinTween() {
  spin.tweening = true;
  const t0 = performance.now();
  const ease = bezierEase(0.08, 0.72, 0.12, 1);
  const items = sanitizeSpinnerSegments(S.spinnerSegments);
  spin.lastSeg = segmentUnderPointer(spin.from, items.length);
  const frame = (now) => {
    if (S.screen !== "spinner" || !spin.spinning) { spin.tweening = false; return; }
    const p = Math.min(1, (now - t0) / 3800);
    spin.rotation = spin.from + (spin.dest - spin.from) * ease(p);
    const seg = segmentUnderPointer(spin.rotation, items.length);
    if (seg !== spin.lastSeg) {
      if (spin.lastSeg !== -1) beep();
      spin.lastSeg = seg;
    }
    drawWheelFrame();
    if (p < 1) rafId = requestAnimationFrame(frame);
    else {
      spin.tweening = false;
      spin.spinning = false;
      spin.result = items[spin.landIndex];
      spin.winnerIndex = spin.landIndex;
      spin.toast = spin.toast.show();
      spin.glow = 0.4;
      buzz();
      const token = spin.toast.token;
      clearTimeout(spin.toastTimer);
      spin.toastTimer = setTimeout(() => {
        spin.toast = spin.toast.onTimeout(token);
        if (S.screen === "spinner" && !spin.editing) paint();
      }, TOAST_AUTO_HIDE_MS);
      paint();
    }
  };
  rafId = requestAnimationFrame(frame);
}

function pulseGlow() {
  const t0 = performance.now();
  const frame = (now) => {
    if (S.screen !== "spinner" || spin.spinning || spin.result == null) return;
    const k = (Math.sin((now - t0) / 560 * Math.PI) + 1) / 2;
    spin.glow = 0.28 + (0.95 - 0.28) * k;
    drawWheelFrame();
    rafId = requestAnimationFrame(frame);
  };
  rafId = requestAnimationFrame(frame);
}

function bezierEase(x1, y1, x2, y2) {
  const bez = (t, a, b) => {
    const c = 3 * a;
    const d = 3 * (b - a) - c;
    const e = 1 - c - d;
    return ((e * t + d) * t + c) * t;
  };
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const est = bez(t, x1, x2);
      const dx = (bez(t + 1e-4, x1, x2) - est) / 1e-4;
      if (Math.abs(dx) < 1e-6) break;
      t = Math.min(1, Math.max(0, t - (est - x) / dx));
    }
    return bez(t, y1, y2);
  };
}

function beep() {
  try {
    audioCtx = audioCtx || new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.03;
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.04);
    o.stop(audioCtx.currentTime + 0.05);
  } catch { /* autoplay */ }
}
function buzz() {
  try { navigator.vibrate?.(18); } catch { /* unsupported */ }
}

function onClick(e) {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const act = el.dataset.act;
  if (act === "open-race") show("setup");
  else if (act === "open-spin") show("spinner");
  else if (act === "open-pass") show("password");
  else if (act === "open-card") show("cards");
  else if (act === "settings-global") { S.settingsMode = "global"; S.settingsBack = S.screen; show("settings"); }
  else if (act === "settings-race") { S.settingsMode = "race"; S.settingsBack = S.screen; show("settings"); }
  else if (act === "back") history.back();
  else if (act === "back-home") show("home", "push");
  else if (act === "toggle-animal") toggleAnimal(Number(el.dataset.id));
  else if (act === "reset-pick") { S.selectedOrder = []; paint(); }
  else if (act === "start-race") {
    if (S.selectedOrder.length < MIN_RACERS) return;
    beginRace(Date.now());
    show("race");
  }
  else if (act === "toggle-penalty") {
    S.showPenalty = !S.showPenalty;
    saveSettings({ showPenalty: S.showPenalty });
    paint();
  } else if (act === "toggle-rank") {
    const rank = Number(el.dataset.rank);
    S.drinkRanks = S.drinkRanks.includes(rank) ? S.drinkRanks.filter((n) => n !== rank) : S.drinkRanks.concat(rank).sort((a, b) => a - b);
    saveSettings({ drinkRanks: S.drinkRanks });
    paint();
  } else if (act === "toggle-last") {
    S.drinkLastPlace = !S.drinkLastPlace;
    saveSettings({ drinkLastPlace: S.drinkLastPlace });
    paint();
  } else if (act === "rerun") {
    beginRace(Date.now());
    show("race", "replace");
  } else if (act === "reselect") {
    S.selectedOrder = [];
    show("setup", "replace");
  } else if (act === "pause-race") {
    raceUi.paused = true;
    paint();
  } else if (act === "resume-race") {
    raceUi.paused = false;
    paint();
  } else if (act === "restart-race") {
    beginRace(Date.now());
    paint();
  } else if (act === "cancel-race") {
    raceUi.phase = "left";
    show("setup", "replace");
  } else if (act === "pass-max") {
    const max = Number(el.dataset.max);
    S.passwordMax = max;
    saveSettings({ passwordMax: max });
    freshPassword(max);
    paint();
  } else if (act === "pass-key") pressKey(el.dataset.key);
  else if (act === "pass-random") randomTurn();
  else if (act === "pass-again") { freshPassword(pass.max); paint(); }
  else if (act === "spin-go") startSpin();
  else if (act === "spin-edit") openSpinEditor();
  else if (act === "toast-dismiss") { spin.toast = spin.toast.dismiss(); paint(); }
  else if (act === "spin-row") spinRow(Number(el.dataset.i));
  else if (act === "spin-submit") spinSubmit();
  else if (act === "spin-stop") { spin.editor.editIndex = -1; spin.editor.draft = ""; spin.editor.message = ""; paint(); }
  else if (act === "spin-del") spinDelete();
  else if (act === "spin-reset") {
    spin.editor.list = DEFAULT_SPINNER_SEGMENTS.slice();
    spin.editor.editIndex = -1;
    spin.editor.draft = "";
    spin.editor.highlight = -1;
    spin.editor.message = "已還原預設 8 項（按完成才會儲存）";
    spin.editor.error = false;
    paint();
  } else if (act === "spin-cancel") { spin.editing = false; paint(); }
  else if (act === "spin-done") {
    S.spinnerSegments = sanitizeSpinnerSegments(spin.editor.list);
    saveSettings({ spinnerSegments: S.spinnerSegments });
    spin.editing = false;
    spin.result = null;
    spin.winnerIndex = null;
    spin.toast = spin.toast.dismiss();
    paint();
  } else if (act === "card-flip") flipCard();
  else if (act === "card-settings") {
    cards.settings = true;
    cards.editor = { draft: "", editIndex: -1, message: "", error: false, highlight: "", undo: null };
    cards.confirm = false;
    paint();
  } else if (act === "card-done") closeCardSettings();
  else if (act === "card-submit") cardSubmit();
  else if (act === "card-stop") { cards.editor.editIndex = -1; cards.editor.draft = ""; cards.editor.message = ""; paint(); }
  else if (act === "card-check") toggleCard(el.dataset.id);
  else if (act === "card-cat") toggleCat(el.dataset.cat === "*" ? null : el.dataset.cat);
  else if (act === "card-edit") startCardEdit(el.dataset.text);
  else if (act === "card-delete") deleteCardById(el.dataset.id);
  else if (act === "card-del-selected") {
    const text = S.customCards[cards.editor.editIndex];
    if (text != null) deleteCardById(`c:${text}`);
  } else if (act === "card-undo") undoCard();
  else if (act === "card-reset-ask") { cards.confirm = true; paint(); }
  else if (act === "card-reset-no") { cards.confirm = false; paint(); }
  else if (act === "card-reset-yes") {
    const next = CardDeckEdits.reset({ custom: S.customCards, disabled: S.disabledCardIds, removed: S.removedCardIds });
    applyDeckState(next);
    cards.confirm = false;
    cards.editor.undo = null;
    cards.editor.editIndex = -1;
    cards.editor.draft = "";
    cards.editor.message = "已重設為預設卡片";
    cards.editor.error = false;
    paint();
  }
}

function onInput(e) {
  const t = e.target;
  if (t.dataset.slider === "cups") {
    S.maxCups = Math.min(10, Math.max(0, Math.round(Number(t.value))));
    saveSettings({ maxCups: S.maxCups });
    const label = root.querySelector("[data-cups-label]");
    if (label) label.textContent = S.maxCups <= 0 ? "未設定" : `${S.maxCups} 杯`;
    t.style.setProperty("--pct", `${(S.maxCups / 10) * 100}%`);
  } else if (t.dataset.slider === "length") {
    S.raceLengthScale = snapRaceLength(Number(t.value));
    saveSettings({ raceLengthScale: S.raceLengthScale });
    const label = root.querySelector("[data-length-label]");
    if (label) label.textContent = formatRaceLength(S.raceLengthScale);
    t.style.setProperty("--pct", `${((S.raceLengthScale - 1) / 3) * 100}%`);
  } else if (t.dataset.field === "spin" && spin.editor) {
    spin.editor.draft = t.value;
    if (spin.editor.error) spin.editor.message = "";
    const len = t.parentElement.querySelector(".len");
    if (len) len.textContent = `${t.value.trim().length}/${SPINNER_LABEL_MAX}`;
    t.parentElement.classList.toggle("over", t.value.trim().length > SPINNER_LABEL_MAX);
  } else if (t.dataset.field === "card" && cards.editor) {
    cards.editor.draft = t.value;
    if (cards.editor.error) cards.editor.message = "";
    const len = t.parentElement.querySelector(".len");
    if (len) len.textContent = `${t.value.trim().length}/${CARD_TEXT_MAX}`;
    t.parentElement.classList.toggle("over", t.value.trim().length > CARD_TEXT_MAX);
  }
}

function toggleAnimal(id) {
  const i = S.selectedOrder.indexOf(id);
  if (i >= 0) S.selectedOrder.splice(i, 1);
  else if (S.selectedOrder.length < MAX_RACERS) S.selectedOrder.push(id);
  paint();
}

function pressKey(key) {
  if (key === "清除") { pass.draft = ""; paint(); return; }
  if (pass.hit) return;
  if (key === "送出") {
    const guess = pass.draft === "" ? null : Number(pass.draft);
    pass.draft = "";
    if (guess == null || Number.isNaN(guess)) pass.message = "請輸入數字";
    else playGuess(guess, "");
    paint();
    return;
  }
  if (pass.draft.length < 3) pass.draft += key;
  paint();
}

function playGuess(guess, prefix) {
  const outcome = passwordGuess(pass.range, pass.secret, guess);
  if (outcome.type === "invalid") pass.message = `請猜 ${rangeMin(pass.range)} ~ ${rangeMax(pass.range)} 之間`;
  else if (outcome.type === "low" || outcome.type === "high") {
    pass.range = outcome.range;
    const word = outcome.type === "low" ? "太小了" : "太大了";
    const extra = rangeRemaining(outcome.range) === 1 ? "・只剩一個！" : "";
    pass.message = `${prefix}${guess} ${word}${extra}`;
  } else {
    pass.hit = true;
    pass.range = { low: guess, high: guess, lowOpen: false, highOpen: false };
    pass.message = passwordHitMessage(prefix, S.showPenalty, S.maxCups);
  }
}

function randomTurn() {
  if (pass.hit) return;
  const g = randomGuess(pass.range);
  if (g == null) return;
  const prefix = rangeRemaining(pass.range) === 1 ? `只剩 ${g}・` : "隨機・";
  pass.draft = "";
  playGuess(g, prefix);
  paint();
}

function startSpin() {
  const items = sanitizeSpinnerSegments(S.spinnerSegments);
  if (items.length < SPINNER_SEGMENTS_MIN || spin.spinning) return;
  const n = items.length;
  const index = Math.floor(Math.random() * n);
  const slice = 360 / n;
  const current = spin.rotation;
  const turns = 5 + Math.floor(Math.random() * 3);
  const mid = (index + 0.5) * slice;
  const already = ((current % 360) + 360) % 360;
  const needed = (360 - mid - already + 360) % 360;
  spin.from = current;
  spin.dest = current + turns * 360 + needed;
  spin.landIndex = index;
  spin.toast = spin.toast.dismiss();
  spin.spinning = true;
  spin.tweening = false;
  spin.result = null;
  spin.winnerIndex = null;
  clearTimeout(spin.toastTimer);
  paint();
}

function openSpinEditor() {
  spin.editing = true;
  spin.editor = {
    list: sanitizeSpinnerSegments(S.spinnerSegments).slice(),
    draft: "",
    editIndex: -1,
    message: "",
    error: false,
    highlight: -1,
  };
  paint();
}
function spinRow(i) {
  const ed = spin.editor;
  if (ed.editIndex === i) { ed.editIndex = -1; ed.draft = ""; ed.message = ""; }
  else {
    ed.editIndex = i;
    ed.draft = ed.list[i];
    ed.highlight = -1;
    ed.message = `修改第 ${i + 1} 項，改好按「儲存」`;
    ed.error = false;
  }
  paint();
}
function spinSubmit() {
  const ed = spin.editor;
  const r = ed.editIndex >= 0
    ? ItemEdits.rename(ed.list, ed.editIndex, ed.draft, SPINNER_LABEL_MAX)
    : ItemEdits.add(ed.list, ed.draft, SPINNER_SEGMENTS_MAX, SPINNER_LABEL_MAX);
  if (!r.ok) { ed.message = r.message; ed.error = true; }
  else {
    const was = ed.editIndex >= 0;
    ed.list = r.items;
    ed.highlight = r.index;
    ed.editIndex = -1;
    ed.draft = "";
    ed.error = false;
    ed.message = was ? `已儲存第 ${r.index + 1} 項` : `已新增第 ${r.index + 1} 項「${r.items[r.index]}」`;
  }
  paint();
}
function spinDelete() {
  const ed = spin.editor;
  const name = ed.list[ed.editIndex];
  const r = ItemEdits.remove(ed.list, ed.editIndex, SPINNER_SEGMENTS_MIN);
  if (!r.ok) { ed.message = r.message; ed.error = true; }
  else {
    ed.list = r.items;
    ed.editIndex = -1;
    ed.draft = "";
    ed.highlight = -1;
    ed.error = false;
    ed.message = `已刪除「${name}」`;
  }
  paint();
}

function flipCard() {
  const deal = cards.deal;
  if (!deal || deal.isEmpty || deal.animating) return;
  if (!deal.faceUp && !cards.flip) {
    if (deal.requestFlipUp() === "flipUp") {
      cards.flip = true;
      const node = root.querySelector(".playing-card");
      if (node) node.classList.add("up");
      const button = root.querySelector('[data-act="card-flip"].box');
      if (button) button.disabled = true;
      return;
    }
  }
  const adv = deal.requestAdvance();
  if (adv === "flipDownThenAdvance" || adv === "flipDownThenReshuffle") {
    cards.flip = false;
    const node = root.querySelector(".playing-card");
    if (node) node.classList.remove("up");
    return;
  }
  if (adv === "immediateReshuffle") {
    deal.replaceDeck(shuffleDeck(S.customCards, S.disabledCardIds, S.removedCardIds));
    cards.flip = false;
    paint();
  } else if (adv === "immediateAdvance") paint();
}

function closeCardSettings() {
  cards.settings = false;
  const deal = cards.deal;
  const adv = deal.requestReshuffle();
  if (adv === "flipDownThenReshuffle") {
    cards.flip = false;
    paint();
    return;
  }
  if (adv === "immediateReshuffle") {
    deal.replaceDeck(shuffleDeck(S.customCards, S.disabledCardIds, S.removedCardIds));
    cards.flip = false;
  }
  paint();
}

function deckState() {
  return { custom: S.customCards.slice(), disabled: S.disabledCardIds.slice(), removed: S.removedCardIds.slice() };
}
function applyDeckState(next) {
  S.customCards = next.custom;
  S.disabledCardIds = next.disabled;
  S.removedCardIds = next.removed;
  saveSettings({ customCards: S.customCards, disabledCardIds: S.disabledCardIds, removedCardIds: S.removedCardIds });
}
function cardById(id) {
  return allPartyCards(S.customCards, S.removedCardIds).find((c) => c.id === id) || null;
}
function toggleCard(id) {
  if (S.disabledCardIds.includes(id)) S.disabledCardIds = S.disabledCardIds.filter((x) => x !== id);
  else S.disabledCardIds = S.disabledCardIds.concat(id);
  saveSettings({ disabledCardIds: S.disabledCardIds });
  paint();
}
function toggleCat(cat) {
  const list = allPartyCards(S.customCards, S.removedCardIds);
  const before = CardDeckEdits.triState(list, S.disabledCardIds, cat);
  S.disabledCardIds = CardDeckEdits.toggleCategory(list, S.disabledCardIds, cat);
  saveSettings({ disabledCardIds: S.disabledCardIds });
  if (before === "none" && cat) cards.editor.highlight = "";
  paint();
}
function startCardEdit(text) {
  const ed = cards.editor;
  if (ed.editIndex >= 0 && S.customCards[ed.editIndex] === text) {
    ed.editIndex = -1; ed.draft = ""; ed.message = "";
  } else {
    ed.editIndex = S.customCards.indexOf(text);
    ed.draft = text;
    ed.highlight = "";
    ed.message = "修改這張自訂卡，改好按「儲存」";
    ed.error = false;
  }
  paint();
}
function deleteCardById(id) {
  const card = cardById(id);
  if (!card) return;
  const [next, deletion] = CardDeckEdits.delete(deckState(), card);
  if (cards.editor.editIndex >= 0 && card.custom && S.customCards[cards.editor.editIndex] === card.text) {
    cards.editor.editIndex = -1;
    cards.editor.draft = "";
  }
  applyDeckState(next);
  cards.editor.undo = deletion;
  cards.editor.highlight = "";
  cards.editor.message = "";
  paint();
}
function undoCard() {
  const d = cards.editor.undo;
  if (!d) return;
  applyDeckState(CardDeckEdits.undo(deckState(), d));
  cards.editor.undo = null;
  if (d.card.custom) cards.editor.highlight = d.card.text;
  cards.editor.message = `已復原「${d.card.text}」`;
  cards.editor.error = false;
  paint();
}
function cardSubmit() {
  const ed = cards.editor;
  const r = ed.editIndex >= 0
    ? ItemEdits.rename(S.customCards, ed.editIndex, ed.draft, CARD_TEXT_MAX)
    : ItemEdits.add(S.customCards, ed.draft, CARD_CUSTOM_MAX, CARD_TEXT_MAX);
  if (!r.ok) { ed.message = r.message; ed.error = true; paint(); return; }
  const text = r.items[r.index];
  if (ed.editIndex >= 0) {
    const oldId = `c:${S.customCards[ed.editIndex]}`;
    if (S.disabledCardIds.includes(oldId)) {
      S.disabledCardIds = S.disabledCardIds.filter((id) => id !== oldId).concat(`c:${text}`);
    }
    ed.message = "已儲存";
  } else ed.message = `已新增「${text}」到自訂`;
  S.customCards = r.items;
  saveSettings({ customCards: S.customCards, disabledCardIds: S.disabledCardIds });
  ed.editIndex = -1;
  ed.draft = "";
  ed.error = false;
  ed.highlight = text;
  paint();
}

function onKey(e) {
  if (e.key === "Enter" && e.target.dataset.enter) {
    e.preventDefault();
    const fake = document.createElement("button");
    fake.dataset.act = e.target.dataset.enter;
    onClick({ target: fake });
  }
}

export function startApp(mount) {
  root = mount;
  history.replaceState({ screen: "home" }, "");
  window.addEventListener("popstate", (e) => {
    const screen = e.state?.screen || "home";
    if (S.screen === "race" && raceUi.phase !== "left" && screen !== "race") {
      raceUi.paused = true;
      history.pushState({ screen: "race" }, "");
      paint();
      return;
    }
    while (nav.length > 1 && nav[nav.length - 1] !== screen) nav.pop();
    if (nav[nav.length - 1] !== screen) nav.push(screen);
    S.screen = screen;
    paint();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && S.screen === "race" && raceUi.phase !== "left") {
      raceUi.paused = true;
      paint();
    }
  });
  if (window.visualViewport) {
    const vv = window.visualViewport;
    let baseH = vv.height;
    let baseW = vv.width;
    const syncKb = () => {
      // 寬度改變（轉向）時重設基準高度；高度明顯變小就當作鍵盤彈出
      if (Math.abs(vv.width - baseW) > 40) { baseW = vv.width; baseH = vv.height; }
      if (vv.height > baseH) baseH = vv.height;
      const typing = document.activeElement && document.activeElement.tagName === "INPUT" && document.activeElement.type !== "range";
      const kb = vv.height < 280 || (typing && vv.height < baseH * 0.85);
      document.body.classList.toggle("kb", kb);
      // 直向編輯時把 App 高度縮到鍵盤以上的可見區，輸入框和按鈕不會被蓋住
      document.documentElement.style.setProperty("--app-h", kb ? `${Math.round(vv.height)}px` : "");
      if (kb) window.scrollTo(0, 0);
    };
    vv.addEventListener("resize", syncKb);
    vv.addEventListener("scroll", () => { if (document.body.classList.contains("kb")) window.scrollTo(0, 0); });
    document.addEventListener("focusin", syncKb);
    document.addEventListener("focusout", () => setTimeout(syncKb, 50));
  }
  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("keydown", onKey);
  paint();
}
