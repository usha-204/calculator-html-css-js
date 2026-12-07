(() => {
  const $ = id => document.getElementById(id);

  const expressionEl = $("expression");
  const resultEl = $("result");
  const scientificKeys = $("scientificKeys");
  const scientificToggle = $("scientificToggle");

  let expression = "";
  let justCalculated = false;
  let lastAnswer = 0;

  let history = [];
  try {
    history = JSON.parse(localStorage.getItem("novaHistory") || "[]");
    if (!Array.isArray(history)) history = [];
  } catch {
    history = [];
  }

  // ---------------- THEME ----------------

  try {
    if (localStorage.getItem("novaTheme") === "dark") {
      document.body.classList.add("dark");
    }
  } catch {}

  function updateThemeIcon() {
    $("themeBtn").textContent =
      document.body.classList.contains("dark") ? "☀" : "☾";
  }

  updateThemeIcon();

  $("themeBtn").addEventListener("click", () => {
    document.body.classList.toggle("dark");

    try {
      localStorage.setItem(
        "novaTheme",
        document.body.classList.contains("dark") ? "dark" : "light"
      );
    } catch {}

    updateThemeIcon();
  });

  // ---------------- SCIENTIFIC MODE ----------------

  scientificToggle.addEventListener("click", () => {
    const visible = scientificKeys.classList.toggle("show");

    scientificToggle.classList.toggle("active", visible);
    scientificToggle.setAttribute("aria-expanded", String(visible));
    scientificToggle.textContent = visible
      ? "⚗ Scientific ✓"
      : "⚗ Scientific";
  });

  // ---------------- DISPLAY ----------------

  function showExpression() {
    expressionEl.textContent = expression || "Ready to calculate";

    if (!expression) {
      resultEl.textContent = "0";
    }
  }

  function insertValue(value) {
    if (justCalculated && /^[0-9.]$/.test(value)) {
      expression = "";
    }

    justCalculated = false;

    if (expression.length >= 220) return;

    expression += value;
    showExpression();
  }

  function clearCalculator() {
    expression = "";
    justCalculated = false;
    expressionEl.textContent = "Ready to calculate";
    resultEl.textContent = "0";
  }

  function backspace() {
    expression = expression.slice(0, -1);
    justCalculated = false;
    showExpression();
  }

  function formatNumber(value) {
    if (Object.is(value, -0)) value = 0;

    if (
      Math.abs(value) >= 1e12 ||
      (value !== 0 && Math.abs(value) < 1e-7)
    ) {
      return value.toExponential(6);
    }

    return Number(value.toPrecision(12)).toLocaleString("en-US", {
      maximumFractionDigits: 10,
      useGrouping: true
    });
  }

  // ---------------- CALCULATION ENGINE ----------------
  // Uses a parser instead of eval().

  function tokenize(input) {
    const s = input
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/[−–]/g, "-")
      .replace(/π/g, "pi")
      .replace(/√/g, "sqrt");

    const tokens = [];
    let i = 0;

    while (i < s.length) {
      if (/\s/.test(s[i])) {
        i++;
        continue;
      }

      const number = s.slice(i).match(
        /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i
      );

      if (number) {
        tokens.push({
          type: "number",
          value: Number(number[0])
        });

        i += number[0].length;
        continue;
      }

      const word = s.slice(i).match(/^[a-z]+/i);

      if (word) {
        tokens.push({
          type: "word",
          value: word[0].toLowerCase()
        });

        i += word[0].length;
        continue;
      }

      if ("+-*/%^!()".includes(s[i])) {
        tokens.push({
          type: s[i],
          value: s[i]
        });

        i++;
        continue;
      }

      throw Error("Invalid character: " + s[i]);
    }

    return tokens;
  }

  function parseExpression(input) {
    const tokens = tokenize(input);
    let pos = 0;

    const peek = () => tokens[pos];

    function take(type) {
      if (!peek() || peek().type !== type) {
        throw Error("Check your brackets or expression");
      }

      return tokens[pos++].value;
    }

    const functions = [
      "sin", "cos", "tan",
      "asin", "acos", "atan",
      "sqrt", "log", "ln",
      "abs", "exp"
    ];

    function factorial(n) {
      if (n < 0 || !Number.isInteger(n) || n > 170) {
        throw Error("Factorial requires a whole number from 0 to 170");
      }

      let result = 1;

      for (let i = 2; i <= n; i++) {
        result *= i;
      }

      return result;
    }

    function primary() {
      const token = peek();

      if (!token) throw Error("Incomplete expression");

      if (token.type === "number") {
        pos++;
        return token.value;
      }

      if (token.type === "(") {
        pos++;
        const value = addSub();
        take(")");
        return value;
      }

      if (token.type === "word") {
        pos++;

        if (token.value === "pi") return Math.PI;
        if (token.value === "e") return Math.E;

        if (!functions.includes(token.value)) {
          throw Error("Unknown function: " + token.value);
        }

        take("(");
        const arg = addSub();
        take(")");

        switch (token.value) {
          case "sin":
            return Math.sin(arg * Math.PI / 180);

          case "cos":
            return Math.cos(arg * Math.PI / 180);

          case "tan":
            if (Math.abs(Math.cos(arg * Math.PI / 180)) < 1e-12) {
              throw Error("Undefined tangent");
            }
            return Math.tan(arg * Math.PI / 180);

          case "asin":
            if (arg < -1 || arg > 1) {
              throw Error("asin input must be between -1 and 1");
            }
            return Math.asin(arg) * 180 / Math.PI;

          case "acos":
            if (arg < -1 || arg > 1) {
              throw Error("acos input must be between -1 and 1");
            }
            return Math.acos(arg) * 180 / Math.PI;

          case "atan":
            return Math.atan(arg) * 180 / Math.PI;

          case "sqrt":
            if (arg < 0) throw Error("Invalid square root");
            return Math.sqrt(arg);

          case "log":
            if (arg <= 0) throw Error("log requires a positive number");
            return Math.log10(arg);

          case "ln":
            if (arg <= 0) throw Error("ln requires a positive number");
            return Math.log(arg);

          case "abs":
            return Math.abs(arg);

          case "exp":
            return Math.exp(arg);
        }
      }

      throw Error("Unexpected input");
    }

    function postfix() {
      let value = primary();

      while (peek() && peek().type === "!") {
        pos++;
        value = factorial(value);
      }

      return value;
    }

    function unary() {
      if (peek() && peek().type === "+") {
        pos++;
        return unary();
      }

      if (peek() && peek().type === "-") {
        pos++;
        return -unary();
      }

      return postfix();
    }

    function power() {
      let value = unary();

      if (peek() && peek().type === "^") {
        pos++;
        value = Math.pow(value, unary());
      }

      return value;
    }

    function startsPrimary(token) {
      return token && (
        token.type === "number" ||
        token.type === "(" ||
        (token.type === "word" &&
          ["pi", "e", ...functions].includes(token.value))
      );
    }

    function mulDiv() {
      let value = power();

      while (peek()) {
        const op = peek().type;

        if (["*", "/", "%"].includes(op)) {
          pos++;
          const right = power();

          if ((op === "/" || op === "%") && right === 0) {
            throw Error("Cannot divide by zero");
          }

          if (op === "*") value *= right;
          if (op === "/") value /= right;
          if (op === "%") value %= right;
        } else if (startsPrimary(peek())) {
          // Implicit multiplication: 2(3+4), 2π
          value *= power();
        } else {
          break;
        }
      }

      return value;
    }

    function addSub() {
      let value = mulDiv();

      while (peek() && ["+", "-"].includes(peek().type)) {
        const op = tokens[pos++].type;
        const right = mulDiv();

        value = op === "+" ? value + right : value - right;
      }

      return value;
    }

    if (!tokens.length) throw Error("Enter a calculation");

    const value = addSub();

    if (pos !== tokens.length) {
      throw Error("Check your brackets or expression");
    }

    if (!Number.isFinite(value)) {
      throw Error("Result is not finite");
    }

    return value;
  }

  // ---------------- CALCULATE ----------------

  function calculate() {
    if (!expression.trim()) return;

    try {
      const original = expression;
      const answer = parseExpression(original);

      lastAnswer = answer;
      resultEl.textContent = formatNumber(answer);
      expressionEl.textContent = original + " =";

      addHistory(original, formatNumber(answer), answer);

      expression = String(answer);
      justCalculated = true;
    } catch (error) {
      resultEl.textContent = "Error";
      expressionEl.textContent =
        error.message || "Check your expression";

      justCalculated = false;
    }
  }

  function toggleSign() {
    if (!expression) {
      expression = "-";
    } else if (/^-?\d*\.?\d+$/.test(expression)) {
      expression = String(-Number(expression));
    } else {
      expression = "-(" + expression + ")";
    }

    justCalculated = false;
    showExpression();
  }

  // ---------------- HISTORY ----------------

  function saveHistory() {
    try {
      localStorage.setItem("novaHistory", JSON.stringify(history));
    } catch {}
  }

  function addHistory(expr, answer, numericAnswer) {
    history.unshift({
      id: Date.now() + Math.random(),
      expr,
      answer,
      numericAnswer,
      time: new Date().toLocaleString()
    });

    history = history.slice(0, 100);
    saveHistory();
    renderHistory();
  }

  function renderHistory() {
    const list = $("historyList");
    $("historyCount").textContent = history.length + " saved";
    list.replaceChildren();

    if (!history.length) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Your calculations will appear here.";
      list.appendChild(empty);
      return;
    }

    history.forEach(item => {
      const row = document.createElement("div");
      row.className = "history-item";

      const main = document.createElement("div");
      main.className = "history-main";
      main.title = "Click to reuse this calculation";

      const expr = document.createElement("div");
      expr.className = "history-expression";
      expr.textContent = item.expr;

      const answer = document.createElement("div");
      answer.className = "history-answer";
      answer.textContent = "= " + item.answer;

      main.append(expr, answer);

      main.addEventListener("click", () => {
        expression = item.expr;
        justCalculated = false;
        expressionEl.textContent = expression;
        resultEl.textContent = item.answer;

        window.scrollTo({ top: 0, behavior: "smooth" });
      });

      const del = document.createElement("button");
      del.className = "delete-history";
      del.textContent = "×";
      del.title = "Delete this history item";
      del.setAttribute("aria-label", "Delete history item");

      del.addEventListener("click", () => {
        history = history.filter(h => h.id !== item.id);
        saveHistory();
        renderHistory();
      });

      row.append(main, del);
      list.appendChild(row);
    });
  }

  $("historyBtn").addEventListener("click", () => {
    $("historyCard").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });

  $("clearHistory").addEventListener("click", () => {
    if (!history.length) return;

    if (confirm("Delete all saved calculation history?")) {
      history = [];
      saveHistory();
      renderHistory();
    }
  });

  // ---------------- COPY RESULT ----------------

  async function copyResult() {
    const value = resultEl.textContent;

    if (!value || value === "0" || value === "Error") return;

    try {
      await navigator.clipboard.writeText(value);
      expressionEl.textContent = "Result copied!";
    } catch {
      const temp = document.createElement("textarea");
      temp.value = value;
      document.body.appendChild(temp);
      temp.select();

      try {
        document.execCommand("copy");
        expressionEl.textContent = "Result copied!";
      } catch {
        expressionEl.textContent = "Unable to copy result";
      }

      temp.remove();
    }
  }

  // ---------------- BUTTON EVENTS ----------------

  document.querySelectorAll("[data-insert]").forEach(button => {
    button.addEventListener("click", () => {
      insertValue(button.dataset.insert);
    });
  });

  document.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => {
      switch (button.dataset.action) {
        case "clear":
          clearCalculator();
          break;

        case "backspace":
          backspace();
          break;

        case "equals":
          calculate();
          break;

        case "copy":
          copyResult();
          break;

        case "sign":
          toggleSign();
          break;
      }
    });
  });

  // ---------------- KEYBOARD SUPPORT ----------------

  document.addEventListener("keydown", event => {
    if (event.target.matches("input, textarea")) return;

    if (/^[0-9.]$/.test(event.key)) {
      insertValue(event.key);
    } else if (event.key === "+") {
      insertValue("+");
    } else if (event.key === "-") {
      insertValue("−");
    } else if (event.key === "*") {
      insertValue("×");
    } else if (event.key === "/") {
      event.preventDefault();
      insertValue("÷");
    } else if (event.key === "%") {
      insertValue("%");
    } else if (event.key === "^") {
      insertValue("^");
    } else if (event.key === "(" || event.key === ")") {
      insertValue(event.key);
    } else if (event.key === "Enter" || event.key === "=") {
      event.preventDefault();
      calculate();
    } else if (event.key === "Backspace") {
      backspace();
    } else if (event.key === "Escape") {
      clearCalculator();
    } else if (event.key.toLowerCase() === "p") {
      insertValue("π");
    }
  });

  // ---------------- USD TO INR CONVERTER ----------------

  async function convertCurrency() {
    const amountInput = $("usdAmount");
    const output = $("inrResult");
    const rateText = $("exchangeRate");
    const button = $("convertBtn");

    // Clear the previous conversion immediately.
    output.textContent = "—";
    rateText.textContent = "Checking latest exchange rate…";

    const rawAmount = amountInput.value.trim();
    const amount = Number(rawAmount);

    if (
      rawAmount === "" ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      output.textContent = "Enter a valid amount";
      rateText.textContent =
        "Enter a number greater than or equal to zero.";
      return;
    }

    button.disabled = true;
    button.textContent = "Fetching rate…";

    try {
      const response = await fetch(
        "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR"
      );

      if (!response.ok) {
        throw Error("Exchange-rate service unavailable");
      }

      const data = await response.json();
      const rate = data.rates && data.rates.INR;

      if (!Number.isFinite(rate)) {
        throw Error("Exchange rate unavailable");
      }

      output.textContent = "₹" +
        (amount * rate).toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });

      rateText.textContent =
        "1 USD = ₹" + rate.toFixed(4) +
        " · Rate date: " + (data.date || "latest available");

    } catch {
      output.textContent = "Rate unavailable";
      rateText.textContent =
        "Check your internet connection and try again.";
    } finally {
      button.disabled = false;
      button.textContent = "Convert to INR";
    }
  }

  $("convertBtn").addEventListener("click", convertCurrency);

  $("usdAmount").addEventListener("keydown", event => {
    if (event.key === "Enter") {
      convertCurrency();
    }
  });

  // Initial render
  renderHistory();
})(); 