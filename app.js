(function () {
  "use strict";

  var STORAGE_KEY = "tobacco-trade-quote-app:v1";

  var DEFAULT_STATE = {
    rates: {
      USD: 1,
      HKD: 7.8,
      CNY: 7.2,
      AUD: 1.52,
      EUR: 0.92,
      GBP: 0.79,
      JPY: 155
    },
    history: []
  };

  var state = loadState();
  var elements = {};

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    cacheElements();
    bindEvents();
    setToday();
    renderCurrencies();
    renderRates();
    updateQuotePreview();
    renderHistory();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("service-worker.js").catch(function () {
        setStorageStatus("离线缓存未启用");
      });
    }
  }

  function cacheElements() {
    elements.tabs = document.querySelectorAll(".tab");
    elements.views = document.querySelectorAll(".view");
    elements.storageStatus = document.getElementById("storageStatus");
    elements.quoteForm = document.getElementById("quoteForm");
    elements.skuInput = document.getElementById("skuInput");
    elements.supplierInput = document.getElementById("supplierInput");
    elements.dateInput = document.getElementById("dateInput");
    elements.casePriceInput = document.getElementById("casePriceInput");
    elements.marginRateInput = document.getElementById("marginRateInput");
    elements.salePriceInput = document.getElementById("salePriceInput");
    elements.currencyInput = document.getElementById("currencyInput");
    elements.stripsPerCaseInput = document.getElementById("stripsPerCaseInput");
    elements.casesPerContainerInput = document.getElementById("casesPerContainerInput");
    elements.profitCasesInput = document.getElementById("profitCasesInput");
    elements.notesInput = document.getElementById("notesInput");
    elements.clearFormBtn = document.getElementById("clearFormBtn");
    elements.quoteSummary = document.getElementById("quoteSummary");
    elements.casePricePrimary = document.getElementById("casePricePrimary");
    elements.stripPricePrimary = document.getElementById("stripPricePrimary");
    elements.containerPricePrimary = document.getElementById("containerPricePrimary");
    elements.totalProfitPrimary = document.getElementById("totalProfitPrimary");
    elements.profitNote = document.getElementById("profitNote");
    elements.conversionTable = document.getElementById("conversionTable");
    elements.historySearch = document.getElementById("historySearch");
    elements.monthFilter = document.getElementById("monthFilter");
    elements.historyCurrency = document.getElementById("historyCurrency");
    elements.historyCount = document.getElementById("historyCount");
    elements.historyInsights = document.getElementById("historyInsights");
    elements.historyTable = document.getElementById("historyTable");
    elements.exportCsvBtn = document.getElementById("exportCsvBtn");
    elements.clearHistoryBtn = document.getElementById("clearHistoryBtn");
    elements.ratesGrid = document.getElementById("ratesGrid");
    elements.addCurrencyForm = document.getElementById("addCurrencyForm");
    elements.newCurrencyCode = document.getElementById("newCurrencyCode");
    elements.newCurrencyRate = document.getElementById("newCurrencyRate");
    elements.rateRowTemplate = document.getElementById("rateRowTemplate");
  }

  function bindEvents() {
    elements.tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        showView(tab.dataset.view);
      });
    });

    [
      elements.skuInput,
      elements.supplierInput,
      elements.dateInput,
      elements.currencyInput,
      elements.stripsPerCaseInput,
      elements.casesPerContainerInput,
      elements.profitCasesInput,
      elements.notesInput
    ].forEach(function (input) {
      input.addEventListener("input", updateQuotePreview);
      input.addEventListener("change", updateQuotePreview);
    });

    [elements.casePriceInput, elements.marginRateInput].forEach(function (input) {
      input.addEventListener("input", function () {
        syncSalePriceFromMargin();
        updateQuotePreview();
      });
      input.addEventListener("change", function () {
        syncSalePriceFromMargin();
        updateQuotePreview();
      });
    });

    elements.salePriceInput.addEventListener("input", function () {
      syncMarginFromSalePrice();
      updateQuotePreview();
    });
    elements.salePriceInput.addEventListener("change", function () {
      syncMarginFromSalePrice();
      updateQuotePreview();
    });

    elements.quoteForm.addEventListener("submit", saveQuote);
    elements.clearFormBtn.addEventListener("click", clearForm);
    elements.historySearch.addEventListener("input", renderHistory);
    elements.monthFilter.addEventListener("input", renderHistory);
    elements.historyCurrency.addEventListener("change", renderHistory);
    elements.exportCsvBtn.addEventListener("click", exportCsv);
    elements.clearHistoryBtn.addEventListener("click", clearHistory);
    elements.addCurrencyForm.addEventListener("submit", addCurrency);
  }

  function loadState() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!saved || typeof saved !== "object") {
        return clone(DEFAULT_STATE);
      }

      return {
        rates: Object.assign({}, DEFAULT_STATE.rates, saved.rates || {}),
        history: Array.isArray(saved.history) ? saved.history : []
      };
    } catch (error) {
      return clone(DEFAULT_STATE);
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setStorageStatus("已保存 " + new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }));
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function setToday() {
    if (!elements.dateInput.value) {
      elements.dateInput.value = new Date().toISOString().slice(0, 10);
    }
  }

  function showView(viewName) {
    elements.tabs.forEach(function (tab) {
      tab.classList.toggle("is-active", tab.dataset.view === viewName);
    });

    elements.views.forEach(function (view) {
      view.classList.toggle("is-active", view.id === "view-" + viewName);
    });
  }

  function renderCurrencies() {
    var currencies = getCurrencies();
    var currentQuoteCurrency = elements.currencyInput.value || "USD";
    var currentHistoryCurrency = elements.historyCurrency.value || "USD";

    elements.currencyInput.innerHTML = currencies.map(optionHtml).join("");
    elements.historyCurrency.innerHTML = currencies.map(optionHtml).join("");

    elements.currencyInput.value = state.rates[currentQuoteCurrency] ? currentQuoteCurrency : "USD";
    elements.historyCurrency.value = state.rates[currentHistoryCurrency] ? currentHistoryCurrency : "USD";
  }

  function optionHtml(currency) {
    return "<option value=\"" + currency + "\">" + currency + "</option>";
  }

  function getCurrencies() {
    return Object.keys(state.rates).sort(function (a, b) {
      if (a === "USD") return -1;
      if (b === "USD") return 1;
      return a.localeCompare(b);
    });
  }

  function renderRates() {
    elements.ratesGrid.innerHTML = "";

    getCurrencies().forEach(function (currency) {
      var row = elements.rateRowTemplate.content.firstElementChild.cloneNode(true);
      var code = row.querySelector(".currency-code");
      var input = row.querySelector(".rate-input");
      var remove = row.querySelector(".remove-rate");

      code.textContent = currency;
      input.value = formatRate(state.rates[currency]);
      input.disabled = currency === "USD";
      remove.disabled = currency === "USD";
      remove.title = currency === "USD" ? "USD 是基准币种" : "删除 " + currency;

      input.addEventListener("change", function () {
        var nextRate = parseNumber(input.value);
        if (!Number.isFinite(nextRate) || nextRate <= 0) {
          input.value = formatRate(state.rates[currency]);
          return;
        }

        state.rates[currency] = nextRate;
        saveState();
        updateQuotePreview();
        renderHistory();
      });

      remove.addEventListener("click", function () {
        if (currency === "USD") return;
        if (!window.confirm("删除 " + currency + "？历史记录仍会保留原报价币种。")) return;
        delete state.rates[currency];
        saveState();
        renderCurrencies();
        renderRates();
        updateQuotePreview();
        renderHistory();
      });

      elements.ratesGrid.appendChild(row);
    });
  }

  function addCurrency(event) {
    event.preventDefault();
    var code = elements.newCurrencyCode.value.trim().toUpperCase();
    var rate = parseNumber(elements.newCurrencyRate.value);

    if (!/^[A-Z]{3}$/.test(code) || !Number.isFinite(rate) || rate <= 0) {
      setStorageStatus("币种或汇率无效");
      return;
    }

    state.rates[code] = rate;
    elements.newCurrencyCode.value = "";
    elements.newCurrencyRate.value = "";
    saveState();
    renderCurrencies();
    renderRates();
    updateQuotePreview();
    renderHistory();
  }

  function syncSalePriceFromMargin() {
    var casePrice = parseNumber(elements.casePriceInput.value);
    var marginRate = parseNumber(elements.marginRateInput.value);
    var salePrice = calculateSalePrice(casePrice, marginRate);

    if (!Number.isFinite(salePrice)) return;
    elements.salePriceInput.value = trimNumber(salePrice, 4);
    elements.salePriceInput.dataset.auto = "1";
  }

  function syncMarginFromSalePrice() {
    var casePrice = parseNumber(elements.casePriceInput.value);
    var salePrice = parseNumber(elements.salePriceInput.value);

    elements.salePriceInput.dataset.auto = "0";
    if (!Number.isFinite(casePrice) || casePrice <= 0 || !Number.isFinite(salePrice) || salePrice <= 0) return;
    elements.marginRateInput.value = trimNumber(((salePrice - casePrice) / salePrice) * 100, 2);
  }

  function calculateSalePrice(casePrice, marginRate) {
    if (!Number.isFinite(casePrice) || casePrice <= 0) return NaN;
    if (!Number.isFinite(marginRate)) marginRate = 15;
    if (marginRate >= 100) return NaN;
    return casePrice / (1 - marginRate / 100);
  }

  function readQuoteInput() {
    var casePrice = parseNumber(elements.casePriceInput.value);
    var marginRate = parseNumber(elements.marginRateInput.value);
    var salePrice = parseNumber(elements.salePriceInput.value);
    var isAutoSalePrice = elements.salePriceInput.dataset.auto === "1";

    if (!Number.isFinite(marginRate)) marginRate = 15;
    if (isAutoSalePrice || !Number.isFinite(salePrice)) {
      salePrice = calculateSalePrice(casePrice, marginRate);
    }

    return {
      sku: elements.skuInput.value.trim(),
      supplier: elements.supplierInput.value.trim(),
      date: elements.dateInput.value,
      casePrice: casePrice,
      marginRate: marginRate,
      salePrice: salePrice,
      currency: elements.currencyInput.value,
      stripsPerCase: parseNumber(elements.stripsPerCaseInput.value),
      casesPerContainer: parseNumber(elements.casesPerContainerInput.value),
      profitCases: parseNumber(elements.profitCasesInput.value),
      notes: elements.notesInput.value.trim()
    };
  }

  function validateQuote(quote) {
    var salePrice = resolveSalePrice(quote);
    return Boolean(
      quote.sku &&
      quote.date &&
      Number.isFinite(quote.casePrice) &&
      quote.casePrice > 0 &&
      Number.isFinite(salePrice) &&
      salePrice > 0 &&
      quote.currency &&
      state.rates[quote.currency] &&
      Number.isFinite(quote.stripsPerCase) &&
      quote.stripsPerCase > 0 &&
      Number.isFinite(quote.casesPerContainer) &&
      quote.casesPerContainer > 0
    );
  }

  function calculateQuote(quote) {
    if (!validateQuote(quote)) return null;

    var usdCase = quote.casePrice / state.rates[quote.currency];
    var salePrice = resolveSalePrice(quote);
    var profitCases = resolveProfitCases(quote);
    var usdSaleCase = salePrice / state.rates[quote.currency];
    var usdStrip = usdCase / quote.stripsPerCase;
    var usdSaleStrip = usdSaleCase / quote.stripsPerCase;
    var usdContainer = usdCase * quote.casesPerContainer;
    var usdSaleContainer = usdSaleCase * quote.casesPerContainer;
    var usdProfitCase = usdSaleCase - usdCase;
    var usdTotalProfit = usdProfitCase * profitCases;

    return {
      usdCase: usdCase,
      usdSaleCase: usdSaleCase,
      usdStrip: usdStrip,
      usdSaleStrip: usdSaleStrip,
      usdContainer: usdContainer,
      usdSaleContainer: usdSaleContainer,
      usdProfitCase: usdProfitCase,
      usdTotalProfit: usdTotalProfit,
      profitCases: profitCases,
      marginRate: ((salePrice - quote.casePrice) / salePrice) * 100
    };
  }

  function resolveSalePrice(quote) {
    if (Number.isFinite(quote.salePrice) && quote.salePrice > 0) {
      return quote.salePrice;
    }

    return calculateSalePrice(quote.casePrice, quote.marginRate);
  }

  function resolveProfitCases(quote) {
    if (Number.isFinite(quote.profitCases) && quote.profitCases >= 0) {
      return quote.profitCases;
    }

    return quote.casesPerContainer;
  }

  function updateQuotePreview() {
    var quote = readQuoteInput();
    var calculation = calculateQuote(quote);

    if (!calculation) {
      elements.quoteSummary.textContent = "等待输入报价";
      elements.casePricePrimary.innerHTML = metricPairHtml("进价", "-", "售价", "-");
      elements.stripPricePrimary.innerHTML = metricPairHtml("进价", "-", "售价", "-");
      elements.containerPricePrimary.innerHTML = metricPairHtml("进价", "-", "售价", "-");
      elements.totalProfitPrimary.innerHTML = metricPairHtml("USD", "-", "CNY", "-");
      elements.profitNote.textContent = "单件利润 -";
      elements.conversionTable.innerHTML = "<tr><td class=\"empty-state\" colspan=\"8\">输入 SKU、日期和一件进价后自动计算</td></tr>";
      return;
    }

    elements.quoteSummary.textContent = quote.sku + " / " + quote.date;
    elements.casePricePrimary.innerHTML = metricPairHtml("进价", money(calculation.usdCase, "USD"), "售价", money(calculation.usdSaleCase, "USD"));
    elements.stripPricePrimary.innerHTML = metricPairHtml("进价", money(calculation.usdStrip, "USD"), "售价", money(calculation.usdSaleStrip, "USD"));
    elements.containerPricePrimary.innerHTML = metricPairHtml("进价", money(calculation.usdContainer, "USD"), "售价", money(calculation.usdSaleContainer, "USD"));
    elements.totalProfitPrimary.innerHTML = metricPairHtml("USD", money(calculation.usdTotalProfit, "USD"), "CNY", money(calculation.usdTotalProfit * state.rates.CNY, "CNY"));
    elements.profitNote.textContent = "单件利润 " + money(calculation.usdProfitCase, "USD") + " / " + money(calculation.usdProfitCase * state.rates.CNY, "CNY") + " / " + calculation.profitCases + " 件";
    elements.conversionTable.innerHTML = getCurrencies().map(function (currency) {
      return [
        "<tr>",
        "<td><strong>" + currency + "</strong></td>",
        "<td>" + money(calculation.usdCase * state.rates[currency], currency) + "</td>",
        "<td>" + money(calculation.usdSaleCase * state.rates[currency], currency) + "</td>",
        "<td>" + money(calculation.usdStrip * state.rates[currency], currency) + "</td>",
        "<td>" + money(calculation.usdSaleStrip * state.rates[currency], currency) + "</td>",
        "<td>" + money(calculation.usdContainer * state.rates[currency], currency) + "</td>",
        "<td>" + money(calculation.usdSaleContainer * state.rates[currency], currency) + "</td>",
        "<td>" + money(calculation.usdTotalProfit * state.rates[currency], currency) + "</td>",
        "</tr>"
      ].join("");
    }).join("");
  }

  function saveQuote(event) {
    event.preventDefault();
    var quote = readQuoteInput();

    if (!validateQuote(quote)) {
      setStorageStatus("请补齐报价信息");
      return;
    }

    var record = Object.assign({}, quote, {
      id: String(Date.now()),
      createdAt: new Date().toISOString()
    });

    state.history.unshift(record);
    saveState();
    renderHistory();
    showView("history");
  }

  function clearForm() {
    elements.quoteForm.reset();
    elements.marginRateInput.value = "15";
    elements.salePriceInput.value = "";
    elements.salePriceInput.dataset.auto = "";
    elements.stripsPerCaseInput.value = "50";
    elements.casesPerContainerInput.value = "1000";
    elements.profitCasesInput.value = "1000";
    elements.currencyInput.value = state.rates.USD ? "USD" : getCurrencies()[0];
    setToday();
    updateQuotePreview();
  }

  function getFilteredHistory() {
    var search = elements.historySearch.value.trim().toLowerCase();
    var month = elements.monthFilter.value;

    return state.history.filter(function (record) {
      var matchesSearch = !search ||
        record.sku.toLowerCase().includes(search) ||
        (record.supplier || "").toLowerCase().includes(search);
      var matchesMonth = !month || record.date.slice(0, 7) === month;
      return matchesSearch && matchesMonth;
    });
  }

  function renderHistory() {
    var records = getFilteredHistory();
    var currency = elements.historyCurrency.value || "USD";
    elements.historyCount.textContent = records.length + " 条记录";
    renderInsights(records, currency);

    if (!records.length) {
      elements.historyTable.innerHTML = "<tr><td class=\"empty-state\" colspan=\"12\">暂无历史记录</td></tr>";
      return;
    }

    elements.historyTable.innerHTML = records.map(function (record) {
      var calculation = calculateQuote(record);
      var caseValue = calculation ? money(calculation.usdCase * state.rates[currency], currency) : "-";
      var saleValue = calculation ? money(calculation.usdSaleCase * state.rates[currency], currency) : "-";
      var marginValue = calculation ? trimNumber(calculation.marginRate, 2) + "%" : "-";
      var stripValue = calculation ? money(calculation.usdStrip * state.rates[currency], currency) : "-";
      var stripSaleValue = calculation ? money(calculation.usdSaleStrip * state.rates[currency], currency) : "-";
      var containerValue = calculation ? money(calculation.usdContainer * state.rates[currency], currency) : "-";
      var containerSaleValue = calculation ? money(calculation.usdSaleContainer * state.rates[currency], currency) : "-";

      return [
        "<tr>",
        "<td>" + escapeHtml(record.date) + "</td>",
        "<td><strong>" + escapeHtml(record.sku) + "</strong></td>",
        "<td>" + escapeHtml(record.supplier || "-") + "</td>",
        "<td>" + caseValue + "<br><small>原 " + money(record.casePrice, record.currency) + "</small></td>",
        "<td>" + saleValue + "</td>",
        "<td>" + marginValue + "</td>",
        "<td>" + stripValue + "</td>",
        "<td>" + stripSaleValue + "</td>",
        "<td>" + containerValue + "</td>",
        "<td>" + containerSaleValue + "</td>",
        "<td class=\"notes-cell\">" + escapeHtml(record.notes || "") + "</td>",
        "<td><button class=\"delete-row\" data-id=\"" + record.id + "\" type=\"button\">删除</button></td>",
        "</tr>"
      ].join("");
    }).join("");

    elements.historyTable.querySelectorAll(".delete-row").forEach(function (button) {
      button.addEventListener("click", function () {
        deleteRecord(button.dataset.id);
      });
    });
  }

  function renderInsights(records, currency) {
    if (!records.length) {
      elements.historyInsights.innerHTML = [
        insightHtml("最近报价", "-"),
        insightHtml("平均条价", "-"),
        insightHtml("最低条价", "-"),
        insightHtml("最高条价", "-")
      ].join("");
      return;
    }

    var values = records.map(function (record) {
      var calculation = calculateQuote(record);
      return calculation ? calculation.usdStrip * state.rates[currency] : null;
    }).filter(function (value) {
      return value !== null && Number.isFinite(value);
    });

    var latest = records.slice().sort(function (a, b) {
      return b.date.localeCompare(a.date);
    })[0];
    var average = values.reduce(function (sum, value) {
      return sum + value;
    }, 0) / values.length;

    elements.historyInsights.innerHTML = [
      insightHtml("最近报价", latest ? latest.date : "-"),
      insightHtml("平均条价", values.length ? money(average, currency) : "-"),
      insightHtml("最低条价", values.length ? money(Math.min.apply(null, values), currency) : "-"),
      insightHtml("最高条价", values.length ? money(Math.max.apply(null, values), currency) : "-")
    ].join("");
  }

  function insightHtml(label, value) {
    return "<div class=\"insight\"><span>" + label + "</span><strong>" + value + "</strong></div>";
  }

  function metricPairHtml(firstLabel, firstValue, secondLabel, secondValue) {
    return [
      "<div><small>" + firstLabel + "</small><strong>" + firstValue + "</strong></div>",
      "<div><small>" + secondLabel + "</small><strong>" + secondValue + "</strong></div>"
    ].join("");
  }

  function deleteRecord(id) {
    state.history = state.history.filter(function (record) {
      return record.id !== id;
    });
    saveState();
    renderHistory();
  }

  function clearHistory() {
    if (!state.history.length) return;
    if (!window.confirm("确定清空全部历史价格？此操作无法撤销。")) return;
    state.history = [];
    saveState();
    renderHistory();
  }

  function exportCsv() {
    var records = getFilteredHistory();
    if (!records.length) {
      setStorageStatus("没有可导出的记录");
      return;
    }

    var currency = elements.historyCurrency.value || "USD";
    var rows = [
      ["Date", "SKU", "Supplier", "Original Currency", "Purchase Case Price", "Sale Case Price " + currency, "Gross Margin %", "Strip Purchase Price " + currency, "Strip Sale Price " + currency, "Container Purchase Price " + currency, "Container Sale Price " + currency, "Total Profit " + currency, "Notes"]
    ];

    records.forEach(function (record) {
      var calculation = calculateQuote(record);
      rows.push([
        record.date,
        record.sku,
        record.supplier || "",
        record.currency,
        record.casePrice,
        calculation ? fixed(calculation.usdSaleCase * state.rates[currency]) : "",
        calculation ? fixed(calculation.marginRate) : "",
        calculation ? fixed(calculation.usdStrip * state.rates[currency]) : "",
        calculation ? fixed(calculation.usdSaleStrip * state.rates[currency]) : "",
        calculation ? fixed(calculation.usdContainer * state.rates[currency]) : "",
        calculation ? fixed(calculation.usdSaleContainer * state.rates[currency]) : "",
        calculation ? fixed(calculation.usdTotalProfit * state.rates[currency]) : "",
        record.notes || ""
      ]);
    });

    var csv = rows.map(function (row) {
      return row.map(csvCell).join(",");
    }).join("\n");
    var blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "sku-price-history-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function csvCell(value) {
    return "\"" + String(value).replace(/"/g, "\"\"") + "\"";
  }

  function parseNumber(value) {
    if (typeof value === "number") return value;
    return Number(String(value || "").replace(/,/g, "").trim());
  }

  function trimNumber(value, digits) {
    if (!Number.isFinite(value)) return "";
    return Number(value.toFixed(digits)).toString();
  }

  function money(value, currency) {
    if (!Number.isFinite(value)) return "-";
    var digits = value >= 1000 ? 2 : 4;
    return currency + " " + value.toLocaleString("zh-CN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: digits
    });
  }

  function fixed(value) {
    return Number(value).toFixed(4);
  }

  function formatRate(value) {
    return Number(value).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  }

  function setStorageStatus(message) {
    elements.storageStatus.textContent = message;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
})();
