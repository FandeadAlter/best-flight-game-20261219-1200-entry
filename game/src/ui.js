// Screens over the live scene: hangar (sorties / refits / achievements / log),
// briefing, debrief, pause and help. Each draw returns its clickable buttons.
import { SORTIES, REFITS, ACHIEVEMENTS, GAME_TITLE, GAME_SUBTITLE } from './config.js';
import { roundRect } from './render.js';

function button(list, id, x, y, w, h, label, opts = {}) {
  list.push({ id, x, y, w, h, ...opts });
  return { x, y, w, h, label, ...opts };
}
function drawButton(ctx, b, active) {
  ctx.fillStyle = b.disabled ? 'rgba(70,78,88,0.85)' : active ? '#e8762c' : 'rgba(24,34,46,0.92)';
  roundRect(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
  ctx.strokeStyle = active ? '#ffd98a' : 'rgba(255,200,130,0.4)';
  ctx.lineWidth = active ? 2 : 1; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `800 ${b.fontSize || 14}px system-ui, sans-serif`;
  ctx.fillStyle = b.disabled ? '#9aa4ae' : '#fff4e0';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 5);
}

export function drawHangar(ctx, W, H, career, tab, selectedSortie) {
  const buttons = [];
  // Dim the scene behind.
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, 'rgba(8,16,26,0.88)');
  grad.addColorStop(0.62, 'rgba(8,16,26,0.78)');
  grad.addColorStop(1, 'rgba(8,16,26,0.45)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Title block.
  ctx.textAlign = 'left';
  ctx.font = '900 35px system-ui, sans-serif';
  ctx.fillStyle = '#ffb62e';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 8;
  ctx.fillText(GAME_TITLE, 34, 58);
  ctx.shadowBlur = 0;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = '#dcebf4';
  ctx.fillText(GAME_SUBTITLE, 36, 84);
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(220,235,244,0.88)';
  wrapText(ctx, 'Fly the mail between twelve island strips: thread the gold rings, mind fuel and weather, call divert-or-push when the storm sits on your route, and land gentle. Earn credits, refit the plane, fill the logbook.', 36, 110, 330, 19);

  // Career stats chips.
  const stats = [
    [`${career.credits.toLocaleString('en-US')} cr`, 'credits'],
    [`${career.completed.length}/12`, 'sorties done'],
    [`${career.refits.length}/8`, 'refits fitted'],
    [`${career.achievements.length}/12`, 'achievements'],
  ];
  stats.forEach(([v, l], i) => {
    const x = 36 + (i % 2) * 168, y = 196 + Math.floor(i / 2) * 62;
    ctx.fillStyle = 'rgba(16,28,40,0.9)';
    roundRect(ctx, x, y, 156, 52, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,180,90,0.45)'; ctx.stroke();
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9bb';
    ctx.fillText(v, x + 14, y + 24);
    ctx.font = '600 11.5px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(210,228,240,0.85)';
    ctx.fillText(l, x + 14, y + 42);
  });
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(210,228,240,0.8)';
  ctx.fillText('WASD / arrows fly · Shift/Ctrl throttle · F flaps · G gear', 36, H - 52);
  ctx.fillText('C cockpit · Space drop · P pause · M mute · mouse steers held', 36, H - 32);
  const reset = button(buttons, 'reset', 36, H - 24, 0, 0, '');
  buttons.pop();
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(180,200,215,0.55)';
  ctx.fillText('R = reset career', W - 120, H - 12);

  // Right panel with tabs.
  const px = 404, pw = W - px - 26, py = 22, ph = H - 44;
  ctx.fillStyle = 'rgba(10,18,28,0.92)';
  roundRect(ctx, px, py, pw, ph, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,90,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
  const tabs = [['sorties', '12 SORTIES'], ['refits', '8 REFITS'], ['achievements', 'ACHIEVEMENTS'], ['log', 'FLIGHT LOG']];
  tabs.forEach(([id, label], i) => {
    const b = button(buttons, 'tab:' + id, px + 16 + i * ((pw - 32) / 4), py + 14, (pw - 32) / 4 - 8, 34, label, { fontSize: 13 });
    drawButton(ctx, b, tab === id);
  });
  const bodyY = py + 62;
  if (tab === 'sorties') drawSortieList(ctx, buttons, px, bodyY, pw, career, selectedSortie);
  else if (tab === 'refits') drawRefitList(ctx, buttons, px, bodyY, pw, career);
  else if (tab === 'achievements') drawAchievementList(ctx, px, bodyY, pw, career);
  else drawLogList(ctx, px, bodyY, pw, career);
  return buttons;
}

function drawSortieList(ctx, buttons, px, y, pw, career, selected) {
  const colW = (pw - 44) / 2;
  SORTIES.forEach((s, i) => {
    const x = px + 16 + (i % 2) * (colW + 12);
    const yy = y + Math.floor(i / 2) * 58;
    const locked = s.id > career.unlocked;
    const done = career.completed.includes(s.id);
    const b = button(buttons, 'sortie:' + s.id, x, yy, colW, 52, '', { disabled: locked });
    ctx.fillStyle = locked ? 'rgba(40,48,58,0.7)' : selected === s.id ? 'rgba(232,118,44,0.28)' : 'rgba(24,38,54,0.9)';
    roundRect(ctx, x, yy, colW, 52, 10); ctx.fill();
    ctx.strokeStyle = selected === s.id ? '#ffb62e' : 'rgba(255,200,130,0.3)';
    ctx.lineWidth = selected === s.id ? 2 : 1; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = '800 13.5px system-ui, sans-serif';
    ctx.fillStyle = locked ? '#8a94a0' : '#ffe9bb';
    ctx.fillText(`${s.id}. ${s.from} → ${s.to}`, x + 12, yy + 20);
    ctx.font = '600 11.5px system-ui, sans-serif';
    ctx.fillStyle = locked ? '#77828e' : 'rgba(220,235,244,0.88)';
    ctx.fillText(locked ? 'Locked — finish the previous sortie' : `${s.cargo} · ${s.rings + 1} rings · ${s.weather}`, x + 12, yy + 38);
    ctx.textAlign = 'right';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillStyle = done ? '#35e065' : '#ffb62e';
    ctx.fillText(done ? '✓ DONE' : `${s.pay} cr`, x + colW - 12, yy + 20);
  });
  const fly = button(buttons, 'fly', px + pw - 236, y + 6 * 58 + 2, 220, 40, `✈ FLY SORTIE ${selected}`, { fontSize: 16 });
  drawButton(ctx, fly, true);
  ctx.textAlign = 'left';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(210,228,240,0.75)';
  ctx.fillText('Click a sortie, then FLY (or press Enter).', px + 16, y + 6 * 58 + 28);
}

function drawRefitList(ctx, buttons, px, y, pw, career) {
  const colW = (pw - 44) / 2;
  REFITS.forEach((r, i) => {
    const x = px + 16 + (i % 2) * (colW + 12);
    const yy = y + Math.floor(i / 2) * 74;
    const owned = career.refits.includes(r.id);
    const afford = career.credits >= r.cost;
    const b = button(buttons, 'refit:' + r.id, x, yy, colW, 66, '', { disabled: owned || !afford });
    ctx.fillStyle = owned ? 'rgba(38,90,58,0.55)' : 'rgba(24,38,54,0.9)';
    roundRect(ctx, x, yy, colW, 66, 10); ctx.fill();
    ctx.strokeStyle = owned ? '#35e065' : 'rgba(255,200,130,0.3)'; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9bb';
    ctx.fillText(r.name, x + 12, yy + 22);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220,235,244,0.88)';
    ctx.fillText(r.desc, x + 12, yy + 42);
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillStyle = owned ? '#35e065' : afford ? '#ffb62e' : '#8a94a0';
    ctx.fillText(owned ? '✓ FITTED' : `Fit for ${r.cost} cr`, x + 12, yy + 59);
  });
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(210,228,240,0.8)';
  ctx.textAlign = 'left';
  ctx.fillText(`Credits: ${career.credits.toLocaleString('en-US')} — refits are permanent and stack.`, px + 16, y + 4 * 74 + 16);
}

function drawAchievementList(ctx, px, y, pw, career) {
  const colW = (pw - 44) / 2;
  ACHIEVEMENTS.forEach((a, i) => {
    const x = px + 16 + (i % 2) * (colW + 12);
    const yy = y + Math.floor(i / 2) * 56;
    const got = career.achievements.includes(a.id);
    ctx.fillStyle = got ? 'rgba(120,84,20,0.5)' : 'rgba(24,38,54,0.75)';
    roundRect(ctx, x, yy, colW, 50, 10); ctx.fill();
    ctx.strokeStyle = got ? '#ffb62e' : 'rgba(160,180,200,0.25)'; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = '800 13.5px system-ui, sans-serif';
    ctx.fillStyle = got ? '#ffd98a' : '#9fb2c2';
    ctx.fillText(`${got ? '🏆' : '○'} ${a.name}`, x + 12, yy + 20);
    ctx.font = '600 11.5px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220,235,244,0.82)';
    ctx.fillText(a.desc, x + 12, yy + 38);
  });
}

function drawLogList(ctx, px, y, pw, career) {
  ctx.textAlign = 'left';
  if (!career.log.length) {
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220,235,244,0.85)';
    ctx.fillText('No flights logged yet. The Banda Sea is waiting, captain.', px + 20, y + 30);
    return;
  }
  career.log.slice(0, 7).forEach((entry, i) => {
    const yy = y + i * 50;
    ctx.fillStyle = 'rgba(24,38,54,0.85)';
    roundRect(ctx, px + 16, yy, pw - 32, 44, 9); ctx.fill();
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9bb';
    ctx.fillText(`#${entry.sortie} ${entry.route}`, px + 30, yy + 19);
    ctx.font = '600 11.5px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220,235,244,0.85)';
    ctx.fillText(`${entry.cargo} — ${entry.result}`, px + 30, yy + 36);
    ctx.textAlign = 'right';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillStyle = entry.pay > 0 ? '#35e065' : '#ff7060';
    ctx.fillText(entry.pay > 0 ? `+${entry.pay} cr` : 'no pay', px + pw - 30, yy + 19);
    ctx.textAlign = 'left';
  });
}

export function drawBriefing(ctx, W, H, sortie, career) {
  const buttons = [];
  const w = 620, h = 300, x = W / 2 - w / 2, y = H / 2 - h / 2 - 30;
  ctx.fillStyle = 'rgba(8,16,26,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(12,22,34,0.96)';
  roundRect(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#ffb62e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillStyle = '#ffb62e';
  ctx.fillText(`SORTIE ${sortie.id} — ${sortie.from.toUpperCase()} → ${sortie.to.toUpperCase()}`, W / 2, y + 46);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9bb';
  ctx.fillText(`Cargo: ${sortie.cargo}`, W / 2, y + 76);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#e4eff6';
  wrapTextCentered(ctx, sortie.brief, W / 2, y + 108, w - 90, 21);
  const facts = [
    `${sortie.rings + 1} gold rings`, `weather: ${sortie.weather}`, `pay ${sortie.pay} cr + bonuses`,
    career.refits.length ? `${career.refits.length} refits fitted` : 'stock plane',
  ];
  ctx.font = '700 13.5px system-ui, sans-serif';
  ctx.fillStyle = '#9fd4e8';
  ctx.fillText(facts.join('   ·   '), W / 2, y + 178);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(220,235,244,0.85)';
  ctx.fillText('WASD/arrows fly · Shift/Ctrl throttle · F flaps · G gear · C cockpit', W / 2, y + 204);
  ctx.fillText('Land slow, aligned and gentle on the destination strip.', W / 2, y + 226);
  const go = button(buttons, 'go', W / 2 - 150, y + h - 58, 300, 44, '✈ TAKE OFF (Enter)', { fontSize: 17 });
  drawButton(ctx, go, true);
  return buttons;
}

export function drawDebrief(ctx, W, H, flight, score, earned, career) {
  const buttons = [];
  ctx.fillStyle = 'rgba(8,16,26,0.5)';
  ctx.fillRect(0, 0, W, H);
  const w = 600, lines = score.lines.length;
  const h = 196 + lines * 26 + (earned.length ? 44 : 0);
  const x = W / 2 - w / 2, y = Math.max(14, H / 2 - h / 2 - 26);
  ctx.fillStyle = 'rgba(12,22,34,0.96)';
  roundRect(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = score.delivered ? '#35e065' : '#ff5040'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.fillStyle = score.delivered ? '#7be495' : '#ff8a7a';
  ctx.fillText(score.delivered ? `DELIVERED TO ${flight.sortie.to.toUpperCase()}` : 'DELIVERY FAILED', W / 2, y + 44);
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillStyle = '#e4eff6';
  ctx.fillText(score.delivered
    ? `${flight.landed.grade} landing at ${flight.landed.sinkFpm} ft/min · ${flight.ringsTaken}/${flight.route.rings.length} rings · damage ${Math.round(flight.damage)}%`
    : flight.crashed.reason, W / 2, y + 70);
  let ly = y + 104;
  ctx.font = '600 14.5px system-ui, sans-serif';
  for (const [label, amount] of score.lines) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dcebf4';
    ctx.fillText(label, x + 44, ly);
    ctx.textAlign = 'right';
    ctx.fillStyle = amount >= 0 ? '#7be495' : '#ff8a7a';
    ctx.font = '800 14.5px ui-monospace, monospace';
    ctx.fillText(`${amount >= 0 ? '+' : ''}${amount} cr`, x + w - 44, ly);
    ctx.font = '600 14.5px system-ui, sans-serif';
    ly += 26;
  }
  ctx.strokeStyle = 'rgba(255,200,130,0.4)';
  ctx.beginPath(); ctx.moveTo(x + 40, ly - 16); ctx.lineTo(x + w - 40, ly - 16); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9bb';
  ctx.fillText('TOTAL', x + 44, ly + 8);
  ctx.textAlign = 'right';
  ctx.fillText(`${score.total} cr · balance ${career.credits.toLocaleString('en-US')} cr`, x + w - 44, ly + 8);
  ly += 34;
  if (earned.length) {
    ctx.textAlign = 'center';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(`🏆 ${earned.map((a) => a.name).join(' · ')}`, W / 2, ly + 6);
    ly += 40;
  }
  const nextId = Math.min(12, flight.sortie.id + 1);
  const b1 = button(buttons, 'next', x + 36, y + h - 58, 250, 42, score.delivered && flight.sortie.id < 12 ? `NEXT: SORTIE ${nextId} →` : 'FLY AGAIN', { fontSize: 15 });
  drawButton(ctx, b1, true);
  const b2 = button(buttons, 'hangar', x + w - 286, y + h - 58, 250, 42, 'HANGAR / REFITS', { fontSize: 15 });
  drawButton(ctx, b2, false);
  return buttons;
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = 'rgba(8,16,26,0.66)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9bb';
  ctx.fillText('PAUSED', W / 2, H / 2 - 60);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = '#dcebf4';
  const lines = [
    'WASD / arrows — pitch & bank        Shift / Ctrl — throttle',
    'F — flaps    G — gear    C — cockpit/chase    Space — airdrop',
    'Mouse held — steer toward pointer    P — resume    M — mute',
    'Thread gold rings, watch fuel & damage, land slow and aligned.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 - 16 + i * 28));
}

export function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lineH; }
    line += word + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}
export function wrapTextCentered(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line, cx, yy); line = ''; yy += lineH; }
    line += word + ' ';
  }
  if (line) ctx.fillText(line, cx, yy);
  return yy;
}
