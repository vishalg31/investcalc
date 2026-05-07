import { useState, useMemo } from "react";

// ============================================================
// TAX RULES CONFIG - single source of truth, no hardcoded numbers in engine
// ============================================================
const TAX_RULES = {
  fy: "2025-26",
  cess: 0.04,
  newRegimeSlabs: [
    { upTo: 700000,   rate: 0.00, label: "Up to ₹7L (zero tax)" },
    { upTo: 1000000,  rate: 0.10, label: "₹7L – ₹10L" },
    { upTo: 1200000,  rate: 0.15, label: "₹10L – ₹12L" },
    { upTo: 1500000,  rate: 0.20, label: "₹12L – ₹15L" },
    { upTo: Infinity, rate: 0.30, label: "Above ₹15L" },
  ],
  ltcg: {
    equity: { rate: 0.125, exemptionLimit: 125000, minHoldingMonths: 12 },
    gold:   { rate: 0.125, minHoldingMonths: 24 },
  },
  stcg:   { equity: { rate: 0.20 } },
  debtMF: { alwaysSlabRate: true },
  ppf:    { rate: 0.071, lockInYears: 15, annualCap: 150000 },
  elss:   { lockInYears: 3 },
  nps:    { taxFreeLumpSumPct: 0.60, annuityPct: 0.40 },
  sgb:    { interestRate: 0.025, lockInYears: 8, maturityGainTaxFree: true },
  inflation: { default: 0.06 },
};

// ============================================================
// INSTRUMENTS CONFIG
// ============================================================
const INSTRUMENTS = {
  equityMF: { key:"equityMF", label:"Equity Mutual Fund", emoji:"📈", defaultRate:0.12, rateEditable:true,  lockInYears:0,                          taxCategory:"LTCG 12.5%",            badgeColor:"#2d6a4f", explanation:"Tax only when you sell. First ₹1.25L profit every year is tax-free. Above that, just 12.5%." },
  elss:     { key:"elss",     label:"ELSS",               emoji:"🔒", defaultRate:0.12, rateEditable:true,  lockInYears:TAX_RULES.elss.lockInYears,  taxCategory:"LTCG 12.5%",            badgeColor:"#2d6a4f", explanation:"Same tax as equity funds. 3-year lock-in. Saves tax on investment under old regime." },
  stocks:   { key:"stocks",   label:"Direct Stocks",      emoji:"📊", defaultRate:0.13, rateEditable:true,  lockInYears:0,                          taxCategory:"LTCG 12.5%",            badgeColor:"#2d6a4f", explanation:"Same tax as equity funds. Higher potential return, higher individual risk." },
  ppf:      { key:"ppf",      label:"PPF",                emoji:"🏛️", defaultRate:TAX_RULES.ppf.rate, rateEditable:false, lockInYears:TAX_RULES.ppf.lockInYears, taxCategory:"Tax-Free (EEE)", badgeColor:"#1b4332", explanation:"Zero tax at every stage — on investment, interest, and withdrawal. 15-year lock-in." },
  nps:      { key:"nps",      label:"NPS",                emoji:"🎯", defaultRate:0.10, rateEditable:true,  lockInYears:999, lockInLabel:"Till age 60", taxCategory:"60% Tax-Free",       badgeColor:"#744210", explanation:"Locked till age 60. At retirement: 60% tax-free, 40% becomes taxable monthly pension." },
  fd:       { key:"fd",       label:"Fixed Deposit",      emoji:"🏦", defaultRate:0.07, rateEditable:true,  lockInYears:0,                          taxCategory:"Slab Rate",             badgeColor:"#7c3d12", explanation:"Interest taxed every year at your slab rate. Tax reduces your compounding base annually." },
  rd:       { key:"rd",       label:"Recurring Deposit",  emoji:"📅", defaultRate:0.068,rateEditable:true,  lockInYears:0,                          taxCategory:"Slab Rate",             badgeColor:"#7c3d12", explanation:"Monthly savings, fixed interest. Same tax as FD — slab rate deducted every year." },
  debtMF:   { key:"debtMF",   label:"Debt Mutual Fund",   emoji:"⚖️", defaultRate:0.075,rateEditable:true,  lockInYears:0,                          taxCategory:"Slab Rate at Exit",     badgeColor:"#7c3d12", explanation:"Tax advantage removed in 2023. All gains taxed at slab rate — but only when you sell." },
  gold:     { key:"gold",     label:"Gold ETF",            emoji:"🥇", defaultRate:0.08, rateEditable:true,  lockInYears:0,                          taxCategory:"LTCG 12.5% after 2 yrs",badgeColor:"#744210", explanation:"After 2 years: 12.5% tax on gains. Within 2 years: taxed at your slab rate." },
  sgb:      { key:"sgb",      label:"Sovereign Gold Bond", emoji:"📜", defaultRate:0.095,rateEditable:false, lockInYears:TAX_RULES.sgb.lockInYears,  taxCategory:"Gain Tax-Free at 8 yrs",badgeColor:"#1b4332", explanation:"2.5% annual interest (taxed). All gold price gain at 8-year maturity: completely tax-free." },
};

const INSTRUMENT_ORDER = ["equityMF","elss","stocks","ppf","nps","sgb","gold","fd","rd","debtMF"];

// ============================================================
// TAX ENGINE
// ============================================================
const withCess    = (tax) => tax * (1 + TAX_RULES.cess);
const topSlabRate = ()    => TAX_RULES.newRegimeSlabs[TAX_RULES.newRegimeSlabs.length - 1].rate;

function calcCAGR(principal, finalValue, years) {
  if (years <= 0 || principal <= 0 || finalValue <= 0) return 0;
  return Math.pow(finalValue / principal, 1 / years) - 1;
}
function adjustForInflation(value, rate, years) {
  return value / Math.pow(1 + rate, years);
}
function buildResult(principal, maturityValue, taxAtSlab, taxAtTop, years, inflationRate) {
  const post    = maturityValue - taxAtSlab;
  const postTop = maturityValue - taxAtTop;
  const real    = adjustForInflation(post, inflationRate, years);
  return {
    principal, maturityValue,
    totalGains: maturityValue - principal,
    taxAtSlab, taxAtTop,
    postTaxAtSlab: post, postTaxAtTop: postTop,
    realPostTax: real,
    nominalCAGR: calcCAGR(principal, post, years),
    realCAGR:    calcCAGR(principal, real, years),
  };
}

function calcEquityLike(principal, years, rate, slabRate, inflationRate) {
  if (years <= 0 || principal <= 0) return buildResult(principal, principal, 0, 0, years, inflationRate);
  const maturity  = principal * Math.pow(1 + rate, years);
  const gain      = maturity - principal;
  const { exemptionLimit, rate: ltcgRate, minHoldingMonths } = TAX_RULES.ltcg.equity;
  const isLT      = years * 12 >= minHoldingMonths;
  const taxFn     = (sr) => isLT ? withCess(Math.max(0, gain - exemptionLimit) * ltcgRate) : withCess(gain * TAX_RULES.stcg.equity.rate);
  return buildResult(principal, maturity, taxFn(slabRate), taxFn(topSlabRate()), years, inflationRate);
}
function calcFD(principal, years, rate, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate);
  let corpusSlab = principal, corpusTop = principal;
  for (let y = 0; y < years; y++) {
    const intS = corpusSlab * rate; corpusSlab += intS - withCess(intS * slabRate);
    const intT = corpusTop  * rate; corpusTop  += intT - withCess(intT * topSlabRate());
  }
  return buildResult(principal, corpusSlab, 0, principal * Math.pow(1+rate,years) - corpusTop, years, inflationRate);
}
function calcPPF(principal, years, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate);
  const amt  = Math.min(principal, TAX_RULES.ppf.annualCap);
  const rate = TAX_RULES.ppf.rate;
  let corpus = 0;
  for (let y = 0; y < years; y++) corpus = (corpus + amt) * (1 + rate);
  const real = adjustForInflation(corpus, inflationRate, years);
  const totalInvested = amt * years;
  return { principal, maturityValue: corpus, totalGains: corpus - totalInvested, taxAtSlab: 0, taxAtTop: 0, postTaxAtSlab: corpus, postTaxAtTop: corpus, realPostTax: real, nominalCAGR: calcCAGR(totalInvested, corpus, years), realCAGR: calcCAGR(totalInvested, real, years) };
}
function calcNPS(principal, years, rate, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate);
  const maturity = principal * Math.pow(1 + rate, years);
  const { taxFreeLumpSumPct, annuityPct } = TAX_RULES.nps;
  return buildResult(principal, maturity, withCess(maturity * annuityPct * slabRate), withCess(maturity * annuityPct * topSlabRate()), years, inflationRate);
}
function calcSGB(principal, years, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate);
  const { interestRate, lockInYears, maturityGainTaxFree } = TAX_RULES.sgb;
  const priceRate = 0.07;
  let corpus = principal; let intTaxSlab = 0; let intTaxTop = 0;
  for (let y = 0; y < years; y++) {
    const int = corpus * interestRate;
    intTaxSlab += withCess(int * slabRate);
    intTaxTop  += withCess(int * topSlabRate());
    corpus = corpus * (1 + priceRate);
  }
  const capGainTax = (years >= lockInYears && maturityGainTaxFree) ? 0 : withCess((corpus - principal) * TAX_RULES.ltcg.gold.rate);
  return buildResult(principal, corpus, intTaxSlab + capGainTax, intTaxTop + capGainTax, years, inflationRate);
}
function calcGold(principal, years, rate, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate);
  const maturity = principal * Math.pow(1 + rate, years);
  const gain     = maturity - principal;
  const { rate: ltcgRate, minHoldingMonths } = TAX_RULES.ltcg.gold;
  const isLT     = years * 12 >= minHoldingMonths;
  return buildResult(principal, maturity, isLT ? withCess(gain * ltcgRate) : withCess(gain * slabRate), isLT ? withCess(gain * ltcgRate) : withCess(gain * topSlabRate()), years, inflationRate);
}
function calcDebtMF(principal, years, rate, slabRate, inflationRate) {
  if (principal <= 0) return buildResult(0, 0, 0, 0, years, inflationRate);
  const maturity = principal * Math.pow(1 + rate, years);
  const gain     = maturity - principal;
  return buildResult(principal, maturity, withCess(gain * slabRate), withCess(gain * topSlabRate()), years, inflationRate);
}

function runEngine(key, principal, years, slabRate, inflationRate, returnRates) {
  const rate = returnRates[key] ?? INSTRUMENTS[key].defaultRate;
  if (["equityMF","elss","stocks"].includes(key)) return calcEquityLike(principal, years, rate, slabRate, inflationRate);
  if (["fd","rd"].includes(key))                  return calcFD(principal, years, rate, slabRate, inflationRate);
  if (key === "ppf")                              return calcPPF(principal, years, inflationRate);
  if (key === "nps")                              return calcNPS(principal, years, rate, slabRate, inflationRate);
  if (key === "sgb")                              return calcSGB(principal, years, slabRate, inflationRate);
  if (key === "gold")                             return calcGold(principal, years, rate, slabRate, inflationRate);
  if (key === "debtMF")                           return calcDebtMF(principal, years, rate, slabRate, inflationRate);
  return null;
}

// ============================================================
// PORTFOLIO OBSERVATION RULES - pure functions, config-driven
// ============================================================
function generateObservations({ allocations, results, totalInvested, years, slabRate, inflationRate }) {
  const obs = [];
  const activeKeys = INSTRUMENT_ORDER.filter(k => (allocations[k] || 0) > 0);
  if (activeKeys.length === 0 || totalInvested === 0) return obs;

  // Compute per-instrument stats
  const stats = activeKeys.map(k => {
    const r   = results[k];
    const amt = allocations[k] || 0;
    const pct = amt / totalInvested;
    return { key: k, cfg: INSTRUMENTS[k], result: r, amt, pct, tax: r?.taxAtSlab || 0, postTax: r?.postTaxAtSlab || 0, gains: r?.totalGains || 0 };
  });
  const totalTax     = stats.reduce((s, x) => s + x.tax, 0);
  const totalPostTax = stats.reduce((s, x) => s + x.postTax, 0);
  const totalGains   = stats.reduce((s, x) => s + x.gains, 0);

  // Rule 1: Tax drag - instrument generating disproportionate tax
  if (totalTax > 0) {
    const worst = [...stats].sort((a,b) => b.tax - a.tax)[0];
    const taxShare = worst.tax / totalTax;
    if (taxShare > 0.5 && worst.pct < 0.6) {
      obs.push({ type:"warning", icon:"⚠️", title:"Heavy tax drag from " + worst.cfg.label, body:`${worst.cfg.label} is ${Math.round(worst.pct*100)}% of your investment but generating ${Math.round(taxShare*100)}% of your total tax bill (₹${fmtShort(worst.tax)}). This is because it uses slab-rate taxation with no special treatment.` });
    }
  }

  // Rule 2: No equity in long horizon
  const equityKeys  = ["equityMF","elss","stocks"];
  const equityTotal = equityKeys.reduce((s,k) => s + (allocations[k]||0), 0);
  if (years >= 7 && equityTotal === 0) {
    obs.push({ type:"opportunity", icon:"💡", title:"Long horizon, no equity", body:`With ${years} years, you qualify for the 12.5% LTCG tax rate on equity — one of the most favourable in any instrument. Currently ₹0 allocated to equity. Even a 20–30% allocation could meaningfully improve post-tax returns.` });
  }

  // Rule 3: Equity driving most of the returns
  if (equityTotal > 0) {
    const equityGains = equityKeys.reduce((s,k) => s + (results[k]?.totalGains || 0), 0);
    const equityShare = totalGains > 0 ? equityGains / totalGains : 0;
    const equityAlloc = equityTotal / totalInvested;
    if (equityShare > 0.6 && equityAlloc < 0.5) {
      obs.push({ type:"insight", icon:"📈", title:"Equity doing the heavy lifting", body:`${Math.round(equityAlloc*100)}% of your money is in equity, but it's generating ${Math.round(equityShare*100)}% of your total gains. Your other allocations are growing more slowly and paying slab-rate tax.` });
    }
  }

  // Rule 4: FD and Debt MF both present - redundant
  const hasFD     = (allocations.fd || 0) > 0;
  const hasDebtMF = (allocations.debtMF || 0) > 0;
  if (hasFD && hasDebtMF) {
    obs.push({ type:"insight", icon:"🔁", title:"FD and Debt MF — similar tax, one is better", body:`Both Fixed Deposit and Debt Mutual Fund are taxed at your slab rate. But FD taxes interest every year (hurting compounding), while Debt MF defers tax to exit. If you're holding both for the same goal, Debt MF is usually more efficient.` });
  }

  // Rule 5: PPF under-utilised (allocated but under annual cap)
  const ppfAmt = allocations.ppf || 0;
  if (ppfAmt > 0 && ppfAmt < TAX_RULES.ppf.annualCap && years >= TAX_RULES.ppf.lockInYears) {
    const gap = TAX_RULES.ppf.annualCap - ppfAmt;
    obs.push({ type:"opportunity", icon:"💡", title:"PPF has room for more", body:`You've allocated ₹${fmtShort(ppfAmt)} to PPF but the annual cap is ₹${fmtShort(TAX_RULES.ppf.annualCap)}. You could invest ₹${fmtShort(gap)} more each year — completely tax-free. With your ${years}-year horizon this would make a significant difference.` });
  }

  // Rule 6: Lock-in mismatch
  const lockInKeys = ["elss","ppf","sgb","nps"];
  lockInKeys.forEach(k => {
    const amt    = allocations[k] || 0;
    const lockIn = INSTRUMENTS[k].lockInYears;
    if (amt > 0 && lockIn !== 999 && lockIn > years) {
      obs.push({ type:"warning", icon:"🔒", title:`${INSTRUMENTS[k].label} locked beyond your horizon`, body:`You've allocated ₹${fmtShort(amt)} to ${INSTRUMENTS[k].label}, which has a ${lockIn}-year lock-in. Your horizon is only ${years} years — you won't be able to access this money when you need it.` });
    }
  });

  // Rule 7: Negative real return
  stats.forEach(({ key, cfg, result }) => {
    if (result && result.realCAGR < 0) {
      obs.push({ type:"warning", icon:"📉", title:`${cfg.label} losing value in real terms`, body:`After tax and ${(inflationRate*100).toFixed(0)}% inflation, your ${cfg.label} investment has a negative real return of ${fmtPct(result.realCAGR)}. You're losing purchasing power. Consider whether this allocation makes sense.` });
    }
  });

  // Rule 8: High concentration in single instrument
  stats.forEach(({ key, cfg, pct }) => {
    if (pct > 0.70 && activeKeys.length > 1) {
      obs.push({ type:"insight", icon:"⚖️", title:`${Math.round(pct*100)}% concentration in ${cfg.label}`, body:`More than 70% of your portfolio is in a single instrument. This concentrates both return and risk. Consider whether this level of allocation matches your risk appetite.` });
    }
  });

  // Rule 9: Good portfolio - positive signal when things look solid
  const blendedRealCAGR = calcCAGR(totalInvested, adjustForInflation(totalPostTax, inflationRate, years), years);
  if (obs.length === 0 && blendedRealCAGR > 0.05) {
    obs.push({ type:"positive", icon:"✅", title:"Well-structured portfolio", body:`Your portfolio has a blended real CAGR of ${fmtPct(blendedRealCAGR)} — comfortably above inflation. Tax exposure is spread across instruments, and you have a mix of growth and stability.` });
  }

  return obs.slice(0, 5); // cap at 5 to avoid clutter
}

// ============================================================
// FORMATTERS
// ============================================================
function formatINR(n) {
  if (!isFinite(n) || isNaN(n)) return "—";
  const abs = Math.abs(Math.round(n));
  const s   = abs.toString();
  let out = s.length > 3 ? "," + s.slice(-3) : s;
  if (s.length > 3) { let rem = s.slice(0, -3); while (rem.length > 2) { out = "," + rem.slice(-2) + out; rem = rem.slice(0, -2); } out = rem + out; }
  else out = s;
  return (n < 0 ? "-₹" : "₹") + out;
}
function fmtShort(n) {
  if (!isFinite(n) || isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 10000000) return (n<0?"-":"")+"₹"+(abs/10000000).toFixed(2)+"Cr";
  if (abs >= 100000)   return (n<0?"-":"")+"₹"+(abs/100000).toFixed(1)+"L";
  return formatINR(n);
}
function fmtPct(r) { if (!isFinite(r)||isNaN(r)) return "—"; return (r*100).toFixed(1)+"%"; }

// ============================================================
// STYLES
// ============================================================
const css = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600;9..40,700&display=swap');
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
  :root{
    --bg:#faf8f5; --surface:#ffffff; --surface2:#f5f2ee; --border:#e8e2d9;
    --text:#1a1714; --text2:#6b6560; --text3:#9e9890;
    --accent:#c8441a; --green:#2d6a4f; --gold:#b7791f;
    --radius:16px; --radius-sm:10px;
    --shadow:0 2px 12px rgba(0,0,0,0.06); --shadow-lg:0 8px 32px rgba(0,0,0,0.10);
  }
  body{background:var(--bg);font-family:'DM Sans',sans-serif;color:var(--text);-webkit-font-smoothing:antialiased;}
  .app{min-height:100vh;max-width:920px;margin:0 auto;padding:0 0 100px;}

  /* Header */
  .header{padding:28px 20px 16px;}
  .header-eyebrow{font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);margin-bottom:6px;}
  .header-title{font-family:'DM Serif Display',serif;font-size:clamp(26px,6vw,40px);color:var(--text);line-height:1.15;}
  .header-title em{font-style:italic;color:var(--accent);}
  .header-sub{font-size:13px;color:var(--text2);margin-top:6px;line-height:1.5;}

  /* Mode tabs */
  .mode-tabs{display:flex;gap:8px;padding:0 16px 16px;position:sticky;top:0;background:var(--bg);z-index:20;padding-top:8px;}
  .mode-tab{flex:1;padding:10px 8px;border-radius:10px;border:1.5px solid var(--border);background:var(--surface);font-size:13px;font-weight:600;font-family:'DM Sans',sans-serif;color:var(--text2);cursor:pointer;transition:all .2s;text-align:center;}
  .mode-tab:hover{border-color:var(--accent);color:var(--accent);}
  .mode-tab.active{background:var(--accent);border-color:var(--accent);color:#fff;}
  .mode-tab .tab-icon{display:block;font-size:18px;margin-bottom:2px;}

  /* Input panel */
  .input-panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);margin:0 16px 16px;padding:20px;box-shadow:var(--shadow);}
  .input-row{display:grid;gap:14px;}
  @media(min-width:600px){.input-row{grid-template-columns:1fr 1fr;}}
  .field-label{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--text2);margin-bottom:7px;display:block;}
  .field-group{display:flex;flex-direction:column;}
  .amount-input-wrap{position:relative;}
  .amount-input-wrap .prefix{position:absolute;left:13px;top:50%;transform:translateY(-50%);font-size:17px;font-weight:500;color:var(--text2);pointer-events:none;}
  .amount-input{width:100%;padding:13px 13px 13px 28px;font-size:20px;font-weight:600;font-family:'DM Sans',sans-serif;color:var(--text);background:var(--surface2);border:1.5px solid var(--border);border-radius:var(--radius-sm);outline:none;transition:border-color .2s;-moz-appearance:textfield;}
  .amount-input::-webkit-outer-spin-button,.amount-input::-webkit-inner-spin-button{-webkit-appearance:none;}
  .amount-input:focus{border-color:var(--accent);background:#fff;}
  .amount-hint{font-size:11px;color:var(--text3);margin-top:4px;}
  .select-input{width:100%;padding:12px 13px;font-size:14px;font-family:'DM Sans',sans-serif;color:var(--text);background:var(--surface2);border:1.5px solid var(--border);border-radius:var(--radius-sm);outline:none;cursor:pointer;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%236b6560' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 13px center;padding-right:34px;}
  .select-input:focus{border-color:var(--accent);background-color:#fff;}
  .slider-row{display:flex;align-items:center;gap:12px;margin-top:4px;}
  .slider{flex:1;-webkit-appearance:none;height:4px;background:var(--border);border-radius:2px;outline:none;cursor:pointer;}
  .slider::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;border-radius:50%;background:var(--accent);cursor:pointer;box-shadow:0 2px 6px rgba(200,68,26,.3);}
  .slider::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:var(--accent);cursor:pointer;border:none;}
  .slider-value{font-size:22px;font-weight:700;color:var(--text);min-width:44px;text-align:right;}
  .slider-unit{font-size:13px;color:var(--text2);margin-left:-5px;}
  /* Inflation input */
  .inflation-row{display:flex;align-items:center;gap:10px;margin-top:4px;}
  .inflation-input{width:62px;padding:8px 8px;font-size:16px;font-weight:700;font-family:'DM Sans',sans-serif;color:var(--accent);background:var(--surface2);border:1.5px solid var(--border);border-radius:var(--radius-sm);text-align:center;outline:none;-moz-appearance:textfield;}
  .inflation-input::-webkit-outer-spin-button,.inflation-input::-webkit-inner-spin-button{-webkit-appearance:none;}
  .inflation-input:focus{border-color:var(--accent);background:#fff;}
  .inflation-desc{font-size:12px;color:var(--text2);line-height:1.4;}
  .inflation-reset{font-size:11px;color:var(--text3);cursor:pointer;padding:2px 6px;border-radius:4px;border:1px solid var(--border);background:#fff;margin-left:4px;}
  .inflation-reset:hover{color:var(--accent);border-color:var(--accent);}
  .divider{height:1px;background:var(--border);margin:16px 0;}

  /* Return rate editor */
  .rate-editor-toggle{display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none;color:var(--text2);font-size:13px;font-weight:500;}
  .rate-editor-toggle:hover{color:var(--accent);}
  .chevron{font-size:10px;transition:transform .2s;display:inline-block;}
  .chevron.open{transform:rotate(180deg);}
  .rate-editor-grid{display:grid;gap:8px;margin-top:12px;}
  @media(min-width:500px){.rate-editor-grid{grid-template-columns:1fr 1fr;}}
  @media(min-width:760px){.rate-editor-grid{grid-template-columns:1fr 1fr 1fr;}}
  .rate-row{display:flex;align-items:center;justify-content:space-between;background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:9px 12px;gap:8px;}
  .rate-row-left{display:flex;align-items:center;gap:7px;}
  .rate-row-emoji{font-size:15px;}
  .rate-row-label{font-size:12px;font-weight:500;color:var(--text);}
  .rate-row-right{display:flex;align-items:center;gap:5px;}
  .rate-input{width:50px;padding:4px 5px;font-size:14px;font-weight:700;font-family:'DM Sans',sans-serif;color:var(--accent);background:#fff;border:1.5px solid var(--border);border-radius:6px;text-align:center;outline:none;-moz-appearance:textfield;}
  .rate-input::-webkit-outer-spin-button,.rate-input::-webkit-inner-spin-button{-webkit-appearance:none;}
  .rate-input:focus{border-color:var(--accent);}
  .rate-input:disabled{background:var(--surface2);color:var(--text3);cursor:not-allowed;border-color:transparent;}
  .rate-pct{font-size:13px;color:var(--text2);}
  .rate-reset{font-size:11px;color:var(--text3);cursor:pointer;padding:2px 5px;border-radius:4px;border:1px solid var(--border);background:#fff;}
  .rate-reset:hover{color:var(--accent);border-color:var(--accent);}
  .rate-locked-label{font-size:10px;color:var(--text3);font-style:italic;}
  .rate-modified-dot{width:6px;height:6px;background:var(--accent);border-radius:50%;display:inline-block;margin-left:3px;vertical-align:middle;flex-shrink:0;}
  .rate-editor-hint{font-size:11px;color:var(--text3);margin-top:8px;}
  .reset-all-btn{font-size:12px;color:var(--accent);cursor:pointer;text-decoration:underline;background:none;border:none;font-family:inherit;margin-left:4px;}

  /* Best banner (compare mode) */
  .best-banner{margin:0 16px 14px;background:linear-gradient(135deg,#1a1714 0%,#2d2520 100%);border-radius:var(--radius);padding:18px;color:#fff;}
  .best-banner-label{font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);margin-bottom:10px;}
  .best-banner-grid{display:grid;gap:8px;}
  @media(min-width:500px){.best-banner-grid{grid-template-columns:repeat(3,1fr);}}
  .best-item{background:rgba(255,255,255,.06);border-radius:10px;padding:11px;}
  .best-item-rank{font-size:10px;color:rgba(255,255,255,.4);margin-bottom:3px;font-weight:600;letter-spacing:.06em;}
  .best-item-name{font-size:13px;font-weight:600;color:#fff;margin-bottom:5px;}
  .best-item-val{font-family:'DM Serif Display',serif;font-size:19px;color:#fbbf24;}
  .best-item-cagr{font-size:11px;color:rgba(255,255,255,.5);margin-top:2px;}

  /* Section heading */
  .section-heading{font-size:11px;font-weight:700;letter-spacing:.10em;text-transform:uppercase;color:var(--text2);padding:0 20px;margin-bottom:10px;}

  /* Cards grid */
  .cards-grid{display:grid;gap:12px;padding:0 16px;}
  @media(min-width:640px){.cards-grid{grid-template-columns:1fr 1fr;}}

  /* Card */
  .card{background:var(--surface);border:1.5px solid var(--border);border-radius:var(--radius);padding:18px;box-shadow:var(--shadow);transition:transform .15s,box-shadow .15s;position:relative;overflow:hidden;}
  .card:hover{transform:translateY(-2px);box-shadow:var(--shadow-lg);}
  .card.locked{opacity:.45;}
  .card.top-pick{border-color:var(--accent);}
  .card.top-pick::before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:var(--accent);}
  .card-header{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:12px;}
  .card-emoji{font-size:20px;margin-right:9px;}
  .card-title-wrap{flex:1;}
  .card-title{font-size:14px;font-weight:600;color:var(--text);}
  .card-badge{display:inline-block;font-size:10px;font-weight:700;letter-spacing:.04em;padding:2px 7px;border-radius:20px;margin-top:3px;}
  .card-rate-badge{font-size:11px;color:var(--text3);margin-top:2px;display:flex;align-items:center;gap:3px;}
  .rate-dot{width:5px;height:5px;background:var(--accent);border-radius:50%;flex-shrink:0;}
  .card-rank{font-size:11px;font-weight:700;color:var(--accent);}
  .card-main-value{font-family:'DM Serif Display',serif;font-size:26px;color:var(--text);margin-bottom:2px;}
  .card-main-label{font-size:11px;color:var(--text3);margin-bottom:12px;}
  .card-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
  .stat{background:var(--surface2);border-radius:8px;padding:9px;}
  .stat-label{font-size:10px;color:var(--text3);margin-bottom:2px;font-weight:500;}
  .stat-value{font-size:13px;font-weight:600;color:var(--text);}
  .stat-value.good{color:var(--green);}
  .stat-value.warn{color:var(--gold);}
  .stat-value.bad{color:#c53030;}
  .card-explanation{margin-top:12px;padding-top:12px;border-top:1px solid var(--border);font-size:12px;color:var(--text2);line-height:1.55;}
  .lock-warning{display:flex;align-items:center;gap:7px;background:#fff8f0;border:1px solid #fed7aa;border-radius:8px;padding:9px 11px;margin-top:10px;font-size:12px;color:#92400e;}
  .tax-row{display:flex;justify-content:space-between;align-items:center;margin-top:9px;padding-top:9px;border-top:1px dashed var(--border);}
  .tax-row-label{font-size:11px;color:var(--text3);}
  .tax-row-values{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;}
  .tax-chip{font-size:10px;font-weight:600;padding:3px 7px;border-radius:6px;}
  .tax-chip.your{background:#e8f4f0;color:var(--green);}
  .tax-chip.top{background:#fff0f0;color:#c53030;}
  .expand-toggle{display:flex;align-items:center;gap:6px;margin-top:11px;font-size:12px;color:var(--text2);cursor:pointer;user-select:none;}
  .expand-toggle:hover{color:var(--accent);}
  .yearly-table{margin-top:10px;border:1px solid var(--border);border-radius:8px;overflow:hidden;}
  .yearly-table table{width:100%;border-collapse:collapse;font-size:11px;}
  .yearly-table th{background:var(--surface2);padding:6px 9px;text-align:left;font-weight:600;color:var(--text2);letter-spacing:.04em;text-transform:uppercase;font-size:10px;}
  .yearly-table td{padding:6px 9px;border-top:1px solid var(--border);color:var(--text);}
  .yearly-table tr:nth-child(even) td{background:#fafaf8;}

  /* -- PORTFOLIO MODE -- */
  .portfolio-panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);margin:0 16px 16px;padding:20px;box-shadow:var(--shadow);}
  .portfolio-alloc-grid{display:grid;gap:10px;margin-top:4px;}
  @media(min-width:540px){.portfolio-alloc-grid{grid-template-columns:1fr 1fr;}}
  @media(min-width:800px){.portfolio-alloc-grid{grid-template-columns:1fr 1fr 1fr;}}
  .alloc-row{background:var(--surface2);border:1.5px solid var(--border);border-radius:12px;padding:12px 14px;display:flex;align-items:center;gap:10px;transition:border-color .2s;}
  .alloc-row.has-value{border-color:var(--accent);}
  .alloc-emoji{font-size:20px;flex-shrink:0;}
  .alloc-info{flex:1;min-width:0;}
  .alloc-label{font-size:12px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .alloc-sub{font-size:10px;color:var(--text3);margin-top:1px;}
  .alloc-input-wrap{position:relative;flex-shrink:0;}
  .alloc-prefix{position:absolute;left:8px;top:50%;transform:translateY(-50%);font-size:12px;color:var(--text2);pointer-events:none;}
  .alloc-input{width:90px;padding:7px 7px 7px 18px;font-size:13px;font-weight:600;font-family:'DM Sans',sans-serif;color:var(--text);background:#fff;border:1.5px solid var(--border);border-radius:8px;outline:none;-moz-appearance:textfield;transition:border-color .2s;}
  .alloc-input::-webkit-outer-spin-button,.alloc-input::-webkit-inner-spin-button{-webkit-appearance:none;}
  .alloc-input:focus{border-color:var(--accent);}
  .alloc-pct-badge{font-size:10px;font-weight:700;color:var(--accent);background:rgba(200,68,26,.08);padding:2px 6px;border-radius:5px;margin-top:2px;display:inline-block;}

  /* Portfolio summary card */
  .portfolio-summary{margin:0 16px 14px;background:linear-gradient(135deg,#1a1714 0%,#2d2520 100%);border-radius:var(--radius);padding:20px;color:#fff;}
  .portfolio-summary-title{font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);margin-bottom:12px;}
  .portfolio-summary-main{font-family:'DM Serif Display',serif;font-size:34px;color:#fff;margin-bottom:2px;}
  .portfolio-summary-sub{font-size:13px;color:rgba(255,255,255,.5);margin-bottom:16px;}
  .portfolio-summary-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;}
  @media(min-width:480px){.portfolio-summary-grid{grid-template-columns:repeat(4,1fr);}}
  .ps-stat{background:rgba(255,255,255,.06);border-radius:10px;padding:12px;}
  .ps-stat-label{font-size:10px;color:rgba(255,255,255,.4);margin-bottom:4px;font-weight:500;}
  .ps-stat-value{font-size:16px;font-weight:700;color:#fff;}
  .ps-stat-value.good{color:#6ee7b7;}
  .ps-stat-value.warn{color:#fbbf24;}
  .ps-stat-value.bad{color:#fca5a5;}

  /* Allocation breakdown bar */
  .alloc-bar-wrap{margin-top:14px;}
  .alloc-bar-label{font-size:10px;color:rgba(255,255,255,.4);margin-bottom:6px;font-weight:500;letter-spacing:.06em;text-transform:uppercase;}
  .alloc-bar{height:8px;border-radius:4px;display:flex;overflow:hidden;gap:2px;}
  .alloc-bar-seg{height:100%;border-radius:3px;transition:flex .3s;}
  .alloc-legend{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;}
  .alloc-legend-item{display:flex;align-items:center;gap:4px;font-size:11px;color:rgba(255,255,255,.6);}
  .alloc-legend-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0;}

  /* Per-instrument portfolio cards */
  .port-cards-grid{display:grid;gap:10px;padding:0 16px;}
  @media(min-width:640px){.port-cards-grid{grid-template-columns:1fr 1fr;}}
  .port-card{background:var(--surface);border:1.5px solid var(--border);border-radius:var(--radius);padding:16px;box-shadow:var(--shadow);}
  .port-card-header{display:flex;align-items:center;gap:8px;margin-bottom:10px;}
  .port-card-title{font-size:14px;font-weight:600;color:var(--text);flex:1;}
  .port-card-alloc{font-size:12px;font-weight:700;color:var(--accent);}
  .port-card-stats{display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;}
  .port-stat{text-align:center;background:var(--surface2);border-radius:7px;padding:7px 4px;}
  .port-stat-label{font-size:9px;color:var(--text3);margin-bottom:2px;text-transform:uppercase;letter-spacing:.04em;}
  .port-stat-value{font-size:12px;font-weight:700;color:var(--text);}

  /* Observations panel */
  .observations{margin:16px 16px 0;}
  .obs-title{font-size:11px;font-weight:700;letter-spacing:.10em;text-transform:uppercase;color:var(--text2);margin-bottom:10px;}
  .obs-list{display:flex;flex-direction:column;gap:10px;}
  .obs-item{border-radius:12px;padding:14px 16px;border:1px solid;}
  .obs-item.warning{background:#fff8f0;border-color:#fed7aa;}
  .obs-item.opportunity{background:#f0fdf4;border-color:#bbf7d0;}
  .obs-item.insight{background:#f0f9ff;border-color:#bae6fd;}
  .obs-item.positive{background:#f0fdf4;border-color:#86efac;}
  .obs-header{display:flex;align-items:center;gap:8px;margin-bottom:5px;}
  .obs-icon{font-size:16px;}
  .obs-item-title{font-size:13px;font-weight:700;}
  .obs-item.warning .obs-item-title{color:#92400e;}
  .obs-item.opportunity .obs-item-title{color:#166534;}
  .obs-item.insight .obs-item-title{color:#075985;}
  .obs-item.positive .obs-item-title{color:#15803d;}
  .obs-body{font-size:12px;line-height:1.6;}
  .obs-item.warning .obs-body{color:#78350f;}
  .obs-item.opportunity .obs-body{color:#14532d;}
  .obs-item.insight .obs-body{color:#0c4a6e;}
  .obs-item.positive .obs-body{color:#14532d;}

  /* Harvest & disclaimer */
  .harvest-section{margin:16px 16px 0;background:linear-gradient(135deg,#f0fdf4 0%,#dcfce7 100%);border:1px solid #bbf7d0;border-radius:var(--radius);padding:18px;}
  .harvest-title{font-size:14px;font-weight:700;color:var(--green);margin-bottom:5px;}
  .harvest-amount{font-family:'DM Serif Display',serif;font-size:22px;color:var(--green);margin:6px 0 4px;}
  .harvest-body{font-size:12px;color:#166534;line-height:1.55;}
  .disclaimer{margin:20px 16px 0;font-size:11px;color:var(--text3);line-height:1.6;padding:14px;background:var(--surface2);border-radius:10px;}
  .sticky-hint{position:fixed;bottom:0;left:0;right:0;background:rgba(250,248,245,.95);backdrop-filter:blur(12px);border-top:1px solid var(--border);padding:10px 20px;text-align:center;font-size:11px;color:var(--text3);z-index:10;}

  /* Animations */
  @keyframes fadeUp{from{opacity:0;transform:translateY(14px);}to{opacity:1;transform:translateY(0);}}
  .card,.port-card{animation:fadeUp .3s ease both;}
  .card:nth-child(1),.port-card:nth-child(1){animation-delay:.02s;}
  .card:nth-child(2),.port-card:nth-child(2){animation-delay:.05s;}
  .card:nth-child(3),.port-card:nth-child(3){animation-delay:.08s;}
  .card:nth-child(4),.port-card:nth-child(4){animation-delay:.11s;}
  .card:nth-child(5),.port-card:nth-child(5){animation-delay:.14s;}
  .card:nth-child(6),.port-card:nth-child(6){animation-delay:.17s;}
  .card:nth-child(7),.port-card:nth-child(7){animation-delay:.20s;}
  .card:nth-child(8),.port-card:nth-child(8){animation-delay:.23s;}
  .card:nth-child(9),.port-card:nth-child(9){animation-delay:.26s;}
  .card:nth-child(10),.port-card:nth-child(10){animation-delay:.29s;}
`;

// Palette for allocation bar segments
const SEG_COLORS = ["#c8441a","#2d6a4f","#b7791f","#1d4ed8","#7c3d12","#065f46","#6d28d9","#0e7490","#be185d","#374151"];

// ============================================================
// SUB-COMPONENTS
// ============================================================

function buildYearly(principal, years, rate, slabRate, key) {
  const rows = []; let corpus = principal;
  for (let y = 1; y <= Math.min(years, 30); y++) {
    if (key === "ppf") {
      corpus = (corpus + principal) * (1 + TAX_RULES.ppf.rate);
      rows.push({ year: y, corpus, tax: 0 });
    } else if (["equityMF","elss","stocks","gold","debtMF","nps","sgb"].includes(key)) {
      corpus = corpus * (1 + rate);
      rows.push({ year: y, corpus, tax: "at exit" });
    } else {
      const int = corpus * rate; const tax = withCess(int * slabRate);
      corpus = corpus + int - tax;
      rows.push({ year: y, corpus, tax });
    }
  }
  return rows;
}

function ReturnRateEditor({ returnRates, onRateChange, onResetAll }) {
  const [open, setOpen] = useState(false);
  const hasCustom = INSTRUMENT_ORDER.some(k => returnRates[k] !== undefined);
  return (
    <div>
      <div className="rate-editor-toggle" onClick={() => setOpen(o => !o)}>
        <span className={`chevron ${open?"open":""}`}>▼</span>
        <span>Customise expected returns</span>
        {hasCustom && <span className="rate-modified-dot" />}
        {hasCustom && open && <button className="reset-all-btn" onClick={e=>{e.stopPropagation();onResetAll();}}>Reset all</button>}
      </div>
      {open && (
        <div>
          <div className="rate-editor-grid">
            {INSTRUMENT_ORDER.map(key => {
              const cfg = INSTRUMENTS[key]; const cur = returnRates[key] ?? cfg.defaultRate; const mod = returnRates[key] !== undefined;
              return (
                <div className="rate-row" key={key}>
                  <div className="rate-row-left">
                    <span className="rate-row-emoji">{cfg.emoji}</span>
                    <span className="rate-row-label">{cfg.label}{mod&&<span className="rate-modified-dot" />}</span>
                  </div>
                  <div className="rate-row-right">
                    {cfg.rateEditable ? (<>
                      <input type="number" className="rate-input" value={(cur*100).toFixed(1)} min={0} max={50} step={0.5}
                        onChange={e=>{const v=parseFloat(e.target.value);if(!isNaN(v)&&v>=0&&v<=50)onRateChange(key,v/100);}} />
                      <span className="rate-pct">%</span>
                      {mod && <button className="rate-reset" onClick={()=>onRateChange(key,null)}>↺</button>}
                    </>) : (<>
                      <span style={{fontSize:13,fontWeight:700,color:"var(--text2)"}}>{(cfg.defaultRate*100).toFixed(1)}%</span>
                      <span className="rate-locked-label">govt.</span>
                    </>)}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="rate-editor-hint">ℹ️ PPF and SGB rates are government-set. All others are your estimates — results update instantly.</div>
        </div>
      )}
    </div>
  );
}

function InstrumentCard({ instrumentKey, result, rank, isLocked, lockInLabel, principal, years, slabRate, returnRates }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = INSTRUMENTS[instrumentKey]; const rate = returnRates[instrumentKey] ?? cfg.defaultRate;
  const isTopPick = rank <= 3 && !isLocked;
  const yearly = useMemo(() => expanded ? buildYearly(principal, years, rate, slabRate, instrumentKey) : [], [expanded, principal, years, rate, slabRate, instrumentKey]);
  const nom = result?.nominalCAGR; const real = result?.realCAGR;
  return (
    <div className={`card ${isLocked?"locked":""} ${isTopPick?"top-pick":""}`}>
      <div className="card-header">
        <span className="card-emoji">{cfg.emoji}</span>
        <div className="card-title-wrap">
          <div className="card-title">{cfg.label}</div>
          <span className="card-badge" style={{background:cfg.badgeColor+"18",color:cfg.badgeColor}}>{cfg.taxCategory}</span>
          <div className="card-rate-badge">
            {returnRates[instrumentKey]!==undefined && <span className="rate-dot"/>}
            {(rate*100).toFixed(1)}% p.a. {returnRates[instrumentKey]!==undefined?"(custom)":"(default)"}
          </div>
        </div>
        {isTopPick && <span className="card-rank">#{rank}</span>}
      </div>
      {isLocked ? (
        <div className="lock-warning">⚠️ {lockInLabel||`${cfg.lockInYears}-yr lock-in`} — extend your horizon</div>
      ) : (<>
        <div className="card-main-value">{fmtShort(result.postTaxAtSlab)}</div>
        <div className="card-main-label">Post-tax value · your bracket</div>
        <div className="card-stats">
          <div className="stat"><div className="stat-label">Nominal CAGR</div><div className={`stat-value ${nom>0.08?"good":nom>0.05?"warn":"bad"}`}>{fmtPct(nom)}</div></div>
          <div className="stat"><div className="stat-label">Real CAGR</div><div className={`stat-value ${real>0.03?"good":real>0?"warn":"bad"}`}>{fmtPct(real)}</div></div>
          <div className="stat"><div className="stat-label">Total Gains</div><div className="stat-value">{fmtShort(result.totalGains)}</div></div>
          <div className="stat"><div className="stat-label">Real Value</div><div className="stat-value">{fmtShort(result.realPostTax)}</div></div>
        </div>
        <div className="tax-row">
          <span className="tax-row-label">Tax paid</span>
          <div className="tax-row-values">
            <span className="tax-chip your">Your: {fmtShort(result.taxAtSlab)}</span>
            <span className="tax-chip top">30%: {fmtShort(result.taxAtTop)}</span>
          </div>
        </div>
        <div className="card-explanation">{cfg.explanation}</div>
        <div className="expand-toggle" onClick={()=>setExpanded(e=>!e)}>
          <span>{expanded?"▲":"▼"}</span><span>{expanded?"Hide":"Show"} year-by-year</span>
        </div>
        {expanded && (
          <div className="yearly-table"><table>
            <thead><tr><th>Yr</th><th>Corpus</th><th>Tax this yr</th></tr></thead>
            <tbody>{yearly.map(r=>(
              <tr key={r.year}><td>{r.year}</td><td>{fmtShort(r.corpus)}</td><td>{typeof r.tax==="number"?fmtShort(r.tax):r.tax}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </>)}
    </div>
  );
}

// Portfolio allocation bar
function AllocationBar({ allocations, totalInvested }) {
  const active = INSTRUMENT_ORDER.filter(k => (allocations[k]||0) > 0);
  if (!totalInvested || active.length === 0) return null;
  return (
    <div className="alloc-bar-wrap">
      <div className="alloc-bar-label">Allocation breakdown</div>
      <div className="alloc-bar">
        {active.map((k, i) => (
          <div key={k} className="alloc-bar-seg"
            style={{ flex: (allocations[k]||0)/totalInvested, background: SEG_COLORS[i % SEG_COLORS.length], minWidth: 4 }}
          />
        ))}
      </div>
      <div className="alloc-legend">
        {active.map((k, i) => (
          <div key={k} className="alloc-legend-item">
            <div className="alloc-legend-dot" style={{ background: SEG_COLORS[i % SEG_COLORS.length] }} />
            {INSTRUMENTS[k].emoji} {INSTRUMENTS[k].label} · {Math.round(((allocations[k]||0)/totalInvested)*100)}%
          </div>
        ))}
      </div>
    </div>
  );
}

// Observations panel
function ObservationsPanel({ observations }) {
  if (!observations || observations.length === 0) return null;
  return (
    <div className="observations">
      <div className="obs-title">💬 Portfolio observations</div>
      <div className="obs-list">
        {observations.map((obs, i) => (
          <div key={i} className={`obs-item ${obs.type}`}>
            <div className="obs-header">
              <span className="obs-icon">{obs.icon}</span>
              <span className="obs-item-title">{obs.title}</span>
            </div>
            <div className="obs-body">{obs.body}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// MAIN APP
// ============================================================
export default function InvestCalc() {
  const [mode, setMode]         = useState("compare");  // "compare" | "portfolio"
  const [principal, setPrincipal] = useState(500000);
  const [years, setYears]       = useState(10);
  const [slabIdx, setSlabIdx]   = useState(3);
  const [returnRates, setReturnRates] = useState({});
  // Portfolio allocations - keyed by instrument, value in rupees
  const [allocations, setAllocations] = useState({});

  const [inflation, setInflation] = useState(TAX_RULES.inflation.default);
  const slabRate  = TAX_RULES.newRegimeSlabs[slabIdx].rate;

  // --- COMPARE MODE results ---
  const compareResults = useMemo(() => {
    const out = {};
    INSTRUMENT_ORDER.forEach(k => { out[k] = runEngine(k, principal, years, slabRate, inflation, returnRates); });
    return out;
  }, [principal, years, slabRate, returnRates]);

  const ranked = useMemo(() => INSTRUMENT_ORDER
    .filter(k => { const li = INSTRUMENTS[k].lockInYears; return !li || li === 0 || li > 999 ? false : li <= years; })
    .sort((a,b) => (compareResults[b]?.realCAGR??-99) - (compareResults[a]?.realCAGR??-99)),
    [compareResults, years]);

  // Fix: include instruments with lockInYears === 0
  const rankedFixed = useMemo(() => INSTRUMENT_ORDER
    .filter(k => { const li = INSTRUMENTS[k].lockInYears??0; return li===0||(li!==999&&li<=years); })
    .sort((a,b) => (compareResults[b]?.realCAGR??-99) - (compareResults[a]?.realCAGR??-99)),
    [compareResults, years]);

  const rankMap = useMemo(() => { const m={}; rankedFixed.forEach((k,i)=>{m[k]=i+1;}); return m; }, [rankedFixed]);

  const harvestSaving = useMemo(() => {
    const eKey = ["equityMF","elss","stocks"].find(k => (INSTRUMENTS[k].lockInYears??0)<=years);
    if (!eKey) return 0;
    const rate = returnRates[eKey] ?? INSTRUMENTS[eKey].defaultRate;
    let corpus = principal; let saving = 0;
    const { exemptionLimit, rate: ltcgRate } = TAX_RULES.ltcg.equity;
    for (let y=0; y<years; y++) {
      corpus = corpus*(1+rate);
      if (corpus-principal > exemptionLimit) saving += withCess(exemptionLimit*ltcgRate);
    }
    return saving;
  }, [principal, years, returnRates]);

  // --- PORTFOLIO MODE results ---
  const portfolioResults = useMemo(() => {
    const out = {};
    INSTRUMENT_ORDER.forEach(k => {
      const amt = allocations[k] || 0;
      out[k] = amt > 0 ? runEngine(k, amt, years, slabRate, inflation, returnRates) : null;
    });
    return out;
  }, [allocations, years, slabRate, returnRates]);

  const totalInvested  = useMemo(() => INSTRUMENT_ORDER.reduce((s,k) => s+(allocations[k]||0), 0), [allocations]);
  const totalPostTax   = useMemo(() => INSTRUMENT_ORDER.reduce((s,k) => s+(portfolioResults[k]?.postTaxAtSlab||0), 0), [portfolioResults]);
  const totalMaturity  = useMemo(() => INSTRUMENT_ORDER.reduce((s,k) => s+(portfolioResults[k]?.maturityValue||0), 0), [portfolioResults]);
  const totalTax       = useMemo(() => INSTRUMENT_ORDER.reduce((s,k) => s+(portfolioResults[k]?.taxAtSlab||0), 0), [portfolioResults]);
  const totalGains     = useMemo(() => INSTRUMENT_ORDER.reduce((s,k) => s+(portfolioResults[k]?.totalGains||0), 0), [portfolioResults]);
  const blendedRealCAGR = useMemo(() => calcCAGR(totalInvested, adjustForInflation(totalPostTax, inflation, years), years), [totalInvested, totalPostTax, years]);
  const blendedNomCAGR  = useMemo(() => calcCAGR(totalInvested, totalPostTax, years), [totalInvested, totalPostTax, years]);

  const observations = useMemo(() => generateObservations({ allocations, results: portfolioResults, totalInvested, years, slabRate, inflationRate: inflation }), [allocations, portfolioResults, totalInvested, years, slabRate, inflation]);

  const handleAlloc = (key, val) => {
    setAllocations(prev => { const next={...prev}; if (!val||val<=0) delete next[key]; else next[key]=val; return next; });
  };
  const handleRateChange = (key, val) => {
    setReturnRates(prev => { const next={...prev}; if(val===null) delete next[key]; else next[key]=val; return next; });
  };

  const activePortfolio = INSTRUMENT_ORDER.filter(k => (allocations[k]||0) > 0);

  return (
    <>
      <style>{css}</style>
      <div className="app">

        {/* Header */}
        <div className="header">
          <div className="header-eyebrow">FY {TAX_RULES.fy} · Indian Tax Rules</div>
          <h1 className="header-title">Where should your <em>money grow?</em></h1>
          <p className="header-sub">Compare every major Indian investment instrument side-by-side — or build your own portfolio and see combined post-tax returns.</p>
        </div>

        {/* Mode tabs */}
        <div className="mode-tabs">
          <div className={`mode-tab ${mode==="compare"?"active":""}`} onClick={()=>setMode("compare")}>
            <span className="tab-icon">📊</span>Compare All
          </div>
          <div className={`mode-tab ${mode==="portfolio"?"active":""}`} onClick={()=>setMode("portfolio")}>
            <span className="tab-icon">🏗️</span>Build Portfolio
          </div>
        </div>

        {/* -- COMPARE MODE -- */}
        {mode === "compare" && (<>
          <div className="input-panel">
            <div className="input-row">
              <div className="field-group">
                <label className="field-label">I want to invest</label>
                <div className="amount-input-wrap">
                  <span className="prefix">₹</span>
                  <input type="number" className="amount-input" value={principal||""} placeholder="0"
                    onChange={e=>setPrincipal(Math.max(0,Number(e.target.value)||0))} />
                </div>
                <span className="amount-hint">{principal>0?formatINR(principal):"Enter an amount"}</span>
              </div>
              <div className="field-group">
                <label className="field-label">My tax bracket</label>
                <select className="select-input" value={slabIdx} onChange={e=>setSlabIdx(Number(e.target.value))}>
                  {TAX_RULES.newRegimeSlabs.map((s,i)=>(
                    <option key={i} value={i}>{s.label} → {(s.rate*100).toFixed(0)}%</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="divider"/>
            <div className="field-group">
              <label className="field-label">Investment horizon</label>
              <div className="slider-row">
                <input type="range" className="slider" min={1} max={30} step={1} value={years} onChange={e=>setYears(Number(e.target.value))}/>
                <span className="slider-value">{years}</span><span className="slider-unit">yrs</span>
              </div>
            </div>
            <div className="divider"/>
            <div className="field-group">
              <label className="field-label">Expected inflation rate</label>
              <div className="inflation-row">
                <input
                  type="number"
                  className="inflation-input"
                  value={(inflation * 100).toFixed(1)}
                  min={TAX_RULES.inflation.min * 100}
                  max={TAX_RULES.inflation.max * 100}
                  step={0.5}
                  onChange={e => {
                    const v = parseFloat(e.target.value);
                    if (!isNaN(v) && v >= TAX_RULES.inflation.min * 100 && v <= TAX_RULES.inflation.max * 100)
                      setInflation(v / 100);
                  }}
                />
                <span className="slider-unit">% p.a.</span>
                {inflation !== TAX_RULES.inflation.default && (
                  <button className="inflation-reset" onClick={() => setInflation(TAX_RULES.inflation.default)}>
                    Reset to {(TAX_RULES.inflation.default * 100).toFixed(0)}%
                  </button>
                )}
                <span className="inflation-desc">
                  Real returns adjust your gains for this inflation. Your ₹10L today becomes ₹{(10 * Math.pow(1 + inflation, years)).toFixed(1)}L in {years} yrs just to break even.
                </span>
              </div>
            </div>
            <div className="divider"/>
            <ReturnRateEditor returnRates={returnRates} onRateChange={handleRateChange} onResetAll={()=>setReturnRates({})}/>
          </div>

          {rankedFixed.length >= 3 && principal > 0 && (
            <div className="best-banner">
              <div className="best-banner-label">🏆 Best for you — {fmtShort(principal)} · {years} yrs · {(slabRate*100).toFixed(0)}% bracket</div>
              <div className="best-banner-grid">
                {rankedFixed.slice(0,3).map((k,i)=>{
                  const r=compareResults[k];
                  return (
                    <div className="best-item" key={k}>
                      <div className="best-item-rank">#{i+1} pick</div>
                      <div className="best-item-name">{INSTRUMENTS[k].emoji} {INSTRUMENTS[k].label}</div>
                      <div className="best-item-val">{fmtShort(r?.postTaxAtSlab)}</div>
                      <div className="best-item-cagr">{fmtPct(r?.realCAGR)} real CAGR · {INSTRUMENTS[k].taxCategory}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="section-heading">All instruments</div>
          <div className="cards-grid">
            {INSTRUMENT_ORDER.map(key=>{
              const cfg=INSTRUMENTS[key]; const li=cfg.lockInYears??0; const locked=li===999||(li>0&&li>years);
              return (<InstrumentCard key={key} instrumentKey={key} result={compareResults[key]} rank={rankMap[key]??99}
                isLocked={locked} lockInLabel={cfg.lockInLabel} principal={principal} years={years} slabRate={slabRate} returnRates={returnRates}/>);
            })}
          </div>

          {harvestSaving > 5000 && (
            <div className="harvest-section">
              <div className="harvest-title">💡 Tax Harvest Opportunity</div>
              <div className="harvest-amount">{fmtShort(harvestSaving)}</div>
              <div className="harvest-body">
                You could save this much in LTCG tax by selling ₹{fmtShort(TAX_RULES.ltcg.equity.exemptionLimit)} of equity gains each March and immediately reinvesting. The ₹1.25L exemption resets every April — most investors leave it unused.
                <br/><br/><em>Requires annual sell-and-rebuy. Brokerage costs apply. Consult a tax advisor.</em>
              </div>
            </div>
          )}
        </>)}

        {/* -- PORTFOLIO MODE -- */}
        {mode === "portfolio" && (<>
          {/* Common settings */}
          <div className="input-panel">
            <div className="input-row">
              <div className="field-group">
                <label className="field-label">My tax bracket</label>
                <select className="select-input" value={slabIdx} onChange={e=>setSlabIdx(Number(e.target.value))}>
                  {TAX_RULES.newRegimeSlabs.map((s,i)=>(
                    <option key={i} value={i}>{s.label} → {(s.rate*100).toFixed(0)}%</option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Investment horizon</label>
                <div className="slider-row">
                  <input type="range" className="slider" min={1} max={30} step={1} value={years} onChange={e=>setYears(Number(e.target.value))}/>
                  <span className="slider-value">{years}</span><span className="slider-unit">yrs</span>
                </div>
              </div>
            </div>
            <div className="divider"/>
            <div className="field-group">
              <label className="field-label">Expected inflation rate</label>
              <div className="inflation-row">
                <input
                  type="number"
                  className="inflation-input"
                  value={(inflation * 100).toFixed(1)}
                  min={TAX_RULES.inflation.min * 100}
                  max={TAX_RULES.inflation.max * 100}
                  step={0.5}
                  onChange={e => {
                    const v = parseFloat(e.target.value);
                    if (!isNaN(v) && v >= TAX_RULES.inflation.min * 100 && v <= TAX_RULES.inflation.max * 100)
                      setInflation(v / 100);
                  }}
                />
                <span className="slider-unit">% p.a.</span>
                {inflation !== TAX_RULES.inflation.default && (
                  <button className="inflation-reset" onClick={() => setInflation(TAX_RULES.inflation.default)}>
                    Reset to {(TAX_RULES.inflation.default * 100).toFixed(0)}%
                  </button>
                )}
                <span className="inflation-desc">
                  Real returns adjust your gains for this inflation. Your ₹10L today becomes ₹{(10 * Math.pow(1 + inflation, years)).toFixed(1)}L in {years} yrs just to break even.
                </span>
              </div>
            </div>
            <div className="divider"/>
            <ReturnRateEditor returnRates={returnRates} onRateChange={handleRateChange} onResetAll={()=>setReturnRates({})}/>
          </div>

          {/* Allocation inputs */}
          <div className="portfolio-panel">
            <label className="field-label" style={{marginBottom:12}}>How much do you want to invest in each instrument?</label>
            <div className="portfolio-alloc-grid">
              {INSTRUMENT_ORDER.map(key=>{
                const cfg=INSTRUMENTS[key]; const val=allocations[key]||0; const hasVal=val>0;
                const pct=totalInvested>0?Math.round((val/totalInvested)*100):0;
                const li=cfg.lockInYears??0; const locked=li===999||(li>0&&li>years);
                return (
                  <div key={key} className={`alloc-row ${hasVal?"has-value":""}`}>
                    <span className="alloc-emoji">{cfg.emoji}</span>
                    <div className="alloc-info">
                      <div className="alloc-label">{cfg.label}</div>
                      <div className="alloc-sub">{cfg.taxCategory}{locked?" · ⚠️ lock-in":""}</div>
                      {hasVal && pct>0 && <span className="alloc-pct-badge">{pct}% of portfolio</span>}
                    </div>
                    <div className="alloc-input-wrap">
                      <span className="alloc-prefix">₹</span>
                      <input type="number" className="alloc-input" value={val||""} placeholder="0" min={0}
                        onChange={e=>handleAlloc(key,Number(e.target.value)||0)}/>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Portfolio summary */}
          {totalInvested > 0 && (<>
            <div className="portfolio-summary">
              <div className="portfolio-summary-title">📊 Your portfolio · {fmtShort(totalInvested)} invested · {years} yrs</div>
              <div className="portfolio-summary-main">{fmtShort(totalPostTax)}</div>
              <div className="portfolio-summary-sub">Total post-tax value · your bracket</div>
              <div className="portfolio-summary-grid">
                <div className="ps-stat">
                  <div className="ps-stat-label">Nominal CAGR</div>
                  <div className={`ps-stat-value ${blendedNomCAGR>0.08?"good":blendedNomCAGR>0.05?"warn":"bad"}`}>{fmtPct(blendedNomCAGR)}</div>
                </div>
                <div className="ps-stat">
                  <div className="ps-stat-label">Real CAGR</div>
                  <div className={`ps-stat-value ${blendedRealCAGR>0.03?"good":blendedRealCAGR>0?"warn":"bad"}`}>{fmtPct(blendedRealCAGR)}</div>
                </div>
                <div className="ps-stat">
                  <div className="ps-stat-label">Total Gains</div>
                  <div className="ps-stat-value">{fmtShort(totalGains)}</div>
                </div>
                <div className="ps-stat">
                  <div className="ps-stat-label">Tax Paid</div>
                  <div className={`ps-stat-value ${totalTax/totalInvested>0.15?"bad":totalTax/totalInvested>0.08?"warn":"good"}`}>{fmtShort(totalTax)}</div>
                </div>
              </div>
              <AllocationBar allocations={allocations} totalInvested={totalInvested}/>
            </div>

            {/* Observations */}
            <ObservationsPanel observations={observations}/>

            {/* Per-instrument breakdown */}
            {activePortfolio.length > 0 && (<>
              <div className="section-heading" style={{marginTop:20}}>Breakdown by instrument</div>
              <div className="port-cards-grid">
                {activePortfolio.map(key=>{
                  const r=portfolioResults[key]; const cfg=INSTRUMENTS[key]; const amt=allocations[key]||0;
                  const pct=totalInvested>0?Math.round((amt/totalInvested)*100):0;
                  const returnShare=totalPostTax>0?Math.round(((r?.postTaxAtSlab||0)/totalPostTax)*100):0;
                  return (
                    <div key={key} className="port-card">
                      <div className="port-card-header">
                        <span style={{fontSize:20}}>{cfg.emoji}</span>
                        <span className="port-card-title">{cfg.label}</span>
                        <span className="port-card-alloc">{pct}% · {fmtShort(amt)}</span>
                      </div>
                      <div className="port-card-stats">
                        <div className="port-stat">
                          <div className="port-stat-label">Post-tax</div>
                          <div className="port-stat-value">{fmtShort(r?.postTaxAtSlab)}</div>
                        </div>
                        <div className="port-stat">
                          <div className="port-stat-label">Real CAGR</div>
                          <div className="port-stat-value">{fmtPct(r?.realCAGR)}</div>
                        </div>
                        <div className="port-stat">
                          <div className="port-stat-label">Tax paid</div>
                          <div className="port-stat-value">{fmtShort(r?.taxAtSlab)}</div>
                        </div>
                      </div>
                      <div style={{marginTop:8,fontSize:11,color:"var(--text3)"}}>
                        Generating {returnShare}% of portfolio returns from {pct}% allocation
                      </div>
                    </div>
                  );
                })}
              </div>
            </>)}
          </>)}

          {totalInvested === 0 && (
            <div style={{textAlign:"center",padding:"40px 20px",color:"var(--text3)"}}>
              <div style={{fontSize:40,marginBottom:12}}>🏗️</div>
              <div style={{fontSize:16,fontWeight:600,color:"var(--text2)",marginBottom:6}}>Start building your portfolio</div>
              <div style={{fontSize:13}}>Enter amounts above for each instrument you want to invest in. Results update instantly.</div>
            </div>
          )}
        </>)}

        {/* Disclaimer */}
        <div className="disclaimer">
          <strong>Disclaimer:</strong> For financial planning purposes only. Tax rules may change. Returns are not guaranteed. Not financial advice — consult a SEBI-registered advisor. FY {TAX_RULES.fy} rules. Surcharge excluded (applies above ₹50L income). Inflation assumed {(inflation*100).toFixed(0)}%.
        </div>
      </div>

      <div className="sticky-hint">
        FY {TAX_RULES.fy} · New Tax Regime · All returns post-tax · {(inflation*100).toFixed(0)}% inflation adjustment
      </div>
    </>
  );
}
