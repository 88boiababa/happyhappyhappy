import { TRACK_LANE_COUNT, raceMeters, trackPxFor, WHEEL_COLORS } from "./logic.js";
import { runStyle } from "./race-engine.js";

const INK = "#18181B";
const KEYS = ["turtle", "rabbit", "horse", "dog", "pig", "chicken", "giraffe", "crocodile", "elephant", "penguin", "panda", "parrot"];

export const sprites = { run: {}, idle: {}, bomb: null, beer: null, cards: null, ready: false };

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });
}

export function loadSprites(base = "assets") {
  const jobs = [];
  for (const k of KEYS) {
    jobs.push(loadImage(`${base}/animal_${k}_run.webp`).then((img) => { sprites.run[k] = img; }));
    jobs.push(loadImage(`${base}/animal_${k}_idle.webp`).then((img) => { sprites.idle[k] = img; }));
  }
  jobs.push(loadImage(`${base}/prop_bomb.webp`).then((img) => { sprites.bomb = img; }));
  jobs.push(loadImage(`${base}/prop_beer.webp`).then((img) => { sprites.beer = img; }));
  jobs.push(loadImage(`${base}/prop_cards.webp`).then((img) => { sprites.cards = img; }));
  return Promise.all(jobs).then(() => { sprites.ready = true; });
}

export function fitImage(ctx, img, x, y, w, h) {
  if (!img) return;
  const s = Math.min(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function sheetOf(artKey) {
  const img = sprites.run[artKey] || sprites.run.rabbit;
  if (!img) return null;
  return { img, frames: 4, cellW: img.width / 4, cellH: img.height };
}

export function drawRunner(ctx, o) {
  const sheet = sheetOf(o.artKey);
  if (!sheet) return;
  const st = runStyle(o.artKey);
  const drawH = o.drawH;
  const drawW = drawH * (sheet.cellW / sheet.cellH);
  const stride = o.stride;
  const pose = o.pose;
  const time = o.time;
  const restWeight = o.restWeight || 0;
  const footX = o.footX;
  const groundY = o.groundY;
  const s = stride - Math.floor(stride);
  const moving = pose !== "idle";
  const frame = !moving ? 1 : ((Math.floor(s * sheet.frames) % sheet.frames) + sheet.frames) % sheet.frames;
  const wave = Math.cos(2 * Math.PI * (s - 0.875));
  const breathe = Math.sin(time * 2.6);
  let bobAmt = pose === "idle" ? 0 : pose === "burst" ? st.bob * 1.35 : pose === "stumble" ? st.bob * 0.5 : st.bob;
  bobAmt *= 1 - restWeight;
  const lift = drawH * bobAmt * (wave * 0.5 + 0.5);
  const sq = moving ? st.squash * wave * (1 - restWeight) : 0.018 * breathe;
  const scaleY = 1 + sq;
  const scaleX = 1 - sq * 0.75;
  let lean = pose === "burst" ? 7 + 2 * wave : pose === "stumble" ? -9 + 7 * Math.sin(time * 17) : pose === "run" ? 2.5 + 1.2 * wave : 0;
  lean *= 1 - restWeight;
  const stretchX = pose === "burst" ? 1.05 : 1;
  const shadow = o.shadow !== false;
  const dust = o.dust !== false;

  if (shadow) {
    const sw = drawW * st.shadow * (1 - 0.22 * Math.min(1, Math.max(0, lift / (drawH * 0.06 + 0.001))));
    const sh = drawH * 0.075;
    ctx.fillStyle = "rgba(24,24,27,0.85)";
    ctx.beginPath();
    ctx.ellipse(footX + drawW * 0.02, groundY - sh * 0.15, sw / 2, sh / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (dust && moving && pose !== "stumble") drawDust(ctx, footX - drawW * 0.4, groundY, drawH, stride, pose === "burst");
  if (pose === "burst") {
    const x0 = footX - drawW * 0.55;
    ctx.strokeStyle = INK;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const y = groundY - drawH * (0.3 + i * 0.17);
      const len = drawH * (0.3 - i * 0.05) * (0.8 + 0.2 * Math.sin(time * 20 + i));
      ctx.lineWidth = drawH * 0.028;
      ctx.beginPath();
      ctx.moveTo(x0 - len, y);
      ctx.lineTo(x0 - drawH * 0.05, y);
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(0, -lift);
  ctx.translate(footX, groundY);
  ctx.rotate((lean * Math.PI) / 180);
  ctx.scale(scaleX * stretchX, scaleY);
  ctx.translate(-footX, -groundY);
  ctx.drawImage(sheet.img, frame * sheet.cellW, 0, sheet.cellW, sheet.cellH, footX - drawW / 2, groundY - drawH, drawW, drawH);
  ctx.restore();
  if (pose === "stumble") {
    const hx = footX + drawW * 0.25;
    const hy = groundY - drawH * 1.02;
    const k = drawH * 0.09;
    ctx.strokeStyle = INK;
    ctx.lineWidth = drawH * 0.03;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + k * 0.4, hy - k);
    ctx.moveTo(hx + k * 0.8, hy + k * 0.2);
    ctx.lineTo(hx + k * 1.6, hy - k * 0.6);
    ctx.stroke();
  }
}

function drawDust(ctx, backX, groundY, h, stride, burst) {
  const count = burst ? 3 : 2;
  for (let c = 0; c < count; c++) {
    const contact = c * (1 / count);
    let age = stride - contact;
    age -= Math.floor(age);
    if (age > 0.6) continue;
    const a = age / 0.6;
    const r = h * (0.045 + 0.06 * a) * (burst ? 1.15 : 1);
    const x = backX - h * 0.35 * a - c * h * 0.05;
    const y = groundY - r * 0.7 - h * 0.05 * a;
    const alpha = Math.min(1, Math.max(0, 1 - a));
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.strokeStyle = `rgba(24,24,27,${alpha})`;
    ctx.lineWidth = h * 0.018;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = h * 0.016;
    ctx.beginPath();
    ctx.arc(x + r * 0.9, y + r * 0.2, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function wrap(x, period) {
  return ((x % period) + period) % period;
}

function buildTrackLayout(width, height, lengthScale) {
  const n = TRACK_LANE_COUNT;
  const top = height * 0.245;
  const bottom = height * 0.885;
  const laneH = (bottom - top) / n;
  const lanes = [];
  for (let i = 0; i < n; i++) {
    const b = bottom - laneH * i;
    const farness = i / (n - 1);
    lanes.push({
      top: b - laneH,
      bottom: b,
      mid: b - laneH / 2,
      height: laneH,
      farness,
      scale: 1 - 0.1 * farness,
    });
  }
  return {
    top,
    bottom,
    lanes,
    trackPx: trackPxFor(width, lengthScale),
    anchor: width * 0.45,
    fenceTop: height * 0.17,
  };
}

function screenX(progress, cam, layout) {
  return layout.anchor + (progress - cam) * layout.trackPx;
}

const FLAG_COLORS = ["#23B27F", "#FFC21A", "#F2541B", "#9D5CE6"];

export function drawRaceWorld(ctx, { racers, cam, elapsed, racing, lengthScale, font, width, height }) {
  const w = width || ctx.canvas.width / (ctx.getTransform().a || 1);
  const h = height || ctx.canvas.height / (ctx.getTransform().d || 1);
  const layout = buildTrackLayout(w, h, lengthScale);
  const line = Math.max(2, h * 0.006);
  const lead = racers.reduce((m, r) => Math.max(m, r.progress), 0);
  cam = Math.max(cam, lead - (w * 0.86 - layout.anchor) / layout.trackPx);
  const meters = raceMeters(lengthScale);
  const camPx = cam * layout.trackPx;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();

  ctx.fillStyle = "#F5F5F2";
  ctx.fillRect(0, 0, w, layout.top);

  ctx.save();
  ctx.beginPath();
  ctx.rect(w * 0.26, 0, w * 0.64, layout.fenceTop);
  ctx.clip();
  const flagGap = w * 0.17;
  let fx = wrap(-camPx * 0.35, flagGap) - flagGap;
  let fi = Math.floor((camPx * 0.35) / flagGap);
  const poleTop = h * 0.045;
  while (fx < w + flagGap) {
    const c = FLAG_COLORS[((fi % 4) + 4) % 4];
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * 0.9;
    ctx.beginPath();
    ctx.moveTo(fx, poleTop);
    ctx.lineTo(fx, layout.fenceTop);
    ctx.stroke();
    const fw = h * 0.085;
    const fh = h * 0.06;
    const flap = Math.sin(elapsed * 6 + fi) * fh * 0.08;
    ctx.beginPath();
    ctx.moveTo(fx, poleTop);
    ctx.lineTo(fx + fw, poleTop + fh / 2 + flap);
    ctx.lineTo(fx, poleTop + fh);
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = line * 0.8;
    ctx.stroke();
    fx += flagGap;
    fi += 1;
  }
  ctx.restore();

  const fenceBottom = layout.top - h * 0.022;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, layout.fenceTop, w, fenceBottom - layout.fenceTop);
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.beginPath();
  ctx.moveTo(0, layout.fenceTop);
  ctx.lineTo(w, layout.fenceTop);
  ctx.stroke();
  const railY = layout.fenceTop + (fenceBottom - layout.fenceTop) * 0.45;
  ctx.lineWidth = line * 0.8;
  ctx.beginPath();
  ctx.moveTo(0, railY);
  ctx.lineTo(w, railY);
  ctx.stroke();
  const postGap = h * 0.11;
  let px = wrap(-camPx * 0.7, postGap) - postGap;
  ctx.lineWidth = line * 0.9;
  while (px < w + postGap) {
    ctx.beginPath();
    ctx.moveTo(px, layout.fenceTop);
    ctx.lineTo(px, fenceBottom);
    ctx.stroke();
    px += postGap;
  }
  ctx.fillStyle = INK;
  ctx.fillRect(0, fenceBottom, w, layout.top - fenceBottom);

  layout.lanes.forEach((lane, i) => {
    ctx.fillStyle = i % 2 === 0 ? "#F0562A" : "#FBE4C8";
    ctx.fillRect(0, lane.top, w, lane.height + 0.5);
  });
  const tickGap = h * 0.3;
  let tx = wrap(-camPx, tickGap) - tickGap;
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineCap = "round";
  ctx.lineWidth = line * 0.7;
  while (tx < w + tickGap) {
    for (const lane of layout.lanes) {
      const y = lane.bottom - lane.height * 0.12;
      ctx.beginPath();
      ctx.moveTo(tx, y);
      ctx.lineTo(tx + lane.height * 0.55, y);
      ctx.stroke();
    }
    tx += tickGap;
  }

  ctx.fillStyle = INK;
  ctx.fillRect(0, layout.bottom, w, line * 1.4);
  ctx.fillStyle = "#1FA36A";
  ctx.fillRect(0, layout.bottom + line * 1.4, w, h - layout.bottom);
  const tuftGap = h * 0.16;
  let gx = wrap(-camPx * 1.08, tuftGap) - tuftGap;
  let gi = Math.floor((camPx * 1.08) / tuftGap);
  ctx.strokeStyle = INK;
  ctx.lineWidth = line * 0.6;
  ctx.lineCap = "round";
  while (gx < w + tuftGap) {
    const gy = layout.bottom + (h - layout.bottom) * (0.45 + 0.25 * (((gi * 37) % 5) / 5));
    const k = h * 0.014;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - k * 0.6, gy - k);
    ctx.moveTo(gx + k * 0.5, gy);
    ctx.lineTo(gx + k * 0.5, gy - k * 1.2);
    ctx.moveTo(gx + k, gy);
    ctx.lineTo(gx + k * 1.6, gy - k);
    ctx.stroke();
    gx += tuftGap;
    gi += 1;
  }

  const laneOffset = Math.floor(Math.max(0, TRACK_LANE_COUNT - racers.length) / 2);
  const lanePick = Array(TRACK_LANE_COUNT).fill(-1);
  const order = racers.map((r, index) => {
    const laneIndex = Math.min(layout.lanes.length - 1, Math.max(0, laneOffset + index));
    lanePick[laneIndex] = r.pickNumber;
    return { r, laneIndex, lane: layout.lanes[laneIndex] };
  }).sort((a, b) => b.laneIndex - a.laneIndex);

  const startX = screenX(0, cam, layout);
  const finishX = screenX(1, cam, layout);
  if (startX > -80 && startX < w + 80) drawStartLine(ctx, startX, layout, lanePick, font);
  if (finishX > -80 && finishX < w + 80) drawFinishStrip(ctx, finishX, layout);
  drawDistanceMarkers(ctx, cam, layout, meters, font, h);

  for (const { r, lane } of order) {
    const stumbling = r.stumbleRemain > 0 && r.finishedAt == null;
    const bursting = r.burstRemain > 0 && r.finishedAt == null;
    let pose = "run";
    if (!racing && r.finishedAt == null) pose = "idle";
    else if (r.finishedAt != null && r.rest >= 1) pose = "idle";
    else if (bursting) pose = "burst";
    else if (stumbling) pose = "stumble";
    else if (!racing) pose = "idle";
    const sheet = sheetOf(r.animal.artKey);
    if (!sheet) continue;
    const st = runStyle(r.animal.artKey);
    const drawH = lane.height * 2.4 * lane.scale * st.scale;
    const drawW = drawH * (sheet.cellW / sheet.cellH);
    const rawNose = screenX(r.progress, cam, layout);
    const minNose = drawW * 0.55;
    const pinned = rawNose < minNose && r.finishedAt == null;
    const noseX = pinned ? minNose : rawNose;
    const footX = noseX - drawW * (st.nose - 0.5);
    const groundY = lane.bottom - lane.height * 0.2;
    if (footX + drawW < -20 || footX - drawW > w + 20) continue;
    drawRunner(ctx, {
      artKey: r.animal.artKey,
      footX,
      groundY,
      drawH,
      stride: r.stride,
      pose,
      time: elapsed + r.animal.id * 0.41,
      restWeight: r.rest,
    });
    if (pinned) {
      const behind = Math.trunc((lead - r.progress) * meters);
      const label = `◀ -${behind}m`;
      ctx.font = `900 10px ${font}`;
      const tw = ctx.measureText(label).width;
      const bx = 4;
      const by = groundY - drawH * 0.95;
      ctx.fillStyle = INK;
      ctx.fillRect(bx, by, tw + 8, 16);
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + 4, by + 8);
    }
  }
  ctx.restore();
}

function drawDistanceMarkers(ctx, cam, layout, meters, font, h) {
  const w = ctx.canvas.width / (ctx.getTransform().a || 1);
  let m = 50;
  ctx.font = `900 11px ${font}`;
  while (m < meters) {
    const x = screenX(m / meters, cam, layout);
    if (x > -60 && x < w + 60) {
      const dash = layout.lanes[0].height * 0.32;
      let y = layout.top;
      ctx.fillStyle = "#fff";
      while (y < layout.bottom) {
        ctx.fillRect(x - 2, y, 4, dash * 0.6);
        y += dash;
      }
      const left = meters - m;
      const label = `${m}m`;
      const tw = ctx.measureText(label).width;
      const bw = tw + 10;
      const bh = 16;
      const fenceBottom = layout.top - h * 0.022;
      const top = (layout.fenceTop + fenceBottom) / 2 - bh / 2;
      ctx.fillStyle = left <= 50 ? "#F2541B" : INK;
      ctx.fillRect(x - bw / 2, top, bw, bh);
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x - tw / 2, top + bh / 2);
    }
    m += 50;
  }
}

function drawStartLine(ctx, x, layout, lanePick, font) {
  const h = layout.bottom - layout.top;
  const screenH = ctx.canvas.height / (ctx.getTransform().d || 1);
  const bw = Math.max(5, screenH * 0.018);
  ctx.fillStyle = "#fff";
  ctx.fillRect(x - bw / 2, layout.top, bw, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - bw / 2, layout.top, bw, h);
  ctx.font = `900 12px ${font}`;
  ctx.textBaseline = "middle";
  layout.lanes.forEach((lane, i) => {
    const pick = lanePick[i];
    if (pick <= 0) return;
    const label = String(pick);
    const tw = ctx.measureText(label).width;
    const box = lane.height * 0.7;
    const left = x - bw - box * 0.4 - box;
    const top = lane.mid - box / 2;
    ctx.fillStyle = INK;
    ctx.fillRect(left, top, box, box);
    ctx.fillStyle = "#fff";
    ctx.fillText(label, left + (box - tw) / 2, lane.mid);
  });
}

function drawFinishStrip(ctx, x, layout) {
  const trackH = layout.bottom - layout.top;
  const laneH = trackH / TRACK_LANE_COUNT;
  const cell = laneH / 2;
  const cols = 2;
  const rows = Math.max(6, Math.floor(trackH / cell));
  const left = x - (cell * cols) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? INK : "#fff";
      ctx.fillRect(left + c * cell, layout.top + r * cell, cell + 0.5, cell + 0.5);
    }
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(left, layout.top, cell * cols, trackH);
}

export function drawMiniRace(ctx, w, h, t) {
  if (w < 8 || h < 8) return;
  const floorTop = h * 0.62;
  ctx.fillStyle = "#FFF8EC";
  ctx.fillRect(0, floorTop, w, h - floorTop);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  const rows = 3;
  for (let r = 0; r <= rows; r++) {
    const y = floorTop + ((h - floorTop) * r) / rows;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  const cols = 7;
  const scroll = (t * 0.9) % 1;
  for (let c = -1; c <= cols + 1; c++) {
    const xTop = (c - scroll) * w / cols;
    const xBot = xTop - w * 0.18;
    ctx.beginPath();
    ctx.moveTo(xTop, floorTop);
    ctx.lineTo(xBot, h);
    ctx.stroke();
  }
  const cell = (h - floorTop) / 3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      if ((r + c) % 2 === 0) {
        ctx.fillStyle = INK;
        ctx.fillRect(c * cell * 0.7, floorTop + r * cell, cell * 0.7, cell);
      }
    }
  }
  const hx = w * 0.06;
  const hy = h * 0.3;
  ctx.fillStyle = "#fff";
  ctx.fillRect(hx, hy, w * 0.22, h * 0.06);
  ctx.strokeStyle = INK;
  ctx.strokeRect(hx, hy, w * 0.22, h * 0.06);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx + w * 0.22, hy);
  ctx.lineTo(hx + w * 0.22, floorTop);
  ctx.stroke();
  const runners = [["turtle", 0.2], ["rabbit", 0.52], ["chicken", 0.83]];
  const baseH = h * 0.4;
  runners.forEach(([k, fx], i) => {
    const st = runStyle(k);
    drawRunner(ctx, {
      artKey: k,
      footX: w * fx,
      groundY: floorTop + (h - floorTop) * (0.55 + 0.12 * (i % 2)),
      drawH: baseH * st.scale,
      stride: t * 2.4 * st.cadence + i * 0.33,
      pose: "run",
      time: t,
    });
  });
}

export function drawComicWheel(ctx, w, h, rotation = 0) {
  const s = Math.min(w, h);
  const cx = w / 2;
  const cy = h / 2 + s * 0.04;
  const r = s * 0.44;
  const rim = r * 0.13;
  const ri = r - rim;
  const st = Math.max(2, s * 0.018);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 24; i++) {
    const a = (i * 15 * Math.PI) / 180;
    const rr = r - rim / 2;
    ctx.fillStyle = "#fff";
    ctx.fillRect(cx + Math.cos(a) * rr - rim * 0.15, cy + Math.sin(a) * rr - rim * 0.15, rim * 0.3, rim * 0.3);
  }
  const n = 12;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
    ctx.arc(cx, cy, ri, ((-90 + i * 30 + rotation) * Math.PI) / 180, ((-90 + (i + 1) * 30 + rotation) * Math.PI) / 180);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = st * 0.7;
  for (let i = 0; i < n; i++) {
    const a = ((-90 + i * 30 + rotation) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * ri, cy + Math.sin(a) * ri);
    ctx.stroke();
  }
  const hub = ri * 0.4;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(cx, cy, hub + st * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, cy, hub, 0, Math.PI * 2);
  ctx.fill();
  if (sprites.beer) {
    const bh = hub * 1.35;
    const bw = bh * sprites.beer.width / sprites.beer.height;
    ctx.drawImage(sprites.beer, cx - bw / 2, cy - bh / 2, bw, bh);
  }
  const pinR = s * 0.075;
  const pinCy = cy - r - pinR * 0.1;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ri + rim * 0.4);
  ctx.lineTo(cx - pinR * 0.9, pinCy + pinR * 0.35);
  ctx.arc(cx, pinCy, pinR, (160 * Math.PI) / 180, ((160 + 220) * Math.PI) / 180);
  ctx.closePath();
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = st;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, pinCy, pinR * 0.4, 0, Math.PI * 2);
  ctx.fill();
}

export function drawSpinnerWheel(ctx, size, rotation, count, winnerIndex, spinning, winnerGlow, font) {
  const cx = size / 2;
  const cy = size / 2;
  const outer = size / 2;
  const r = outer - outer * 0.11;
  const rim = r * 0.12;
  const rInner = r - rim;
  const n = Math.max(1, count);
  const sweep = 360 / n;
  const stroke = Math.max(2.5, outer * 0.022);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx + stroke * 1.6, cy + stroke * 1.6, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  const ticks = 28;
  for (let i = 0; i < ticks; i++) {
    const a = (i * 360 / ticks) * Math.PI / 180;
    const rr = r - rim / 2;
    const tx = cx + Math.cos(a) * rr;
    const ty = cy + Math.sin(a) * rr;
    const lit = !spinning || ((i + Math.floor(rotation / 18)) % 2 === 0);
    ctx.fillStyle = lit ? "#fff" : "#52525B";
    ctx.fillRect(tx - rim * 0.16, ty - rim * 0.16, rim * 0.32, rim * 0.32);
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-cx, -cy);
  for (let i = 0; i < n; i++) {
    const start = ((i * sweep - 90) * Math.PI) / 180;
    const end = (((i + 1) * sweep - 90) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
    ctx.arc(cx, cy, rInner, start, end);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = stroke * 0.8;
  for (let i = 0; i < n; i++) {
    const a = ((i * sweep - 90) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = stroke;
  ctx.stroke();
  if (winnerIndex != null && winnerGlow > 0) {
    const start = ((winnerIndex * sweep - 90 + rotation) * Math.PI) / 180;
    const end = start + (sweep * Math.PI) / 180;
    const g = Math.min(1, Math.max(0, winnerGlow));
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.fillStyle = `rgba(255,255,255,${0.18 + 0.32 * g})`;
    ctx.arc(cx, cy, rInner, start, end);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rInner, start, end);
    ctx.closePath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = stroke * (1.6 + 1.2 * g);
    ctx.stroke();
  }
  const numSize = Math.min(34, Math.max(13, (rInner * (n > 8 ? 0.2 : n > 5 ? 0.24 : 0.3)) / 2));
  ctx.font = `900 ${numSize}px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < n; i++) {
    const midA = ((i * sweep - 90 + sweep / 2 + rotation) * Math.PI) / 180;
    const tx = cx + Math.cos(midA) * rInner * 0.66;
    const ty = cy + Math.sin(midA) * rInner * 0.66;
    ctx.fillStyle = INK;
    ctx.fillText(String(i + 1), tx + 2, ty + 2);
    ctx.fillStyle = "#fff";
    ctx.fillText(String(i + 1), tx, ty);
  }
  const hub = rInner * 0.3;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(cx, cy, hub + stroke * 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, cy, hub, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `900 ${hub * 0.95}px ${font}`;
  ctx.fillText("轉", cx, cy + 1);
  const pinR = outer * 0.1;
  const pinCy = cy - r - pinR * 0.15;
  ctx.beginPath();
  ctx.moveTo(cx, cy - rInner + rim * 0.6);
  ctx.lineTo(cx - pinR * 0.9, pinCy + pinR * 0.35);
  ctx.arc(cx, pinCy, pinR, (160 * Math.PI) / 180, ((160 + 220) * Math.PI) / 180);
  ctx.closePath();
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = stroke;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, pinCy, pinR * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
}

export function resizeCanvas(canvas) {
  // 用版面尺寸（clientWidth/Height）而不是 getBoundingClientRect：
  // 直向手機上賽跑畫面整個轉 90 度，bounding rect 會把寬高對調。
  const rect = { width: canvas.clientWidth || 1, height: canvas.clientHeight || 1 };
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height };
}
