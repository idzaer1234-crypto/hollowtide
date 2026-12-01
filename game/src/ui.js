// The DOM around the canvas: title, pause, win and loss screens, the shard pips, the tide meter, the
// buoyancy readout, the hotbar and the short messages that slide in under the crosshair.
import { HOTBAR } from './config.js';

function el(id) {
  return document.getElementById(id);
}

const SHARD_SLOTS = 6;

export function createUI() {
  const refs = {
    screens: {
      title: el('screen-title'),
      won: el('screen-won'),
      lost: el('screen-lost'),
      paused: el('screen-paused'),
    },
    hud: el('hud'),
    pips: el('shards'),
    tideFill: el('tide-fill'),
    tideText: el('tide-text'),
    floatValue: el('float-value'),
    hotbar: el('hotbar'),
    toasts: el('toasts'),
    danger: el('danger'),
    winStats: el('win-stats'),
    loseStats: el('lose-stats'),
    winRecord: el('win-record'),
  };

  const pipNodes = [];
  for (let i = 0; i < SHARD_SLOTS; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'pip';
    refs.pips.appendChild(pip);
    pipNodes.push(pip);
  }

  const slotNodes = HOTBAR.map((entry, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = `<span class="slot-key">${entry.key}</span><span class="slot-swatch swatch-${index}"></span><span class="slot-name">${entry.label}</span><span class="slot-count">0</span>`;
    refs.hotbar.appendChild(slot);
    return { node: slot, count: slot.querySelector('.slot-count') };
  });

  let lastToastKey = '';
  let lastScreen = 'init';

  function text(id, value) {
    const node = el(id);
    if (node) node.textContent = value;
  }

  return {
    showScreen(name) {
      if (lastScreen === name) return;
      lastScreen = name;
      for (const [key, node] of Object.entries(refs.screens)) node.classList.toggle('show', key === name);
      const playing = name === null;
      refs.hud.classList.toggle('hidden', !playing);
      document.body.classList.toggle('in-play', playing);
    },
    fillWin(stats, best) {
      refs.winStats.innerHTML = `<span>${stats.shards} shards</span><span>${Math.floor(stats.time / 60)}:${String(Math.floor(stats.time % 60)).padStart(2, '0')}</span><span>${stats.mined} blocks mined</span><span>${stats.placed} placed</span>`;
      refs.winRecord.textContent = best ? `Fastest escape: ${Math.floor(best / 60)}:${String(Math.floor(best % 60)).padStart(2, '0')}` : 'First escape.';
    },
    fillLose(stats) {
      refs.loseStats.innerHTML = `<span>${stats.shards} / ${SHARD_SLOTS} shards</span><span>${Math.floor(stats.time / 60)}:${String(Math.floor(stats.time % 60)).padStart(2, '0')}</span><span>${stats.mined} blocks mined</span><span>${stats.placed} placed</span>`;
    },
    update(game) {
      const collected = game.shards;
      for (let i = 0; i < pipNodes.length; i += 1) pipNodes[i].classList.toggle('lit', i < collected);
      text('shard-count', `${collected}`);
      const margin = game.margin();
      const near = Math.max(0, Math.min(1, 1 - margin / 16));
      refs.tideFill.style.width = `${Math.round(near * 100)}%`;
      refs.tideFill.classList.toggle('hot', margin < 6);
      refs.tideFill.classList.toggle('warm', margin >= 6 && margin < 12);
      const meters = Math.max(-1, margin);
      refs.tideText.textContent = margin > 0.05 ? `${meters.toFixed(1)} m below you` : 'at your feet';
      refs.floatValue.textContent = `${game.lift >= 0 ? '+' : ''}${game.lift.toFixed(1)} m`;
      refs.danger.style.opacity = String(Math.round(game.danger * 100) / 130);
      slotNodes.forEach((slot, index) => {
        slot.count.textContent = String(game.inventory[index]);
        slot.node.classList.toggle('selected', index === game.slot);
        slot.node.classList.toggle('empty', game.inventory[index] <= 0);
      });
      const key = game.toasts.map((t) => t.text).join('|');
      if (key !== lastToastKey) {
        lastToastKey = key;
        refs.toasts.innerHTML = '';
        for (const toast of game.toasts) {
          const node = document.createElement('div');
          node.className = `toast toast-${toast.kind}`;
          node.textContent = toast.text;
          refs.toasts.appendChild(node);
        }
      }
    },
  };
}

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]