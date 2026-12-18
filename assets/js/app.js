/* 생활계산소 — 계산기 화면 바인딩 (calculators.js + 페이지 DOM) */
(function () {
  'use strict';

  var C = window.HubCalc;
  if (!C) return;

  function $(id) {
    return document.getElementById(id);
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function setHidden(el, hidden) {
    if (!el) return;
    el.classList.toggle('is-hidden', hidden);
  }

  function onInputs(ids, handler) {
    ids.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    });
  }

  /* ======================================================================
     1. 연봉 실수령액
     ====================================================================== */
  (function initSalary() {
    var annual = $('salary-annual');
    if (!annual) return;

    var nontax = $('salary-nontax');
    var dependents = $('salary-dependents');
    var emptyBox = $('salary-empty');
    var resultBox = $('salary-result');
    var tableBody = $('salary-table-body');
    var bracketList = [30000000, 40000000, 50000000, 60000000, 70000000, 80000000, 100000000, 150000000, 200000000];

    function renderTable() {
      if (!tableBody) return;
      var nonTax = C.toNumber(nontax ? nontax.value : 0);
      var deps = C.toNumber(dependents ? dependents.value : 1) || 1;
      var current = C.toNumber(annual.value);
      var rows = bracketList.map(function (value) {
        var r = C.salaryNet({ annualSalary: value, nonTaxableMonthly: nonTax, dependents: deps });
        var selected = Math.abs(value - current) < 1 ? ' class="is-selected"' : '';
        return (
          '<tr' + selected + '>' +
          '<td>' + C.formatWon(value) + '</td>' +
          '<td>' + C.formatWon(r.monthlyGross) + '</td>' +
          '<td>' + C.formatWon(r.insurance.total) + '</td>' +
          '<td>' + C.formatWon(r.monthlyIncomeTax + r.monthlyLocalTax) + '</td>' +
          '<td><strong>' + C.formatWon(r.monthlyNet) + '</strong></td>' +
          '<td>' + C.formatWon(r.annualNet) + '</td>' +
          '</tr>'
        );
      });
      tableBody.innerHTML = rows.join('');
    }

    function calc() {
      var annualValue = C.toNumber(annual.value);
      var nonTax = C.toNumber(nontax ? nontax.value : 0);
      var deps = C.toNumber(dependents ? dependents.value : 1) || 1;
      var hasValue = annualValue > 0;

      setHidden(emptyBox, hasValue);
      setHidden(resultBox, !hasValue);
      if (hasValue) {
        var r = C.salaryNet({ annualSalary: annualValue, nonTaxableMonthly: nonTax, dependents: deps });
        setText('salary-monthly-net', C.formatNumber(r.monthlyNet));
        setText('salary-annual-net', C.formatWon(r.annualNet));
        setText('salary-pension', C.formatWon(r.insurance.pension));
        setText('salary-health', C.formatWon(r.insurance.health));
        setText('salary-ltc', C.formatWon(r.insurance.ltc));
        setText('salary-employment', C.formatWon(r.insurance.employment));
        setText('salary-ins-total', C.formatWon(r.insurance.total));
        setText('salary-income-tax', C.formatWon(r.monthlyIncomeTax));
        setText('salary-local-tax', C.formatWon(r.monthlyLocalTax));
        setText('salary-deduction-total', C.formatWon(r.monthlyDeduction));
        setText('salary-effective-rate', C.formatPercent(r.effectiveRate, 1));
        setText('salary-gross-for-tax', C.formatWon(r.grossForTax));
        setText('salary-earned-deduction', C.formatWon(r.earnedDeduction));
        setText('salary-tax-base', C.formatWon(r.taxBase));
        setText('salary-calc-tax', C.formatWon(r.calcTax));
        setText('salary-tax-credit', C.formatWon(r.taxCredit));
        setText('salary-tax-method', r.taxMethod === 'insurance' ? '4대보험료 소득공제 적용' : '표준세액공제 13만 원 적용');
        setText('salary-tax-annual', C.formatWon(r.incomeTax));
        setText('salary-nontax-note', C.formatWon(r.nonTaxableMonthly));
      }
      renderTable();
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-salary-preset]'), function (btn) {
      btn.addEventListener('click', function () {
        annual.value = btn.getAttribute('data-salary-preset');
        calc();
      });
    });

    onInputs(['salary-annual', 'salary-nontax', 'salary-dependents'], calc);
    calc();
  })();

  /* ======================================================================
     2. 월세 세액공제
     ====================================================================== */
  (function initRentCredit() {
    var gross = $('rent-gross');
    if (!gross) return;

    var monthly = $('rent-monthly');
    var months = $('rent-months');
    var emptyBox = $('rent-empty');
    var resultBox = $('rent-result');
    var statusBadge = $('rent-status');
    var noteBox = $('rent-note');

    function calc() {
      var grossValue = C.toNumber(gross.value);
      var monthlyValue = C.toNumber(monthly ? monthly.value : 0);
      var monthValue = C.toNumber(months ? months.value : 12) || 12;
      var hasValue = grossValue > 0 && monthlyValue > 0;

      setHidden(emptyBox, hasValue);
      setHidden(resultBox, !hasValue);
      if (hasValue) {
        var r = C.rentTaxCredit({ grossSalary: grossValue, monthlyRent: monthlyValue, months: monthValue });
        setText('rent-credit', C.formatNumber(r.credit));
        setText('rent-rate', r.eligible ? Math.round(r.rate * 100) + '%' : '-');
        setText('rent-annual-rent', C.formatWon(r.annualRent));
        setText('rent-capped', C.formatWon(r.cappedRent));
        setText('rent-monthly-equiv', C.formatWon(r.monthlyEquivalent));
        setText('rent-max-credit', C.formatWon(Math.floor(C.WELFARE_LIMIT * (r.rate || 0.15))));
        setText('rent-limit', C.formatWon(r.limit));
        if (statusBadge) {
          if (r.bracket === 'low') {
            statusBadge.textContent = '총급여 5,500만 원 이하 · 17%';
            statusBadge.className = 'badge ok';
          } else if (r.bracket === 'mid') {
            statusBadge.textContent = '총급여 5,500만~8,000만 원 · 15%';
            statusBadge.className = 'badge primary';
          } else {
            statusBadge.textContent = '총급여 8,000만 원 초과 · 대상 아님';
            statusBadge.className = 'badge danger';
          }
        }
        if (noteBox) {
          if (!r.eligible) {
            noteBox.className = 'callout danger';
            noteBox.innerHTML =
              '<strong>총급여 8,000만 원을 넘으면 월세 세액공제 대상이 아닙니다.</strong> ' +
              '다만 무주택 세대주라면 월세 현금영수증을 발급받아 소득공제(총급여 25% 초과분의 15%)를 받을 수 있습니다.';
          } else if (r.limitReached) {
            noteBox.className = 'callout warn';
            noteBox.innerHTML =
              '<strong>연간 월세가 1,000만 원을 넘어 한도가 적용되었습니다.</strong> ' +
              '공제 대상 월세는 연 ' + C.formatWon(r.limit) + '까지이며, 최대 공제액은 ' +
              C.formatWon(Math.floor(r.limit * r.rate)) + '입니다.';
          } else {
            noteBox.className = 'callout ok';
            noteBox.innerHTML =
              '<strong>공제 대상입니다.</strong> 연간 월세 ' + C.formatWon(r.annualRent) +
              '의 ' + Math.round(r.rate * 100) + '%인 ' + C.formatWon(r.credit) +
              '을 세액에서 공제받을 수 있습니다. (산출세액이 공제액보다 많아야 실제 환급됩니다.)';
          }
        }
      }
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-rent-preset]'), function (btn) {
      btn.addEventListener('click', function () {
        gross.value = btn.getAttribute('data-rent-preset');
        calc();
      });
    });

    onInputs(['rent-gross', 'rent-monthly', 'rent-months'], calc);
    calc();
  })();

  /* ======================================================================
     3. 퇴직금
     ====================================================================== */
  (function initSeverance() {
    var hire = $('sev-hire');
    if (!hire) return;

    var leave = $('sev-leave');
    var pay = $('sev-pay');
    var days = $('sev-days');
    var emptyBox = $('sev-empty');
    var resultBox = $('sev-result');
    var warnBox = $('sev-warning');

    function calc() {
      var hasValue = Boolean(hire.value && leave.value && C.toNumber(pay.value) > 0);
      setHidden(emptyBox, hasValue);
      setHidden(resultBox, !hasValue);

      if (warnBox) {
        warnBox.className = 'callout warn is-hidden';
        warnBox.innerHTML = '';
      }

      if (hasValue) {
        var r = C.severance({
          hireDate: hire.value,
          leaveDate: leave.value,
          last3MonthsPay: C.toNumber(pay.value),
          last3MonthsDays: C.toNumber(days ? days.value : 0)
        });
        if (!r || r.error) {
          setHidden(resultBox, true);
          setHidden(emptyBox, false);
          if (emptyBox) emptyBox.textContent = '퇴사일이 입사일보다 빠릅니다. 날짜를 다시 확인해 주세요.';
          return;
        }
        if (emptyBox) {
          emptyBox.textContent = '입사일·퇴사일과 최근 3개월 임금 총액을 입력하면 퇴직금이 자동으로 계산됩니다.';
        }
        setText('sev-amount', C.formatNumber(r.amount));
        setText('sev-amount-dup', C.formatWon(r.amount));
        setText('sev-service-days', C.formatNumber(r.serviceDays) + '일');
        setText('sev-service-period', r.years + '년 ' + r.remainderDays + '일');
        setText('sev-days3', C.formatNumber(r.days3) + '일' + (r.usedManualDays ? ' (직접 입력)' : ' (자동 계산)'));
        setText('sev-daily', C.formatWon(Math.floor(r.dailyAvg)));
        setText('sev-monthly', C.formatWon(Math.floor(r.monthlyAvg)));
        if (days && !days.value) {
          days.placeholder = String(r.autoDays3);
        }

        if (!r.eligible) {
          if (warnBox) {
            warnBox.className = 'callout danger';
            warnBox.innerHTML =
              '<strong>재직기간이 1년(' + C.formatNumber(r.serviceDays) + '일)미만입니다.</strong> ' +
              '근로자퇴직급여 보장법상 법정 퇴직금은 1년 이상 계속 근로한 경우에 지급됩니다. ' +
              '참고 계산액은 ' + C.formatWon(r.referenceAmount) + '입니다.';
          }
        }
        if (r.eligible) {
          setText('sev-note', '1일 평균임금 ' + C.formatWon(Math.floor(r.dailyAvg)) + ' × 30일 × (' + C.formatNumber(r.serviceDays) + '일 ÷ 365일)');
        }
      }
    }

    onInputs(['sev-hire', 'sev-leave', 'sev-pay', 'sev-days'], calc);
    calc();
  })();

  /* ======================================================================
     4. 대출 이자
     ====================================================================== */
  (function initLoan() {
    var principal = $('loan-principal');
    if (!principal) return;

    var rate = $('loan-rate');
    var months = $('loan-months');
    var method = $('loan-method');
    var emptyBox = $('loan-empty');
    var resultBox = $('loan-result');
    var compareBody = $('loan-compare-body');
    var yearBody = $('loan-year-body');
    var monthBody = $('loan-month-body');
    var monthWrap = $('loan-month-wrap');
    var monthToggle = $('loan-month-toggle');
    var monthShown = false;

    function paymentText(calc) {
      if (!calc) return '-';
      if (calc.method === 'equalPayment') return C.formatWon(Math.round(calc.firstPayment));
      if (calc.method === 'equalPrincipal') return C.formatWon(Math.round(calc.firstPayment)) + ' → ' + C.formatWon(Math.round(calc.lastPayment));
      return '월 ' + C.formatWon(Math.round(calc.firstPayment)) + ' + 만기 ' + C.formatWon(calc.principal);
    }

    function render() {
      var p = C.toNumber(principal.value);
      var r = C.toNumber(rate.value);
      var m = C.toNumber(months.value);
      var hasValue = p > 0 && m > 0;
      setHidden(emptyBox, hasValue);
      setHidden(resultBox, !hasValue);
      if (!hasValue) {
        if (compareBody) compareBody.innerHTML = '';
        if (yearBody) yearBody.innerHTML = '';
        if (monthBody) monthBody.innerHTML = '';
        return;
      }

      var compare = C.loanCompare({ principal: p, annualRate: r, months: m });
      var selectedKey = method ? method.value : 'equalPayment';
      var selected = compare[selectedKey] || compare.equalPayment;

      var label = $('loan-main-label');
      if (label) {
        label.textContent = selectedKey === 'equalPayment' ? '월 상환액 (매월 동일)' : selectedKey === 'equalPrincipal' ? '첫 달 상환액' : '매월 이자';
      }
      setText('loan-main-payment', C.formatNumber(Math.round(selectedKey === 'bullet' ? selected.firstPayment : selected.firstPayment)));
      setText('loan-total-interest', C.formatWon(Math.round(selected.totalInterest)));
      setText('loan-total-payment', C.formatWon(Math.round(selected.totalPayment)));
      setText('loan-first-last', selectedKey === 'equalPrincipal'
        ? C.formatWon(Math.round(selected.lastPayment)) + ' (마지막 달)'
        : selectedKey === 'bullet'
          ? C.formatWon(Math.round(selected.lastPayment)) + ' (만기 원금 포함)'
          : C.formatWon(Math.round(selected.firstPayment)) + ' (매월 동일)');
      setText('loan-avg-payment', C.formatWon(Math.round(selected.averagePayment)));

      // 비교 표
      if (compareBody) {
        var order = ['equalPayment', 'equalPrincipal', 'bullet'];
        compareBody.innerHTML = order.map(function (key) {
          var c = compare[key];
          var sel = key === selectedKey ? ' class="is-selected"' : '';
          return (
            '<tr' + sel + '>' +
            '<td>' + C.LOAN_METHODS[key] + '</td>' +
            '<td>' + paymentText(c) + '</td>' +
            '<td>' + C.formatWon(Math.round(c.totalInterest)) + '</td>' +
            '<td>' + C.formatWon(Math.round(c.totalPayment)) + '</td>' +
            '</tr>'
          );
        }).join('');
      }

      // 연차별 요약
      var years = C.yearlySchedule(selected.schedule);
      if (yearBody) {
        yearBody.innerHTML = years.map(function (y) {
          return (
            '<tr>' +
            '<td>' + y.year + '년차</td>' +
            '<td>' + C.formatWon(Math.round(y.principal)) + '</td>' +
            '<td>' + C.formatWon(Math.round(y.interest)) + '</td>' +
            '<td>' + C.formatWon(Math.round(y.payment)) + '</td>' +
            '<td>' + C.formatWon(Math.round(y.balance)) + '</td>' +
            '</tr>'
          );
        }).join('');
      }

      // 월별 상세
      if (monthBody) {
        monthBody.innerHTML = selected.schedule.map(function (row) {
          return (
            '<tr>' +
            '<td>' + row.month + '회차</td>' +
            '<td>' + C.formatWon(Math.round(row.payment)) + '</td>' +
            '<td>' + C.formatWon(Math.round(row.principal)) + '</td>' +
            '<td>' + C.formatWon(Math.round(row.interest)) + '</td>' +
            '<td>' + C.formatWon(Math.round(row.balance)) + '</td>' +
            '</tr>'
          );
        }).join('');
      }
      if (monthWrap) monthWrap.classList.toggle('is-hidden', !monthShown);
      if (monthToggle) monthToggle.textContent = monthShown ? '월별 상세 접기' : '월별 상세 보기';
    }

    if (monthToggle && monthWrap) {
      monthToggle.addEventListener('click', function () {
        monthShown = !monthShown;
        monthWrap.classList.toggle('is-hidden', !monthShown);
        monthToggle.textContent = monthShown ? '월별 상세 접기' : '월별 상세 보기';
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-loan-preset]'), function (btn) {
      btn.addEventListener('click', function () {
        principal.value = btn.getAttribute('data-loan-preset');
        render();
      });
    });

    onInputs(['loan-principal', 'loan-rate', 'loan-months', 'loan-method'], render);
    render();
  })();

  /* ======================================================================
     5. 전월세 전환율
     ====================================================================== */
  (function initJeonse() {
    var modeSelect = $('jeonse-mode');
    if (!modeSelect) return;

    var jeonse = $('jeonse-jeonse');
    var deposit = $('jeonse-deposit');
    var monthly = $('jeonse-monthly');
    var rate = $('jeonse-rate');
    var baseRate = $('jeonse-baserate');
    var emptyBox = $('jeonse-empty');
    var resultBox = $('jeonse-result');

    function syncFields() {
      var mode = modeSelect.value;
      Array.prototype.forEach.call(document.querySelectorAll('[data-jmode]'), function (el) {
        var modes = el.getAttribute('data-jmode').split(' ');
        el.classList.toggle('is-hidden', modes.indexOf(mode) === -1);
      });
    }

    function calc() {
      var mode = modeSelect.value;
      var input = {
        mode: mode,
        jeonseDeposit: C.toNumber(jeonse ? jeonse.value : 0),
        monthlyDeposit: C.toNumber(deposit ? deposit.value : 0),
        monthlyRent: C.toNumber(monthly ? monthly.value : 0),
        rate: C.toNumber(rate ? rate.value : 0),
        baseRate: baseRate && baseRate.value !== '' ? C.toNumber(baseRate.value) : 3.25
      };
      var r = C.jeonseConversion(input);
      var hasValue = r && !r.error;
      setHidden(emptyBox, hasValue);
      setHidden(resultBox, !hasValue);
      if (!hasValue) return;

      if (mode === 'toMonthly') {
        setText('jeonse-main-label', '예상 월세');
        setText('jeonse-main-value', C.formatNumber(Math.floor(r.monthlyRent)));
        setText('jeonse-main-unit', '원 / 월');
        setText('jeonse-gap-label', '전환 대상 보증금 차액');
        setText('jeonse-gap', C.formatWon(r.gap));
        setText('jeonse-rate-out-label', '적용 전환율');
        setText('jeonse-rate-out', C.formatPercent(r.rate, 2));
        setText('jeonse-cap-monthly-label', '법정 상한 적용 시 최대 월세');
        setText('jeonse-cap-monthly', C.formatWon(Math.floor(r.capMonthlyRent)));
        setText('jeonse-annual-label', '연간 환산 월세');
        setText('jeonse-annual', C.formatWon(Math.floor(r.annualRent)) + ' / 년');
      } else if (mode === 'toJeonse') {
        setText('jeonse-main-label', '환산 전세보증금');
        setText('jeonse-main-value', C.formatNumber(Math.floor(r.jeonseDeposit)));
        setText('jeonse-main-unit', '원');
        setText('jeonse-gap-label', '월세를 보증금으로 환산한 금액');
        setText('jeonse-gap', C.formatWon(Math.floor(r.gap)));
        setText('jeonse-rate-out-label', '적용 전환율');
        setText('jeonse-rate-out', C.formatPercent(r.rate, 2));
        setText('jeonse-cap-monthly-label', '법정 상한 전환율(' + C.formatPercent(r.cap, 2) + ')에서 같은 월세의 전세보증금');
        var capMonthly = r.capMonthlyRent;
        var capJeonse = capMonthly > 0 ? r.monthlyDeposit + (r.monthlyRent * 12) / (r.cap / 100) : 0;
        setText('jeonse-cap-monthly', C.formatWon(Math.floor(capJeonse || 0)));
        setText('jeonse-annual-label', '연간 월세 납부액');
        setText('jeonse-annual', C.formatWon(Math.floor(r.monthlyRent * 12)) + ' / 년');
      } else {
        setText('jeonse-main-label', '전월세 전환율');
        setText('jeonse-main-value', (Math.round(r.rate * 100) / 100).toFixed(2));
        setText('jeonse-main-unit', '%');
        setText('jeonse-gap-label', '보증금 차액 (전세 − 월세 보증금)');
        setText('jeonse-gap', C.formatWon(r.gap));
        setText('jeonse-rate-out-label', '연간 월세 환산액');
        setText('jeonse-rate-out', C.formatWon(r.monthlyRent * 12));
        setText('jeonse-cap-monthly-label', '법정 상한 전환율 적용 시 최대 월세');
        setText('jeonse-cap-monthly', C.formatWon(Math.floor(r.capMonthlyRent)));
        setText('jeonse-annual-label', '법정 상한 기준');
        setText('jeonse-annual', '기준금리 ' + r.baseRate + '% + 2%p');
      }
      setText('jeonse-cap', '연 ' + C.formatPercent(r.cap, 2) + ' (기준금리 ' + r.baseRate + '% + 2%p)');
      var badge = $('jeonse-status');
      if (badge) {
        if (r.exceedsCap) {
          badge.textContent = '법정 상한 초과';
          badge.className = 'badge danger';
          setText('jeonse-note', '적용 전환율이 법정 상한(' + C.formatPercent(r.cap, 2) + ')을 넘습니다. 주택임대차보호법상 상한을 초과하는 약정은 그 초과 부분이 효력이 없습니다.');
        } else {
          badge.textContent = '법정 상한 이내';
          badge.className = 'badge ok';
          setText('jeonse-note', '적용 전환율이 법정 상한(' + C.formatPercent(r.cap, 2) + ') 이내입니다.');
        }
      }
    }

    modeSelect.addEventListener('change', function () {
      syncFields();
      calc();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-jpreset-rate]'), function (btn) {
      btn.addEventListener('click', function () {
        if (rate) rate.value = btn.getAttribute('data-jpreset-rate');
        calc();
      });
    });
    onInputs(['jeonse-jeonse', 'jeonse-deposit', 'jeonse-monthly', 'jeonse-rate', 'jeonse-baserate'], calc);
    syncFields();
    calc();
  })();

  /* ======================================================================
     6. 중개보수
     ====================================================================== */
  (function initBrokerage() {
    var typeSelect = $('brokerage-type');
    if (!typeSelect) return;

    var amount = $('brokerage-amount');
    var deposit = $('brokerage-deposit');
    var monthly = $('brokerage-monthly');
    var emptyBox = $('brokerage-empty');
    var resultBox = $('brokerage-result');

    function syncFields() {
      var type = typeSelect.value;
      Array.prototype.forEach.call(document.querySelectorAll('[data-btype]'), function (el) {
        var types = el.getAttribute('data-btype').split(' ');
        el.classList.toggle('is-hidden', types.indexOf(type) === -1);
      });
      var label = $('brokerage-amount-label');
      if (label) label.textContent = type === 'sale' ? '거래금액 (매매가)' : '전세보증금';
    }

    function calc() {
      var type = typeSelect.value;
      var r = C.brokerageFee({
        type: type,
        amount: C.toNumber(amount ? amount.value : 0),
        deposit: C.toNumber(deposit ? deposit.value : 0),
        monthlyRent: C.toNumber(monthly ? monthly.value : 0)
      });
      var hasValue = Boolean(r);
      setHidden(emptyBox, hasValue);
      setHidden(resultBox, !hasValue);
      if (!hasValue) return;

      setText('brokerage-fee', C.formatNumber(r.fee));
      setText('brokerage-deal', C.formatWon(r.dealAmount));
      setText('brokerage-basis', r.basis);
      setText('brokerage-rate', (r.rate * 100).toFixed(1) + '%');
      setText('brokerage-cap', r.cap != null ? C.formatWon(r.cap) : '한도 없음');
      setText('brokerage-vat', C.formatWon(r.vat));
      setText('brokerage-total', C.formatWon(r.totalWithVat));
      var capNote = $('brokerage-cap-note');
      if (capNote) {
        capNote.textContent = r.capApplied
          ? '거래금액 × 요율이 한도액(' + C.formatWon(r.cap) + ')을 넘어 한도액이 적용되었습니다.'
          : r.cap != null
            ? '거래금액 × 요율이 한도액(' + C.formatWon(r.cap) + ') 이하입니다.'
            : '이 구간에는 한도액이 없습니다.';
      }
    }

    typeSelect.addEventListener('change', function () {
      syncFields();
      calc();
    });
    onInputs(['brokerage-amount', 'brokerage-deposit', 'brokerage-monthly'], calc);
    syncFields();
    calc();
  })();
})();
