'use strict';

/* =========================================================================
   Config
   ========================================================================= */

const TAU = 2 * Math.PI;

const SPIN_CONFIG = {
    minTurns: 6,            // full revolutions per spin: 6..(6+extraTurns)
    extraTurns: 5,
    minDurationMs: 4000,    // spin length: 4..6 s, frame-rate independent
    extraDurationMs: 2000,
    edgeMarginFrac: 0.08,   // don't land the pointer on a segment divider (cosmetic only)
    flickVelocity: 3,       // rad/s of smoothed drag velocity needed for a flick to trigger a spin
    winnerHoldMs: 600,      // highlight the winning segment before resolving
};

const WHEEL_CONFIG = {
    maxCssSize: 500,
    minCssSize: 240,
    face: '#141b22',
    segment: {
        palette: ['#2a3743', '#3a3f35', '#243642', '#3d3428'],
        divider: 'rgba(200, 163, 80, 0.45)',
        dividerWidth: 1.5,
        highlightWash: 'rgba(232, 216, 168, 0.14)',
    },
    rim: {
        seatFill: '#10161c',
        dark: '#5c4a22',
        bright: '#c8a350',
        seat: '#060a0d',
        tick: 'rgba(200, 163, 80, 0.7)',
        tickStep: TAU / 24, // every 15 degrees
    },
    label: {
        color: '#e8d8a8',
        shadow: 'rgba(0, 0, 0, 0.8)',
        shadowBlur: 4,
        maxChars: 18,
        inset: 26,
    },
    hub: {
        light: '#50637a',
        dark: '#222d38',
        rivet: '#0d1218',
    },
    pointer: {
        fill: '#c8a350',
        stroke: '#060a0d',
    },
    emptyText: 'ORDER ESTABLISHED',
};

/* =========================================================================
   Pure helpers
   ========================================================================= */

function cryptoInt(n) {
    // Uniform integer in [0, n) — rejection-sampled to avoid modulo bias.
    const limit = Math.floor(0x100000000 / n) * n;
    const buf = new Uint32Array(1);
    do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
}

function cryptoFloat() {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 0x100000000;
}

function shuffle(arr) {
    // Fisher-Yates on a copy, crypto-seeded.
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = cryptoInt(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
}

function getPointerAngle(e, canvas) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    return Math.atan2(y, x);
}

function playSound(audio) {
    audio.currentTime = 0;
    audio.play().catch(() => {});
}

function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function initials(name) {
    // [...w] iterates code points, so emoji and other astral characters survive.
    const letters = name.split(/\s+/).filter(Boolean).map(w => [...w][0]);
    return [...letters.join('').toUpperCase()].slice(0, 3).join('');
}

/* =========================================================================
   State
   ========================================================================= */

const TIERS = ['easy', 'medium', 'hard'];

const state = {
    phase: 'setup',
    game: 'hoi4',
    gameCfg: {
        hoi4: { tiers: new Set(TIERS), custom: [] },
        eu4: { tiers: new Set(TIERS), custom: [] },
    },
    players: [],
    picksPerPlayer: 3,
    availableCountries: [], // configured pool (rebuilt by rebuildPool); ONLY setup mutates it
    pickOrder: [],
    wheelPlayers: [],
    wheel: {
        rotation: 0,
        isSpinning: false,
        rafId: null,
        cssSize: WHEEL_CONFIG.maxCssSize,
        resizePending: false,
        drag: { active: false, pointerId: null, lastAngle: 0, lastTime: 0, velocity: 0 },
    },
    draft: {
        orderQueue: [],
        pickIndex: 0,
        cratePool: [],      // crate i permanently holds cratePool[i]
        crateStatus: [],    // 'sealed' | 'opened' | 'burned'
        crateOwner: {},     // crateId -> player who opened it
        selectedCrateId: null, // opened crate armed for Declare Invalid
        repickQueue: [],    // players owed a replacement pick (FIFO)
        // Object.create(null): player names like "constructor" must not hit
        // inherited Object.prototype members.
        assignments: Object.create(null), // { playerName: [country, ...] }
    },
};

const wheelAudio = new Audio('audios/wheelspin.mp3');
const crateAudio = new Audio('audios/pageturn.mp3');

const sections = {
    setup: document.getElementById('setup-phase'),
    order: document.getElementById('order-phase'),
    country: document.getElementById('country-phase'),
    summary: document.getElementById('summary-phase'),
};

/* =========================================================================
   Wheel — rendering
   ========================================================================= */

function setupHiDpiCanvas(canvas, cssSize) {
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = cssSize + 'px';
    canvas.style.height = cssSize + 'px';
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);
    canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    state.wheel.cssSize = cssSize;
}

function sizeWheel() {
    const canvas = document.getElementById('order-wheel');
    const housing = canvas.parentElement;
    const styles = getComputedStyle(housing);
    const pad = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
    const available = housing.clientWidth - pad;
    const size = Math.max(WHEEL_CONFIG.minCssSize, Math.min(WHEEL_CONFIG.maxCssSize, available));
    setupHiDpiCanvas(canvas, size);
}

function segmentFill(item, i) {
    if (typeof item !== 'string' && item.color) return item.color;
    return WHEEL_CONFIG.segment.palette[i % WHEEL_CONFIG.segment.palette.length];
}

function labelFont(size) {
    return `${Math.max(14, Math.round(size * 0.036))}px "Marcellus SC", serif`;
}

function drawWheel(canvasId, items, rotation, highlightIndex = -1) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cfg = WHEEL_CONFIG;
    const size = state.wheel.cssSize;
    const cx = size / 2;
    const cy = size / 2;
    const rimOuter = size / 2 - 2;
    const R = rimOuter - 22; // wheel face radius

    ctx.clearRect(0, 0, size, size);

    // Bezel (fixed — does not rotate)
    ctx.beginPath();
    ctx.arc(cx, cy, rimOuter, 0, TAU);
    ctx.fillStyle = cfg.rim.seatFill;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, rimOuter - 3, 0, TAU);
    ctx.lineWidth = 6;
    ctx.strokeStyle = cfg.rim.dark;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, rimOuter - 7.5, 0, TAU);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = cfg.rim.bright;
    ctx.stroke();

    // Compass ticks every 15°
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = cfg.rim.tick;
    for (let a = 0; a < TAU - 1e-9; a += cfg.rim.tickStep) {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (R + 3), cy + Math.sin(a) * (R + 3));
        ctx.lineTo(cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10));
        ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, R + 1, 0, TAU);
    ctx.lineWidth = 2;
    ctx.strokeStyle = cfg.rim.seat;
    ctx.stroke();

    // Face
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.fillStyle = cfg.face;
    ctx.fill();

    if (items.length === 0) {
        // No hub or pointer on an empty wheel — nothing to point at, and they
        // would be drawn over this label.
        ctx.fillStyle = cfg.label.color;
        ctx.font = `${Math.max(16, Math.round(size * 0.042))}px "Marcellus SC", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = cfg.label.shadow;
        ctx.shadowBlur = cfg.label.shadowBlur;
        ctx.fillText(cfg.emptyText, cx, cy);
        ctx.shadowBlur = 0;
        return;
    }

    {
        const arc = TAU / items.length;

        items.forEach((item, i) => {
            const start = rotation + i * arc;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, R, start, start + arc);
            ctx.closePath();
            ctx.fillStyle = segmentFill(item, i);
            ctx.fill();
            if (i === highlightIndex) {
                ctx.fillStyle = cfg.segment.highlightWash;
                ctx.fill();
            }
            ctx.strokeStyle = i === highlightIndex ? cfg.rim.bright : cfg.segment.divider;
            ctx.lineWidth = i === highlightIndex ? 2 : cfg.segment.dividerWidth;
            ctx.stroke();
        });

        items.forEach((item, i) => {
            const mid = rotation + i * arc + arc / 2;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(mid);
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = cfg.label.color;
            ctx.font = labelFont(size);
            ctx.shadowColor = cfg.label.shadow;
            ctx.shadowBlur = cfg.label.shadowBlur;
            const text = typeof item === 'string' ? item : item.name;
            const display = text.length > cfg.label.maxChars
                ? text.slice(0, cfg.label.maxChars) + '…'
                : text;
            ctx.fillText(display, R - cfg.label.inset, 0);
            ctx.restore();
        });
    }

    // Hub
    const hubR = Math.max(24, size * 0.068);
    const grad = ctx.createRadialGradient(cx - hubR * 0.35, cy - hubR * 0.35, hubR * 0.1, cx, cy, hubR);
    grad.addColorStop(0, cfg.hub.light);
    grad.addColorStop(1, cfg.hub.dark);
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, TAU);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = cfg.rim.bright;
    ctx.stroke();

    for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2;
        const rx = cx + Math.cos(a) * hubR * 0.62;
        const ry = cy + Math.sin(a) * hubR * 0.62;
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5, 0, TAU);
        ctx.fillStyle = cfg.hub.rivet;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5, Math.PI * 1.1, Math.PI * 1.9);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.stroke();
    }

    // Pointer (fixed at 0 rad / right side — winner readout depends on this)
    ctx.beginPath();
    ctx.moveTo(cx + R - 14, cy);
    ctx.lineTo(cx + R + 16, cy - 12);
    ctx.lineTo(cx + R + 16, cy + 12);
    ctx.closePath();
    ctx.fillStyle = cfg.pointer.fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = cfg.pointer.stroke;
    ctx.stroke();
}

function redrawWheel(highlightIndex = -1) {
    drawWheel('order-wheel', state.wheelPlayers, state.wheel.rotation, highlightIndex);
}

/* =========================================================================
   Wheel — fair spin (outcome decided first, animation is presentation)
   ========================================================================= */

function computeTargetRotation(itemCount, winnerIndex, fromRotation) {
    const arc = TAU / itemCount;
    const margin = arc * SPIN_CONFIG.edgeMarginFrac;
    // Uniform position inside the winner's arc, clear of the dividers.
    const offset = margin + cryptoFloat() * (arc - 2 * margin);
    // Invert the pointer readout: pointer sits at 0 rad, segment i spans
    // [rotation + i*arc, rotation + (i+1)*arc], so we need
    // (TAU - rotation mod TAU) to fall inside segment winnerIndex.
    const targetMod = (TAU - (winnerIndex * arc + offset)) % TAU;
    const fromMod = ((fromRotation % TAU) + TAU) % TAU;
    const forward = (targetMod - fromMod + TAU) % TAU;
    const turns = SPIN_CONFIG.minTurns + cryptoInt(SPIN_CONFIG.extraTurns + 1);
    return fromRotation + turns * TAU + forward;
}

function animateSpin(canvasId, items, targetRotation, durationMs, onDone) {
    const startRotation = state.wheel.rotation;
    const startTime = performance.now();
    cancelAnimationFrame(state.wheel.rafId);

    function frame(now) {
        const t = Math.min((now - startTime) / durationMs, 1);
        state.wheel.rotation = startRotation + (targetRotation - startRotation) * easeOutCubic(t);
        drawWheel(canvasId, items, state.wheel.rotation);
        if (t < 1) {
            state.wheel.rafId = requestAnimationFrame(frame);
        } else {
            state.wheel.rotation = ((targetRotation % TAU) + TAU) % TAU;
            onDone();
        }
    }
    state.wheel.rafId = requestAnimationFrame(frame);
}

function spinToWinner(items, canvasId, onWin) {
    if (state.wheel.isSpinning || items.length === 0) return;
    const winnerIndex = cryptoInt(items.length); // uniform by construction
    const target = computeTargetRotation(items.length, winnerIndex, state.wheel.rotation);
    const duration = SPIN_CONFIG.minDurationMs + cryptoInt(SPIN_CONFIG.extraDurationMs + 1);
    state.wheel.isSpinning = true;
    playSound(wheelAudio);
    animateSpin(canvasId, items, target, duration, () => {
        drawWheel(canvasId, items, state.wheel.rotation, winnerIndex);
        const hold = prefersReducedMotion() ? 0 : SPIN_CONFIG.winnerHoldMs;
        setTimeout(() => {
            state.wheel.isSpinning = false;
            onWin(items[winnerIndex], winnerIndex);
            // Apply any resize that arrived while the spin was running.
            if (state.wheel.resizePending) {
                state.wheel.resizePending = false;
                sizeWheel();
                redrawWheel();
            }
        }, hold);
    });
}

function wireWheelPointer(canvas) {
    canvas.addEventListener('pointerdown', (e) => {
        const d = state.wheel.drag;
        if (d.active || state.wheel.isSpinning || state.wheelPlayers.length === 0) return;
        d.active = true;
        d.pointerId = e.pointerId;
        d.lastAngle = getPointerAngle(e, canvas);
        d.lastTime = performance.now();
        d.velocity = 0;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });

    canvas.addEventListener('pointermove', (e) => {
        const d = state.wheel.drag;
        if (!d.active || e.pointerId !== d.pointerId) return;
        const angle = getPointerAngle(e, canvas);
        let delta = angle - d.lastAngle;
        if (delta > Math.PI) delta -= TAU;
        if (delta < -Math.PI) delta += TAU;
        state.wheel.rotation += delta;
        d.lastAngle = angle;
        // Smoothed angular velocity in rad/s — event-rate independent, and
        // tolerant of a brief deceleration just before release.
        const now = performance.now();
        const dt = (now - d.lastTime) / 1000;
        if (dt > 0) {
            d.velocity = d.velocity * 0.6 + (delta / dt) * 0.4;
        }
        d.lastTime = now;
        redrawWheel();
    });

    const endDrag = (e, allowSpin) => {
        const d = state.wheel.drag;
        if (!d.active || e.pointerId !== d.pointerId) return;
        d.active = false;
        d.pointerId = null;
        // A flick triggers the same fair spin as the button — flick speed and
        // direction are deliberately ignored so every spin is uniform.
        if (allowSpin && Math.abs(d.velocity) > SPIN_CONFIG.flickVelocity) {
            spinToWinner(state.wheelPlayers, 'order-wheel', handleOrderWin);
        }
    };
    canvas.addEventListener('pointerup', (e) => endDrag(e, true));
    canvas.addEventListener('pointercancel', (e) => endDrag(e, false));
}

/* =========================================================================
   Phase controller
   ========================================================================= */

function switchPhase(phase) {
    state.phase = phase;
    Object.entries(sections).forEach(([name, el]) => {
        el.classList.toggle('hidden', name !== phase);
    });
    if (phase === 'order') enterOrder();
    else if (phase === 'country') enterCountry();
    else if (phase === 'summary') renderSummary();
}

/* =========================================================================
   Setup phase
   ========================================================================= */

function showSetupError(msg) {
    const el = document.getElementById('setup-error');
    el.textContent = msg;
    el.classList.remove('hidden');
}

function clearSetupError() {
    document.getElementById('setup-error').classList.add('hidden');
}

/* --- Campaign + difficulty presets --- */

function rebuildPool() {
    const cfg = state.gameCfg[state.game];
    const base = GAME_DATA[state.game].countries.filter(c => cfg.tiers.has(c.tier));
    const baseNames = new Set(base.map(c => c.name.toLowerCase()));
    const extras = cfg.custom.filter(c => !baseNames.has(c.name.toLowerCase()));
    state.availableCountries = [...base, ...extras];
    renderPresetChips();
    renderCountrySetupList();
}

function selectGame(game) {
    state.game = game;
    const title = GAME_DATA[game].title;
    document.getElementById('app-title').textContent = title;
    document.title = title;
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.game === game);
    });
    clearSetupError();
    rebuildPool();
}

function toggleTier(tier) {
    const tiers = state.gameCfg[state.game].tiers;
    if (tiers.has(tier)) tiers.delete(tier);
    else tiers.add(tier);
    rebuildPool();
}

function renderPresetChips() {
    const cfg = state.gameCfg[state.game];
    const counts = { easy: 0, medium: 0, hard: 0 };
    GAME_DATA[state.game].countries.forEach(c => { counts[c.tier]++; });

    document.querySelectorAll('.preset-chip[data-tier]').forEach(chip => {
        const tier = chip.dataset.tier;
        chip.classList.toggle('is-active', cfg.tiers.has(tier));
        chip.querySelector('.chip-count').textContent = counts[tier];
    });
    // Selecting every category lights up the All category.
    const allChip = document.querySelector('.preset-chip[data-all]');
    allChip.classList.toggle('is-active', cfg.tiers.size === TIERS.length);
    allChip.querySelector('.chip-count').textContent =
        counts.easy + counts.medium + counts.hard;
}

function renderRecruitList() {
    const list = document.getElementById('recruit-list');
    list.innerHTML = '';
    state.players.forEach((p, idx) => {
        const li = document.createElement('li');
        li.className = 'roster-row';
        const span = document.createElement('span');
        span.textContent = p;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--danger btn--icon';
        btn.textContent = '✕';
        btn.setAttribute('aria-label', `Remove ${p}`);
        btn.addEventListener('click', () => {
            state.players.splice(idx, 1);
            renderRecruitList();
        });
        li.appendChild(span);
        li.appendChild(btn);
        list.appendChild(li);
    });
    const n = state.players.length;
    document.getElementById('recruit-count').textContent =
        n === 0 ? 'No commanders enlisted' : `${n} commander${n === 1 ? '' : 's'} enlisted`;
}

function renderCountrySetupList() {
    const list = document.getElementById('country-list');
    list.innerHTML = '';
    state.availableCountries.forEach((c, idx) => {
        const li = document.createElement('li');
        li.className = 'target-row';

        const label = document.createElement('span');
        label.className = 'target-label';
        const thumbUrl = c.customImage
            || (c.code ? `https://flagcdn.com/w20/${c.code.toLowerCase()}.png` : null);
        if (thumbUrl) {
            const img = document.createElement('img');
            img.src = thumbUrl;
            img.alt = '';
            img.className = 'flag-frame target-flag';
            img.addEventListener('error', () => { img.style.display = 'none'; });
            label.appendChild(img);
        }
        const name = document.createElement('span');
        name.textContent = c.name;
        label.appendChild(name);
        const code = document.createElement('span');
        code.className = 'target-code';
        code.textContent = c.code || '';
        label.appendChild(code);

        if (c.tier) {
            const badge = document.createElement('span');
            badge.className = `tier-badge tier-badge--${c.tier}`;
            badge.textContent = c.tier[0].toUpperCase();
            badge.title = c.tier;
            label.appendChild(badge);
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--danger btn--icon';
        btn.textContent = '✕';
        btn.setAttribute('aria-label', `Remove ${c.name}`);
        btn.addEventListener('click', () => {
            const cfg = state.gameCfg[state.game];
            cfg.custom = cfg.custom.filter(cc => cc.name.toLowerCase() !== c.name.toLowerCase());
            state.availableCountries.splice(idx, 1);
            renderCountrySetupList();
        });

        li.appendChild(label);
        li.appendChild(btn);
        list.appendChild(li);
    });
    const n = state.availableCountries.length;
    document.getElementById('country-count').textContent =
        n === 0 ? 'No targets available' : `${n} target${n === 1 ? '' : 's'} available`;
}

function addPlayer() {
    const input = document.getElementById('new-player-name');
    const name = input.value.trim();
    if (!name) return;
    if (state.players.some(p => p.toLowerCase() === name.toLowerCase())) {
        showSetupError(`"${name}" is already enlisted — names must be unique.`);
        return;
    }
    clearSetupError();
    state.players.push(name);
    input.value = '';
    input.focus();
    renderRecruitList();
}

function addCountry() {
    const nameInput = document.getElementById('new-country-name');
    const codeInput = document.getElementById('new-country-code');
    const name = nameInput.value.trim();
    const code = codeInput.value.trim().toLowerCase();
    if (!name || !/^[a-z]{2}$/.test(code)) {
        showSetupError('Provide a country name and a 2-letter ISO code (e.g. "us").');
        return;
    }
    if (state.availableCountries.some(c => c.name.toLowerCase() === name.toLowerCase())) {
        showSetupError(`"${name}" is already in the target pool — countries must be unique.`);
        return;
    }
    clearSetupError();
    const country = { name, code };
    state.gameCfg[state.game].custom.push(country);
    state.availableCountries.push(country);
    nameInput.value = '';
    codeInput.value = '';
    nameInput.focus();
    renderCountrySetupList();
}

function commenceOperation() {
    const picksInput = document.getElementById('picks-input');
    const rawPicks = parseInt(picksInput.value, 10);
    const picks = Math.min(10, Math.max(1, Number.isNaN(rawPicks) ? 3 : rawPicks));
    picksInput.value = picks;

    if (state.players.length < 1) {
        showSetupError('Enlist at least one commander before commencing.');
        return;
    }
    const needed = state.players.length * picks;
    if (needed > state.availableCountries.length) {
        showSetupError(
            `${state.players.length} commander(s) × ${picks} picks needs ${needed} targets — ` +
            `only ${state.availableCountries.length} available.`
        );
        return;
    }
    clearSetupError();
    state.picksPerPlayer = picks;
    switchPhase('order');
}

/* =========================================================================
   Order phase
   ========================================================================= */

function enterOrder() {
    state.wheelPlayers = [...state.players];
    state.pickOrder = [];
    state.wheel.rotation = 0;
    renderedOrderCount = 0;

    const spinBtn = document.getElementById('spin-order-btn');
    const proceedBtn = document.getElementById('to-country-phase-btn');
    spinBtn.classList.remove('hidden');
    proceedBtn.classList.add('hidden');

    // A single commander needs no wheel.
    if (state.wheelPlayers.length === 1) {
        state.pickOrder.push(state.wheelPlayers[0]);
        state.wheelPlayers = [];
        spinBtn.classList.add('hidden');
        proceedBtn.classList.remove('hidden');
    }

    renderOrderList();
    sizeWheel();
    redrawWheel();
    if (document.fonts && document.fonts.load) {
        document.fonts.load('18px "Marcellus SC"').then(() => {
            // Don't clobber the spin animation or the winner-highlight frame.
            if (!state.wheel.isSpinning) redrawWheel();
        }).catch(() => {});
    }
}

let renderedOrderCount = 0; // rows below this index already animated in

function renderOrderList() {
    const ol = document.getElementById('order-list');
    ol.innerHTML = '';
    for (let i = 0; i < state.players.length; i++) {
        const li = document.createElement('li');
        const chip = document.createElement('span');
        chip.className = 'order-chip';
        chip.textContent = i + 1;
        const name = document.createElement('span');
        name.className = 'order-name';
        if (i < state.pickOrder.length) {
            li.className = 'order-row order-row--set' + (i >= renderedOrderCount ? ' is-new' : '');
            name.textContent = state.pickOrder[i];
        } else {
            li.className = 'order-row order-row--pending';
            name.textContent = 'awaiting orders…';
        }
        li.appendChild(chip);
        li.appendChild(name);
        ol.appendChild(li);
    }
    renderedOrderCount = state.pickOrder.length;
}

function handleOrderWin(winner, index) {
    state.pickOrder.push(winner);
    state.wheelPlayers.splice(index, 1);

    // The last remaining player needs no spin.
    if (state.wheelPlayers.length === 1) {
        state.pickOrder.push(state.wheelPlayers[0]);
        state.wheelPlayers = [];
    }

    renderOrderList();
    redrawWheel();

    if (state.wheelPlayers.length === 0) {
        document.getElementById('spin-order-btn').classList.add('hidden');
        document.getElementById('to-country-phase-btn').classList.remove('hidden');
    }
}

/* =========================================================================
   Country phase — the draft
   ========================================================================= */

function enterCountry() {
    const d = state.draft;
    d.orderQueue = state.pickOrder.flatMap(p => Array(state.picksPerPlayer).fill(p));
    d.pickIndex = 0;
    d.assignments = Object.create(null);
    renderedLedgerCounts = Object.create(null);
    d.crateOwner = {};
    d.selectedCrateId = null;
    d.repickQueue = [];
    // Crate i permanently holds cratePool[i]; the configured pool itself is
    // never mutated by the draft, so restarts need no restore step.
    d.cratePool = shuffle(state.availableCountries);
    d.crateStatus = d.cratePool.map(() => 'sealed');

    renderCrates();
    renderAssignments();
    updateDraftUI();
    fitCrateGrid();
}

// Pick the smallest column count whose grid still fits the viewport height,
// so the whole draft board is visible without scrolling where possible.
function fitCrateGrid() {
    const grid = document.getElementById('crate-grid');
    const n = state.draft.cratePool.length;
    if (!n || state.phase !== 'country') return;

    const gap = 14;               // matches .crate-grid gap
    const aspect = 5 / 4;         // matches .crate aspect-ratio 4/5
    const minCardW = 64;
    const maxCardW = 170;
    const width = grid.clientWidth;
    const top = grid.getBoundingClientRect().top;
    const height = Math.max(240, window.innerHeight - top - 120); // room for Complete Draft

    const minCols = Math.max(1, Math.ceil((width + gap) / (maxCardW + gap)));
    let cols = null;
    for (let c = minCols; c <= n; c++) {
        const cardW = (width - gap * (c - 1)) / c;
        if (cardW < minCardW) break;
        const rows = Math.ceil(n / c);
        if (rows * cardW * aspect + (rows - 1) * gap <= height) {
            cols = c;
            break;
        }
    }
    if (cols === null) {
        // Nothing fits the height; use the densest readable layout and let the page scroll.
        cols = Math.max(1, Math.floor((width + gap) / (minCardW + gap)));
    }
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
}

function renderCrates() {
    const grid = document.getElementById('crate-grid');
    grid.innerHTML = '';
    state.draft.cratePool.forEach((_, i) => {
        const crate = document.createElement('button');
        crate.type = 'button';
        crate.className = 'crate';
        crate.dataset.crateId = i;

        const inner = document.createElement('span');
        inner.className = 'crate-inner';

        const front = document.createElement('span');
        front.className = 'crate-face crate-face--front';
        const stamp = document.createElement('span');
        stamp.className = 'crate-stamp';
        stamp.textContent = 'Top Secret';
        const num = document.createElement('span');
        num.className = 'crate-num';
        num.textContent = String(i + 1).padStart(2, '0');
        front.appendChild(stamp);
        front.appendChild(num);

        const back = document.createElement('span');
        back.className = 'crate-face crate-face--back';

        inner.appendChild(front);
        inner.appendChild(back);
        crate.appendChild(inner);
        grid.appendChild(crate);
    });
}

function fillCrateBack(crate, country, playerName) {
    const back = crate.querySelector('.crate-face--back');
    back.innerHTML = '';

    const url = getFlagUrl(country);
    if (url) {
        const img = document.createElement('img');
        img.src = url;
        img.alt = `${country.name} flag`;
        img.className = 'crate-flag';
        back.appendChild(img);
    }

    const plate = document.createElement('span');
    plate.className = 'crate-nameplate';
    plate.textContent = country.name;
    back.appendChild(plate);

    const owner = document.createElement('span');
    owner.className = 'crate-owner';
    owner.textContent = initials(playerName);
    owner.title = playerName;
    back.appendChild(owner);

    const invalid = document.createElement('span');
    invalid.className = 'crate-invalid-stamp';
    invalid.textContent = 'Invalid';
    back.appendChild(invalid);
}

function renderCrateState() {
    const d = state.draft;
    const done = draftDone();
    document.querySelectorAll('#crate-grid .crate').forEach(crate => {
        const id = Number(crate.dataset.crateId);
        const status = d.crateStatus[id];
        crate.classList.toggle('opened', status !== 'sealed');
        crate.classList.toggle('burned', status === 'burned');
        crate.classList.toggle('locked', status === 'sealed' && done);
        crate.classList.toggle('selected', id === d.selectedCrateId);
        // Opened crates stay clickable so any past pick can be selected and vetoed.
        crate.disabled = status === 'burned' || (status === 'sealed' && done);
    });
}

function draftDone() {
    const d = state.draft;
    return d.pickIndex >= d.orderQueue.length && d.repickQueue.length === 0;
}

function openCrate(crateId) {
    const d = state.draft;
    if (draftDone()) return;
    if (d.crateStatus[crateId] !== 'sealed') return;

    playSound(crateAudio);

    const country = d.cratePool[crateId];
    // Players owed a replacement pick (from a veto) go before the base order.
    let player;
    if (d.repickQueue.length > 0) {
        player = d.repickQueue.shift();
    } else {
        player = d.orderQueue[d.pickIndex];
        d.pickIndex++;
    }
    (d.assignments[player] = d.assignments[player] || []).push(country);
    d.crateStatus[crateId] = 'opened';
    d.crateOwner[crateId] = player;
    d.selectedCrateId = crateId; // freshest pick is armed for veto by default

    const crate = document.querySelector(`.crate[data-crate-id="${crateId}"]`);
    if (crate) fillCrateBack(crate, country, player);

    renderAssignments();
    updateDraftUI();
}

// Click a revealed crate to arm it for Declare Invalid (click again to disarm).
function selectCrate(crateId) {
    const d = state.draft;
    if (d.crateStatus[crateId] !== 'opened') return;
    d.selectedCrateId = d.selectedCrateId === crateId ? null : crateId;
    updateDraftUI();
}

function vetoSelectedPick() {
    const d = state.draft;
    const id = d.selectedCrateId;
    if (id === null || d.crateStatus[id] !== 'opened') return;

    const owner = d.crateOwner[id];
    const list = d.assignments[owner] || [];
    const i = list.indexOf(d.cratePool[id]);
    if (i !== -1) list.splice(i, 1);
    // The crate AND its country are burned — the country does not return.
    d.crateStatus[id] = 'burned';
    d.selectedCrateId = null;
    // The owner immediately gets a replacement pick, then normal order resumes.
    d.repickQueue.push(owner);

    renderAssignments();
    updateDraftUI();
}

function updateDraftUI() {
    const d = state.draft;
    const done = draftDone();
    const sealedLeft = d.crateStatus.some(s => s === 'sealed');
    const banner = document.getElementById('current-picker-display');
    const nameEl = banner.querySelector('.turn-name');
    const pickEl = banner.querySelector('.turn-pick');

    if (done) {
        nameEl.textContent = 'All requisitions complete';
        pickEl.textContent = 'Review, or select a pick to declare invalid';
        banner.classList.add('turn-banner--done');
    } else if (!sealedLeft) {
        nameEl.textContent = 'No targets remain';
        pickEl.textContent = 'The pool is exhausted';
        banner.classList.add('turn-banner--done');
    } else {
        const repick = d.repickQueue.length > 0;
        const player = repick ? d.repickQueue[0] : d.orderQueue[d.pickIndex];
        const pickNum = (d.assignments[player] ? d.assignments[player].length : 0) + 1;
        nameEl.textContent = `${player}'s requisition`;
        pickEl.textContent = repick
            ? 'Replacement pick'
            : `Pick ${pickNum} / ${state.picksPerPlayer}`;
        banner.classList.remove('turn-banner--done');
    }

    document.getElementById('complete-draft-btn').classList.toggle('hidden', !(done || !sealedLeft));
    document.getElementById('veto-btn').disabled = d.selectedCrateId === null;
    renderCrateState();
}

let renderedLedgerCounts = Object.create(null); // per-player rows already animated in

function renderAssignments() {
    const container = document.getElementById('assignments-container');
    container.innerHTML = '';
    state.pickOrder.forEach(p => {
        const list = state.draft.assignments[p];
        if (!list || list.length === 0) return;

        const group = document.createElement('div');
        group.className = 'ledger-group';
        const title = document.createElement('h4');
        title.textContent = p;
        group.appendChild(title);

        const prevCount = renderedLedgerCounts[p] || 0;
        renderedLedgerCounts[p] = list.length;
        list.forEach((c, idx) => {
            const row = document.createElement('div');
            row.className = 'ledger-row' + (idx >= prevCount ? ' is-new' : '');
            const url = getFlagUrl(c);
            if (url) {
                const img = document.createElement('img');
                img.src = url;
                img.alt = `${c.name} flag`;
                img.className = 'flag-frame ledger-flag';
                row.appendChild(img);
            }
            const span = document.createElement('span');
            span.textContent = c.name;
            row.appendChild(span);
            group.appendChild(row);
        });
        container.appendChild(group);
    });
}

/* =========================================================================
   Summary phase
   ========================================================================= */

function renderSummary() {
    const container = document.getElementById('final-summary-container');
    container.innerHTML = '';
    state.pickOrder.forEach((p, idx) => {
        const list = state.draft.assignments[p];
        if (!list || list.length === 0) return;

        const card = document.createElement('div');
        card.className = 'summary-card panel--gold';
        card.style.setProperty('--i', idx);

        const title = document.createElement('h3');
        title.textContent = p;
        card.appendChild(title);

        list.forEach(c => {
            const row = document.createElement('div');
            row.className = 'summary-row';
            const url = getFlagUrl(c);
            if (url) {
                const img = document.createElement('img');
                img.src = url;
                img.alt = `${c.name} flag`;
                img.className = 'flag-frame summary-flag';
                row.appendChild(img);
            }
            const span = document.createElement('span');
            span.textContent = c.name;
            row.appendChild(span);
            card.appendChild(row);
        });
        container.appendChild(card);
    });
}

function resetForNewDraft() {
    state.pickOrder = [];
    state.wheelPlayers = [];
    state.wheel.rotation = 0;
    renderedOrderCount = 0;
    renderedLedgerCounts = Object.create(null);
    Object.assign(state.draft, {
        orderQueue: [],
        pickIndex: 0,
        cratePool: [],
        crateStatus: [],
        crateOwner: {},
        selectedCrateId: null,
        repickQueue: [],
        assignments: Object.create(null),
    });
    ['order-list', 'assignments-container', 'crate-grid', 'final-summary-container']
        .forEach(id => { document.getElementById(id).innerHTML = ''; });
    switchPhase('setup');
}

/* =========================================================================
   Event wiring + init
   ========================================================================= */

function wireEvents() {
    document.getElementById('add-player-btn').addEventListener('click', addPlayer);
    document.getElementById('new-player-name').addEventListener('keydown', e => {
        if (e.key === 'Enter') addPlayer();
    });

    document.getElementById('add-country-btn').addEventListener('click', addCountry);
    ['new-country-name', 'new-country-code'].forEach(id => {
        document.getElementById(id).addEventListener('keydown', e => {
            if (e.key === 'Enter') addCountry();
        });
    });

    document.getElementById('start-btn').addEventListener('click', commenceOperation);

    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.addEventListener('click', () => selectGame(btn.dataset.game));
    });
    document.querySelectorAll('.preset-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            if (chip.hasAttribute('data-all')) {
                state.gameCfg[state.game].tiers = new Set(TIERS);
                rebuildPool();
            } else {
                toggleTier(chip.dataset.tier);
            }
        });
    });

    document.getElementById('spin-order-btn').addEventListener('click', () => {
        spinToWinner(state.wheelPlayers, 'order-wheel', handleOrderWin);
    });
    document.getElementById('to-country-phase-btn').addEventListener('click', () => {
        switchPhase('country');
    });
    wireWheelPointer(document.getElementById('order-wheel'));

    document.getElementById('crate-grid').addEventListener('click', (e) => {
        const crate = e.target.closest('.crate');
        if (!crate) return;
        const id = Number(crate.dataset.crateId);
        if (state.draft.crateStatus[id] === 'sealed') openCrate(id);
        else selectCrate(id);
    });
    document.getElementById('veto-btn').addEventListener('click', vetoSelectedPick);
    document.getElementById('complete-draft-btn').addEventListener('click', () => {
        switchPhase('summary');
    });

    document.getElementById('restart-btn').addEventListener('click', resetForNewDraft);

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (state.phase === 'country') {
                fitCrateGrid();
            } else if (state.phase === 'order') {
                if (state.wheel.isSpinning) {
                    state.wheel.resizePending = true; // consumed when the spin ends
                } else {
                    sizeWheel();
                    redrawWheel();
                }
            }
        }, 150);
    });
}

function init() {
    renderRecruitList();
    selectGame(state.game); // builds the pool and renders the target list
}

wireEvents();
init();
