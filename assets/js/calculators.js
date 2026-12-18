/* ==========================================================================
   생활계산소 — 계산 로직 (순수 함수 모음, 2026년 기준 요율)
   모든 계산은 브라우저 안에서만 실행되며 외부로 전송되지 않습니다.
   ========================================================================== */
(function (global) {
  'use strict';

  /* 2026년 기준 요율 ------------------------------------------------------ */
  var RATES = {
    year: 2026,
    pensionEmployee: 0.0475, // 국민연금 근로자 부담 4.75% (총 9.5%)
    pensionMinBase: 410000, // 기준소득월액 하한 (2026.7 ~ 2027.6)
    pensionMaxBase: 6590000, // 기준소득월액 상한 (2026.7 ~ 2027.6)
    healthEmployee: 0.03595, // 건강보험 근로자 부담 3.595% (총 7.19%)
    healthMin: 10080, // 건강보험료 월 하한(근로자분)
    healthMax: 4591740, // 건강보험료 월 상한(근로자분)
    ltcRatio: 0.9448 / 7.19, // 장기요양보험료 = 건강보험료 × 0.9448% ÷ 7.19% (약 13.14%)
    employmentEmployee: 0.009, // 고용보험(실업급여) 근로자 부담 0.9%
    localTaxRate: 0.1 // 지방소득세 = 소득세 × 10%
  };

  var WELFARE_LIMIT = 10000000; // 월세 세액공제 연간 월세 한도 1,000만 원
  var RENT_CREDIT_HIGH = 0.17; // 총급여 5,500만 원 이하
  var RENT_CREDIT_LOW = 0.15; // 총급여 5,500만 원 초과 ~ 8,000만 원 이하

  function floor10(v) {
    // 부동소수점 오차(예: 3000000 * 0.009 = 26999.999…)를 보정
    return Math.floor(v / 10 + 1e-9) * 10;
  }

  function floorWon(v) {
    return Math.floor(v + 1e-6);
  }

  function floor1000(v) {
    return Math.floor(v / 1000) * 1000;
  }

  function toNumber(value) {
    if (typeof value === 'number') return isFinite(value) ? value : 0;
    var cleaned = String(value == null ? '' : value).replace(/[^0-9.\-]/g, '');
    var n = Number(cleaned);
    return isFinite(n) ? n : 0;
  }

  function clamp(v, lo, hi) {
    return Math.min(Math.max(v, lo), hi);
  }

  /* 숫자 포맷 -------------------------------------------------------------- */
  function formatNumber(n) {
    var v = Math.round(Number(n) || 0);
    var sign = v < 0 ? '-' : '';
    return sign + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatWon(n) {
    return formatNumber(n) + '원';
  }

  function formatPercent(v, digits) {
    var d = typeof digits === 'number' ? digits : 1;
    return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d) + '%';
  }

  /* 소득세 ---------------------------------------------------------------- */
  var BRACKETS = [
    { upTo: 14000000, rate: 0.06, subtract: 0 },
    { upTo: 50000000, rate: 0.15, subtract: 1260000 },
    { upTo: 88000000, rate: 0.24, subtract: 5760000 },
    { upTo: 150000000, rate: 0.35, subtract: 15440000 },
    { upTo: 300000000, rate: 0.38, subtract: 19940000 },
    { upTo: 500000000, rate: 0.4, subtract: 25940000 },
    { upTo: 1000000000, rate: 0.42, subtract: 35940000 },
    { upTo: Infinity, rate: 0.45, subtract: 65940000 }
  ];

  function incomeTaxForBase(taxBase) {
    if (!(taxBase > 0)) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (taxBase <= BRACKETS[i].upTo) {
        return Math.max(0, Math.floor(taxBase * BRACKETS[i].rate - BRACKETS[i].subtract));
      }
    }
    return 0;
  }

  // 근로소득공제 (총급여 구간별, 한도 2,000만 원)
  function earnedIncomeDeduction(gross) {
    if (!(gross > 0)) return 0;
    var d;
    if (gross <= 5000000) d = gross * 0.7;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.4;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.min(Math.floor(d), 20000000);
  }

  // 근로소득세액공제 한도 (총급여 기준)
  function earnedTaxCreditCap(gross) {
    if (gross <= 33000000) return 740000;
    if (gross <= 70000000) return Math.max(740000 - (gross - 33000000) * 0.008, 660000);
    if (gross <= 120000000) return Math.max(660000 - (gross - 70000000) * 0.5, 500000);
    return Math.max(500000 - (gross - 120000000) * 0.5, 200000);
  }

  // 근로소득세액공제 = min(산출세액의 55% 또는 71.5만+초과분 30%, 한도)
  function earnedTaxCredit(calcTax, gross) {
    if (!(calcTax > 0)) return 0;
    var credit = calcTax <= 1300000 ? calcTax * 0.55 : 715000 + (calcTax - 1300000) * 0.3;
    return Math.floor(Math.min(credit, earnedTaxCreditCap(gross)));
  }

  /* 4대보험 (근로자 부담, 월 기준) ----------------------------------------- */
  function insurance(monthlyTaxablePay) {
    var pay = Math.max(0, toNumber(monthlyTaxablePay));
    if (pay <= 0) {
      return { pensionBase: 0, pension: 0, health: 0, ltc: 0, employment: 0, total: 0 };
    }
    var pensionBase = clamp(floor1000(pay), RATES.pensionMinBase, RATES.pensionMaxBase);
    var pension = floor10(pensionBase * RATES.pensionEmployee);
    var health = floor10(clamp(pay * RATES.healthEmployee, RATES.healthMin, RATES.healthMax));
    var ltc = floor10(health * RATES.ltcRatio);
    var employment = floor10(pay * RATES.employmentEmployee);
    return {
      pensionBase: pensionBase,
      pension: pension,
      health: health,
      ltc: ltc,
      employment: employment,
      total: pension + health + ltc + employment
    };
  }

  /* 연봉 실수령액 ---------------------------------------------------------- */
  function salaryNet(input) {
    var annual = Math.max(0, Math.floor(toNumber(input && input.annualSalary)));
    var dependents = clamp(Math.floor(toNumber(input && input.dependents) || 1), 1, 10);
    var monthlyGross = Math.floor(annual / 12);
    var nonTaxableMonthly = clamp(
      Math.floor(toNumber(input && input.nonTaxableMonthly)),
      0,
      monthlyGross
    );
    var monthlyTaxable = Math.max(0, monthlyGross - nonTaxableMonthly);
    var ins = insurance(monthlyTaxable);
    var annualInsurance = ins.total * 12;
    var grossForTax = Math.max(0, annual - nonTaxableMonthly * 12); // 총급여

    var earnedDeduction = earnedIncomeDeduction(grossForTax);
    var earnedIncome = Math.max(0, grossForTax - earnedDeduction);
    var basicDeduction = 1500000 * dependents;
    var pensionAnnual = ins.pension * 12;
    var otherInsuranceAnnual = (ins.health + ins.ltc + ins.employment) * 12;

    // 방법 A: 4대보험료(국민연금·건강·장기요양·고용) 소득공제
    var baseA = Math.max(0, earnedIncome - basicDeduction - annualInsurance);
    var calcA = incomeTaxForBase(baseA);
    var creditA = earnedTaxCredit(calcA, grossForTax);
    var taxA = Math.max(0, calcA - creditA);

    // 방법 B: 표준세액공제 13만 원 (국민연금만 소득공제)
    var baseB = Math.max(0, earnedIncome - basicDeduction - pensionAnnual);
    var calcB = incomeTaxForBase(baseB);
    var creditB = earnedTaxCredit(calcB, grossForTax);
    var taxB = Math.max(0, calcB - creditB - 130000);

    var useA = taxA <= taxB;
    var incomeTax = useA ? taxA : taxB;
    var localTax = floorWon(incomeTax * RATES.localTaxRate);

    var monthlyIncomeTax = Math.floor(incomeTax / 12);
    var monthlyLocalTax = Math.floor(localTax / 12);
    var monthlyNet = Math.max(0, monthlyGross - ins.total - monthlyIncomeTax - monthlyLocalTax);
    var annualNet = monthlyNet * 12;

    return {
      annualSalary: annual,
      monthlyGross: monthlyGross,
      nonTaxableMonthly: nonTaxableMonthly,
      monthlyTaxable: monthlyTaxable,
      dependents: dependents,
      insurance: ins,
      annualInsurance: annualInsurance,
      grossForTax: grossForTax,
      earnedDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      basicDeduction: basicDeduction,
      taxBase: useA ? baseA : baseB,
      calcTax: useA ? calcA : calcB,
      taxCredit: useA ? creditA : creditB,
      standardCredit: useA ? 0 : 130000,
      taxMethod: useA ? 'insurance' : 'standard',
      incomeTax: incomeTax,
      localTax: localTax,
      annualTax: incomeTax + localTax,
      monthlyIncomeTax: monthlyIncomeTax,
      monthlyLocalTax: monthlyLocalTax,
      monthlyDeduction: ins.total + monthlyIncomeTax + monthlyLocalTax,
      monthlyNet: monthlyNet,
      annualNet: annualNet,
      effectiveRate: annual > 0 ? ((annual - annualNet) / annual) * 100 : 0
    };
  }

  /* 월세 세액공제 ---------------------------------------------------------- */
  function rentTaxCredit(input) {
    var gross = Math.max(0, toNumber(input && input.grossSalary));
    var monthlyRent = Math.max(0, toNumber(input && input.monthlyRent));
    var months = clamp(Math.floor(toNumber(input && input.months) || 12), 1, 12);
    var annualRent = Math.floor(monthlyRent * months);
    var eligible = gross > 0 && gross <= 80000000;
    var rate = 0;
    var bracket = 'out';
    if (gross > 0 && gross <= 55000000) {
      rate = RENT_CREDIT_HIGH;
      bracket = 'low';
    } else if (gross > 55000000 && gross <= 80000000) {
      rate = RENT_CREDIT_LOW;
      bracket = 'mid';
    }
    var cappedRent = eligible ? Math.min(annualRent, WELFARE_LIMIT) : 0;
    var credit = eligible ? floorWon(cappedRent * rate) : 0;
    return {
      grossSalary: gross,
      monthlyRent: monthlyRent,
      months: months,
      annualRent: annualRent,
      eligible: eligible,
      rate: rate,
      bracket: bracket,
      limit: WELFARE_LIMIT,
      limitReached: annualRent > WELFARE_LIMIT,
      cappedRent: cappedRent,
      credit: credit,
      maxCredit: Math.floor(WELFARE_LIMIT * (rate || RENT_CREDIT_LOW)),
      monthlyEquivalent: Math.floor(credit / 12)
    };
  }

  /* 날짜 유틸 -------------------------------------------------------------- */
  function parseDate(value) {
    if (!value) return null;
    var parts = String(value).split('-');
    if (parts.length !== 3) return null;
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    var d = Number(parts[2]);
    if (!y || !m || !d) return null;
    var date = new Date(y, m - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
    return date;
  }

  function dayNumber(date) {
    return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  }

  function daysBetween(start, end) {
    return dayNumber(end) - dayNumber(start);
  }

  function addDays(date, n) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
  }

  function subMonthsClamped(date, months) {
    var y = date.getFullYear();
    var m = date.getMonth() - months;
    var d = date.getDate();
    var lastDay = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(d, lastDay));
  }

  function monthsBetween(start, end) {
    var months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
    if (end.getDate() < start.getDate()) months -= 1;
    return Math.max(0, months);
  }

  /* 퇴직금 ---------------------------------------------------------------- */
  function severance(input) {
    var hire = parseDate(input && input.hireDate);
    var leave = parseDate(input && input.leaveDate);
    var pay = Math.max(0, toNumber(input && input.last3MonthsPay));
    var manualDays = Math.floor(toNumber(input && input.last3MonthsDays));
    if (!hire || !leave) return null;

    var serviceDays = daysBetween(hire, leave) + 1; // 입사일·퇴사일 포함
    if (serviceDays <= 0) return { error: 'invalid-range' };

    // 퇴사일 기준 직전 3개월(퇴사일 포함) 일수 자동 계산
    var start3 = addDays(subMonthsClamped(leave, 3), 1);
    var autoDays3 = daysBetween(start3, leave) + 1;
    var days3 = manualDays > 0 ? manualDays : autoDays3;
    var dailyAvg = days3 > 0 ? pay / days3 : 0;
    var monthlyAvg = dailyAvg * 30;
    var eligible = serviceDays >= 365;
    var amount = eligible ? Math.floor(monthlyAvg * (serviceDays / 365)) : 0;

    var years = Math.floor(serviceDays / 365);
    var remainder = serviceDays % 365;

    return {
      serviceDays: serviceDays,
      years: years,
      remainderDays: remainder,
      serviceMonths: monthsBetween(hire, leave),
      autoDays3: autoDays3,
      days3: days3,
      usedManualDays: manualDays > 0,
      last3MonthsPay: pay,
      dailyAvg: dailyAvg,
      monthlyAvg: monthlyAvg,
      eligible: eligible,
      amount: amount,
      referenceAmount: Math.floor(monthlyAvg * (serviceDays / 365)),
      hireDate: input.hireDate,
      leaveDate: input.leaveDate
    };
  }

  /* 대출 이자 -------------------------------------------------------------- */
  var LOAN_METHODS = {
    equalPayment: '원리금균등상환',
    equalPrincipal: '원금균등상환',
    bullet: '만기일시상환'
  };

  function loanCalc(input) {
    var principal = Math.max(0, toNumber(input && input.principal));
    var annualRate = Math.max(0, toNumber(input && input.annualRate));
    var months = Math.floor(toNumber(input && input.months));
    var method = (input && input.method) || 'equalPayment';
    if (!(principal > 0) || !(months > 0)) return null;

    var r = annualRate / 100 / 12;
    var schedule = [];
    var i;
    var balance = principal;

    if (method === 'equalPayment') {
      var payment = r > 0 ? (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1) : principal / months;
      for (i = 1; i <= months; i++) {
        var interest = balance * r;
        var principalPart = i === months ? balance : payment - interest;
        if (principalPart < 0) principalPart = 0;
        balance = Math.max(0, balance - principalPart);
        schedule.push({
          month: i,
          payment: principalPart + interest,
          principal: principalPart,
          interest: interest,
          balance: balance
        });
      }
    } else if (method === 'equalPrincipal') {
      var fixedPrincipal = principal / months;
      for (i = 1; i <= months; i++) {
        var intPart = balance * r;
        var principalFixed = i === months ? balance : fixedPrincipal;
        balance = Math.max(0, balance - principalFixed);
        schedule.push({
          month: i,
          payment: principalFixed + intPart,
          principal: principalFixed,
          interest: intPart,
          balance: balance
        });
      }
    } else {
      for (i = 1; i <= months; i++) {
        var onlyInterest = principal * r;
        var isLast = i === months;
        schedule.push({
          month: i,
          payment: isLast ? principal + onlyInterest : onlyInterest,
          principal: isLast ? principal : 0,
          interest: onlyInterest,
          balance: isLast ? 0 : principal
        });
      }
    }

    var totalInterest = 0;
    var totalPayment = 0;
    for (i = 0; i < schedule.length; i++) {
      totalInterest += schedule[i].interest;
      totalPayment += schedule[i].payment;
    }

    return {
      method: method,
      methodName: LOAN_METHODS[method] || method,
      principal: principal,
      annualRate: annualRate,
      months: months,
      monthlyRate: r,
      firstPayment: schedule[0].payment,
      lastPayment: schedule[schedule.length - 1].payment,
      averagePayment: totalPayment / months,
      totalInterest: totalInterest,
      totalPayment: totalPayment,
      schedule: schedule
    };
  }

  function loanCompare(input) {
    var methods = ['equalPayment', 'equalPrincipal', 'bullet'];
    var out = {};
    methods.forEach(function (m) {
      var copy = {
        principal: input.principal,
        annualRate: input.annualRate,
        months: input.months,
        method: m
      };
      out[m] = loanCalc(copy);
    });
    return out;
  }

  function yearlySchedule(schedule) {
    var years = [];
    for (var i = 0; i < schedule.length; i++) {
      var idx = Math.floor(i / 12);
      if (!years[idx]) {
        years[idx] = { year: idx + 1, principal: 0, interest: 0, payment: 0, balance: 0 };
      }
      years[idx].principal += schedule[i].principal;
      years[idx].interest += schedule[i].interest;
      years[idx].payment += schedule[i].payment;
      years[idx].balance = schedule[i].balance;
    }
    return years;
  }

  /* 전월세 전환율 ---------------------------------------------------------- */
  function legalConversionCap(baseRate) {
    var base = toNumber(baseRate);
    return Math.min(10, base + 2);
  }

  function jeonseConversion(input) {
    var mode = (input && input.mode) || 'toMonthly';
    var jeonseDeposit = Math.max(0, toNumber(input && input.jeonseDeposit));
    var monthlyDeposit = Math.max(0, toNumber(input && input.monthlyDeposit));
    var monthlyRent = Math.max(0, toNumber(input && input.monthlyRent));
    var rate = Math.max(0, toNumber(input && input.rate));
    var baseRate = input && input.baseRate != null && input.baseRate !== '' ? toNumber(input.baseRate) : 3.25;
    var cap = legalConversionCap(baseRate);

    if (mode === 'toMonthly') {
      var gap = jeonseDeposit - monthlyDeposit;
      if (!(jeonseDeposit > 0) || gap <= 0 || !(rate > 0)) return { error: 'invalid' };
      var monthly = (gap * (rate / 100)) / 12;
      var capMonthly = (gap * (cap / 100)) / 12;
      return {
        mode: mode,
        gap: gap,
        rate: rate,
        monthlyRent: monthly,
        annualRent: monthly * 12,
        cap: cap,
        baseRate: baseRate,
        capMonthlyRent: capMonthly,
        exceedsCap: rate > cap + 1e-9,
        jeonseDeposit: jeonseDeposit,
        monthlyDeposit: monthlyDeposit
      };
    }

    if (mode === 'toJeonse') {
      if (!(monthlyRent > 0) || !(rate > 0)) return { error: 'invalid' };
      var converted = (monthlyRent * 12) / (rate / 100);
      var jeonse = monthlyDeposit + converted;
      var capMonthly = (converted * (cap / 100)) / 12;
      return {
        mode: mode,
        gap: converted,
        rate: rate,
        jeonseDeposit: jeonse,
        monthlyRent: monthlyRent,
        monthlyDeposit: monthlyDeposit,
        cap: cap,
        baseRate: baseRate,
        capMonthlyRent: capMonthly,
        exceedsCap: rate > cap + 1e-9
      };
    }

    // 전환율 직접 계산
    var depositGap = jeonseDeposit - monthlyDeposit;
    if (!(jeonseDeposit > 0) || depositGap <= 0 || !(monthlyRent > 0)) return { error: 'invalid' };
    var calculated = ((monthlyRent * 12) / depositGap) * 100;
    return {
      mode: 'rate',
      gap: depositGap,
      rate: calculated,
      monthlyRent: monthlyRent,
      jeonseDeposit: jeonseDeposit,
      monthlyDeposit: monthlyDeposit,
      cap: cap,
      baseRate: baseRate,
      capMonthlyRent: (depositGap * (cap / 100)) / 12,
      exceedsCap: calculated > cap + 1e-9
    };
  }

  /* 중개보수 -------------------------------------------------------------- */
  var BROKERAGE_SALE = [
    { upTo: 50000000, rate: 0.006, cap: 250000 },
    { upTo: 200000000, rate: 0.005, cap: 800000 },
    { upTo: 900000000, rate: 0.004, cap: null },
    { upTo: 1200000000, rate: 0.005, cap: null },
    { upTo: 1500000000, rate: 0.006, cap: null },
    { upTo: Infinity, rate: 0.007, cap: null }
  ];

  var BROKERAGE_LEASE = [
    { upTo: 50000000, rate: 0.005, cap: 200000 },
    { upTo: 100000000, rate: 0.004, cap: 300000 },
    { upTo: 600000000, rate: 0.003, cap: null },
    { upTo: 1200000000, rate: 0.004, cap: null },
    { upTo: 1500000000, rate: 0.005, cap: null },
    { upTo: Infinity, rate: 0.006, cap: null }
  ];

  function brokerageFee(input) {
    var type = (input && input.type) || 'sale'; // sale | lease | monthly
    var amount = Math.max(0, toNumber(input && input.amount));
    var deposit = Math.max(0, toNumber(input && input.deposit));
    var monthlyRent = Math.max(0, toNumber(input && input.monthlyRent));

    var basis = '';
    var dealAmount = amount;

    if (type === 'monthly') {
      if (!(deposit > 0 || monthlyRent > 0)) return null;
      var by100 = deposit + monthlyRent * 100;
      if (by100 < 50000000) {
        dealAmount = deposit + monthlyRent * 70;
        basis = '보증금 + 월세 × 70 (보증금 + 월세 × 100이 5천만 원 미만)';
      } else {
        dealAmount = by100;
        basis = '보증금 + 월세 × 100';
      }
    } else {
      if (!(amount > 0)) return null;
      basis = type === 'sale' ? '거래금액(매매가)' : '전세보증금';
    }

    var table = type === 'sale' ? BROKERAGE_SALE : BROKERAGE_LEASE;
    var row = table[table.length - 1];
    for (var i = 0; i < table.length; i++) {
      if (dealAmount < table[i].upTo) {
        row = table[i];
        break;
      }
    }
    var rawFee = dealAmount * row.rate;
    var capped = row.cap != null && rawFee > row.cap + 1e-6;
    var fee = capped ? row.cap : floorWon(rawFee);
    var vat = floorWon(fee * 0.1);

    return {
      type: type,
      dealAmount: dealAmount,
      basis: basis,
      rate: row.rate,
      cap: row.cap,
      capApplied: capped,
      fee: fee,
      vat: vat,
      totalWithVat: fee + vat
    };
  }

  /* 내보내기 -------------------------------------------------------------- */
  global.HubCalc = {
    RATES: RATES,
    WELFARE_LIMIT: WELFARE_LIMIT,
    formatNumber: formatNumber,
    formatWon: formatWon,
    formatPercent: formatPercent,
    toNumber: toNumber,
    incomeTaxForBase: incomeTaxForBase,
    earnedIncomeDeduction: earnedIncomeDeduction,
    earnedTaxCreditCap: earnedTaxCreditCap,
    earnedTaxCredit: earnedTaxCredit,
    insurance: insurance,
    salaryNet: salaryNet,
    rentTaxCredit: rentTaxCredit,
    severance: severance,
    loanCalc: loanCalc,
    loanCompare: loanCompare,
    yearlySchedule: yearlySchedule,
    LOAN_METHODS: LOAN_METHODS,
    legalConversionCap: legalConversionCap,
    jeonseConversion: jeonseConversion,
    brokerageFee: brokerageFee,
    parseDate: parseDate,
    daysBetween: daysBetween
  };
})(typeof window !== 'undefined' ? window : this);
