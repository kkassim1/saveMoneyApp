// ============================================================
//  SMART SAVE — Calculator Logic & Hero Animation
// ============================================================

// ── Utility ──────────────────────────────────────────────────

function formatMoney(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n);
}

function months2years(months) {
  const yrs = Math.floor(months / 12);
  const mos = months % 12;
  const y = yrs === 1 ? '1 year'   : `${yrs} years`;
  const m = mos === 1 ? '1 month'  : `${mos} months`;
  if (yrs === 0) return m;
  if (mos === 0) return y;
  return `${y} and ${m}`;
}

function showResult(id, text) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.classList.add('visible');
}

function flashError(btn, message) {
  const existing = btn.parentElement.querySelector('.inline-err');
  if (existing) existing.remove();
  const err = document.createElement('p');
  err.className = 'inline-err';
  err.style.cssText = 'color:#ef233c;font-size:0.8rem;margin-top:0.5rem;';
  err.textContent = message;
  btn.after(err);
  setTimeout(() => err.remove(), 3000);
}

// ── Calculator Functions ─────────────────────────────────────

function percentageOfCheckToSave(income, percent) {
  if (!income || !percent) return null;
  const amount = Math.round(income * (percent / 100) * 100) / 100;
  return { amount, percent, income };
}

function savingAmount(goal, months) {
  if (!goal || !months) return null;
  const monthly = Math.round((goal / months) * 100) / 100;
  return { monthly, goal, months };
}

function savingsGoalTimeFrame(percent, income, goal) {
  if (!percent || !income || !goal) return null;
  const monthlySaved = Math.round(income * (percent / 100) * 100) / 100;
  if (monthlySaved <= 0) return null;
  const months = Math.round(goal / monthlySaved);
  return { months, text: months2years(months), monthlySaved };
}

function compoundInterest(principal, monthlyContrib, annualRate, years) {
  if (!principal || !years || annualRate == null) return null;
  const r = annualRate / 100;
  const n = 12;
  const t = years;
  const PMT = monthlyContrib || 0;

  const lumpFV = principal * Math.pow(1 + r / n, n * t);
  const contribFV = PMT > 0
    ? PMT * ((Math.pow(1 + r / n, n * t) - 1) / (r / n))
    : 0;

  const total = lumpFV + contribFV;
  const totalPut = principal + PMT * 12 * t;
  const gained  = total - totalPut;

  return {
    total:        Math.round(total),
    totalPut:     Math.round(totalPut),
    gained:       Math.round(gained),
    multiplier:   (total / totalPut).toFixed(2),
  };
}

// Expose for game.js
window.appCalc = { compoundInterest, formatMoney };

// ── ETF presets (Calc 4) ──────────────────────────────────────

let selectedETF = { name: null, full: null };

document.querySelectorAll('.etf-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.etf-preset').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    document.getElementById('ciRate').value = btn.dataset.rate;
    selectedETF = { name: btn.dataset.name, full: btn.dataset.full };
  });
});

// ── Journey helpers ───────────────────────────────────────────

function activateStep(id) {
  document.querySelectorAll('.j-step').forEach(el => el.classList.remove('j-active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('j-active');
}

function pulseCard(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('calc-highlighted');
  void el.offsetWidth; // force reflow so animation retriggers
  el.classList.add('calc-highlighted');
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ── Calc 1: Paycheck Saver ───────────────────────────────────

document.querySelector('.btn1').addEventListener('click', function () {
  const income  = parseFloat(document.querySelector('.in').value);
  const percent = parseFloat(document.querySelector('.on').value);
  const res = percentageOfCheckToSave(income, percent);
  if (!res) return flashError(this, 'Please fill in both fields.');
  showResult('demo',
    `${formatMoney(res.amount)} is ${res.percent}% of ${formatMoney(res.income)} — save that every month!`
  );

  // Pre-fill Calc 3 with same income + percent (they share inputs)
  document.querySelector('.checkAmount').value  = income;
  document.querySelector('.percentOfCheck').value = percent;

  document.getElementById('nudge1').classList.remove('hidden');
  activateStep('js2');
  pulseCard('calc2');
});

// ── Calc 2: Goal Planner ─────────────────────────────────────

document.querySelector('.btn2').addEventListener('click', function () {
  const goal   = parseFloat(document.querySelector('.goal').value);
  const months = parseFloat(document.querySelector('.time').value);
  const res = savingAmount(goal, months);
  if (!res) return flashError(this, 'Please fill in both fields.');
  showResult('outputForMonthlySavings',
    `Save ${formatMoney(res.monthly)}/month to hit ${formatMoney(res.goal)} in ${res.months} months (${months2years(res.months)}).`
  );

  // Pre-fill Calc 3's goal field
  document.querySelector('.goalAmount').value = goal;

  document.getElementById('nudge2').classList.remove('hidden');
  activateStep('js3');
  pulseCard('calc3');
});

// ── Calc 3: Time to Freedom ──────────────────────────────────

document.querySelector('.btn3').addEventListener('click', function () {
  const percent = parseFloat(document.querySelector('.percentOfCheck').value);
  const income  = parseFloat(document.querySelector('.checkAmount').value);
  const goal    = parseFloat(document.querySelector('.goalAmount').value);
  const res = savingsGoalTimeFrame(percent, income, goal);
  if (!res) return flashError(this, 'Please fill in all three fields.');
  showResult('amountOfMonths',
    `Saving ${formatMoney(res.monthlySaved)}/month, you'll reach ${formatMoney(goal)} in ${res.text}.`
  );

  // Pre-fill Calc 4: monthly amount + the years it'll take
  document.getElementById('ciMonthly').value = res.monthlySaved;
  document.getElementById('ciYears').value   = Math.ceil(res.months / 12);

  document.getElementById('bridge').classList.remove('hidden');
  activateStep('js4');
  pulseCard('calc4');
});

// ── Calc 4: Compound Interest ────────────────────────────────

document.getElementById('btnCompound').addEventListener('click', function () {
  const principal = parseFloat(document.getElementById('ciPrincipal').value);
  const monthly   = parseFloat(document.getElementById('ciMonthly').value) || 0;
  const rate      = parseFloat(document.getElementById('ciRate').value);
  const years     = parseFloat(document.getElementById('ciYears').value);
  const res = compoundInterest(principal, monthly, rate, years);
  if (!res) return flashError(this, 'Please fill in starting amount, rate, and years.');

  const etfLabel = selectedETF.name
    ? `${selectedETF.name} (${selectedETF.full})`
    : `ETF at ${rate}%`;

  const el = document.getElementById('compoundResult');
  document.getElementById('compoundBreakdown').innerHTML = `
    <div class="c-row">
      <span class="lbl">ETF</span>
      <span class="val" style="color:var(--gold)">${etfLabel}</span>
    </div>
    <div class="c-row">
      <span class="lbl">You put in</span>
      <span class="val">${formatMoney(res.totalPut)}</span>
    </div>
    <div class="c-row">
      <span class="lbl">If left as cash</span>
      <span class="val" style="color:#888">${formatMoney(res.totalPut)}</span>
    </div>
    <div class="c-row">
      <span class="lbl">Market earned you</span>
      <span class="val">${formatMoney(res.gained)}</span>
    </div>
    <div class="c-row big">
      <span class="lbl">With ${etfLabel} 🚀</span>
      <span class="val">${formatMoney(res.total)} (${res.multiplier}x)</span>
    </div>
  `;
  el.classList.add('visible');
  activateStep('j-goal');

  // Celebrate the final step
  const goal = document.querySelector('.j-step.j-goal');
  if (goal) {
    goal.classList.add('j-active');
    goal.style.transform = 'scale(1.12)';
    setTimeout(() => { goal.style.transform = ''; }, 600);
  }
});

// ── Rule of 72 Slider ────────────────────────────────────────

const slider = document.getElementById('rule72Slider');
slider.addEventListener('input', () => {
  const rate = parseInt(slider.value);
  document.getElementById('rule72Rate').textContent = rate;
  document.getElementById('rule72Years').textContent = (72 / rate).toFixed(1);
});

// ── ETF Comparison Values ────────────────────────────────────

[
  { id: 'etfVOO', rate: 10.5 },
  { id: 'etfQQQ', rate: 13   },
  { id: 'etfVTI', rate: 9.5  },
  { id: 'etfBND', rate: 4    },
].forEach(({ id, rate }) => {
  const res = compoundInterest(10000, 0, rate, 30);
  document.getElementById(id).textContent = formatMoney(res.total);
});

// ── Hero Canvas — Floating Coin Particles ─────────────────────

(function heroAnim() {
  const canvas = document.getElementById('heroCanvas');
  const ctx    = canvas.getContext('2d');
  let W, H, particles;

  const SYMBOLS = ['$', '📈', '💰', '%', '7%', '$$$', '📊'];

  function resize() {
    W = canvas.width  = canvas.offsetWidth;
    H = canvas.height = canvas.offsetHeight;
  }

  function makeParticle() {
    return {
      x:    Math.random() * W,
      y:    Math.random() * H,
      size: 10 + Math.random() * 18,
      sym:  SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)],
      vx:   (Math.random() - 0.5) * 0.4,
      vy:   -0.2 - Math.random() * 0.5,
      op:   0.05 + Math.random() * 0.18,
    };
  }

  function init() {
    resize();
    particles = Array.from({ length: 60 }, makeParticle);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Dark radial gradient overlay
    const grad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.8);
    grad.addColorStop(0, 'rgba(6,9,24,0)');
    grad.addColorStop(1, 'rgba(6,9,24,0.7)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    particles.forEach(p => {
      ctx.globalAlpha = p.op;
      ctx.fillStyle   = Math.random() > 0.5 ? '#ffd700' : '#00ff87';
      ctx.font        = `bold ${p.size}px 'Space Mono', monospace`;
      ctx.fillText(p.sym, p.x, p.y);

      p.x += p.vx;
      p.y += p.vy;

      if (p.y < -30) { p.y = H + 20; p.x = Math.random() * W; }
      if (p.x < -40) p.x = W + 20;
      if (p.x > W + 40) p.x = -20;
    });

    ctx.globalAlpha = 1;
    requestAnimationFrame(draw);
  }

  window.addEventListener('resize', () => { resize(); });
  init();
  draw();
})();
