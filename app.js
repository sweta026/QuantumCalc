/**
 * QuantumCalc - JavaScript Logic Engine
 * Includes: Safe Expression Parser, Scientific Functions, Unit Converter, 
 * Sound Generator (Web Audio API), History Management & Keyboard Shortcuts.
 */

document.addEventListener('DOMContentLoaded', () => {
    // ----------------------------------------------------------------------
    // State Management
    // ----------------------------------------------------------------------
    const state = {
        expression: '',
        currentInput: '0',
        livePreview: '0',
        lastResult: null,
        isEvaluated: false,
        angleUnit: 'DEG', // 'DEG' or 'RAD'
        memory: 0,
        mode: 'standard', // 'standard', 'scientific', 'converter'
        theme: 'dark',
        soundEnabled: true,
        history: [],
        converterCategory: 'length',
        tipPreset: 15
    };

    // ----------------------------------------------------------------------
    // Web Audio Synthesizer (Key Click Sound)
    // ----------------------------------------------------------------------
    let audioCtx = null;

    function playKeySound(type = 'default') {
        if (!state.soundEnabled) return;
        try {
            if (!audioCtx) {
                audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
            if (audioCtx.state === 'suspended') {
                audioCtx.resume();
            }

            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);

            const now = audioCtx.currentTime;
            
            if (type === 'equals') {
                osc.type = 'sine';
                osc.frequency.setValueAtTime(440, now);
                osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
                gain.gain.setValueAtTime(0.12, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
                osc.start(now);
                osc.stop(now + 0.08);
            } else if (type === 'clear') {
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(320, now);
                osc.frequency.exponentialRampToValueAtTime(160, now + 0.06);
                gain.gain.setValueAtTime(0.1, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
                osc.start(now);
                osc.stop(now + 0.06);
            } else {
                // Subtle click
                osc.type = 'sine';
                osc.frequency.setValueAtTime(600, now);
                gain.gain.setValueAtTime(0.05, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
                osc.start(now);
                osc.stop(now + 0.03);
            }
        } catch (e) {
            // Audio context fallback silent fail
        }
    }

    // Initialize Lucide Icons
    if (window.lucide) {
        lucide.createIcons();
    }

    // ----------------------------------------------------------------------
    // DOM Elements
    // ----------------------------------------------------------------------
    const expressionDisplay = document.getElementById('expressionDisplay');
    const mainDisplay = document.getElementById('mainDisplay');
    const livePreview = document.getElementById('livePreview');
    const angleUnitTag = document.getElementById('angleUnitTag');
    const memoryTag = document.getElementById('memoryTag');
    const modeTag = document.getElementById('modeTag');
    const scientificPanel = document.getElementById('scientificPanel');
    const keypadView = document.getElementById('keypadView');
    const converterView = document.getElementById('converterView');
    const historyPanel = document.getElementById('historyPanel');
    const historyList = document.getElementById('historyList');
    const historyBadge = document.getElementById('historyBadge');
    const calculatorApp = document.getElementById('calculatorApp');
    const copyResultBtn = document.getElementById('copyResultBtn');

    // ----------------------------------------------------------------------
    // UI Refresh & Display Handlers
    // ----------------------------------------------------------------------
    function updateDisplay() {
        // Upper expression display
        expressionDisplay.textContent = state.expression || '';

        // Main display value
        mainDisplay.textContent = state.currentInput || '0';

        // Auto-scale font size if text gets long
        const len = mainDisplay.textContent.length;
        if (len > 14) {
            mainDisplay.style.fontSize = '1.6rem';
        } else if (len > 10) {
            mainDisplay.style.fontSize = '2.1rem';
        } else {
            mainDisplay.style.fontSize = '2.75rem';
        }

        // Live preview calculation
        if (state.expression && !state.isEvaluated) {
            const preview = calculatePreview(state.expression + state.currentInput);
            if (preview !== null && !isNaN(preview)) {
                livePreview.textContent = formatNumber(preview);
            } else {
                livePreview.textContent = '';
            }
        } else {
            livePreview.textContent = '';
        }

        // Memory tag
        if (state.memory !== 0) {
            memoryTag.classList.remove('hidden');
        } else {
            memoryTag.classList.add('hidden');
        }

        // Angle tag
        angleUnitTag.textContent = state.angleUnit;
    }

    function formatNumber(num) {
        if (typeof num !== 'number' || isNaN(num)) return 'Error';
        if (!isFinite(num)) return 'Infinity';
        
        // Handle floating point precision issues
        const rounded = Math.round(num * 1e12) / 1e12;
        
        if (Math.abs(rounded) >= 1e11 || (Math.abs(rounded) < 1e-7 && rounded !== 0)) {
            return rounded.toExponential(6);
        }
        
        // Format with commas for display if simple integer/decimal
        const str = rounded.toString();
        const parts = str.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return parts.join('.');
    }

    // ----------------------------------------------------------------------
    // Math Evaluation Engine
    // ----------------------------------------------------------------------
    function factorial(n) {
        if (n < 0) return NaN;
        if (n === 0 || n === 1) return 1;
        if (n > 170) return Infinity; // Limit overflow
        let res = 1;
        for (let i = 2; i <= n; i++) res *= i;
        return res;
    }

    function sanitizeAndTokenize(exprStr) {
        let raw = exprStr
            .replace(/×/g, '*')
            .replace(/÷/g, '/')
            .replace(/−/g, '-')
            .replace(/π/g, 'Math.PI')
            .replace(/\be\b/g, 'Math.E');

        // Transform factorial e.g., 5! -> factorial(5)
        raw = raw.replace(/(\d+(\.\d+)?|\([^)]+\))!/g, 'factorial($1)');

        // Transform angle-dependent trigonometry functions
        const isDeg = state.angleUnit === 'DEG';
        const degToRad = isDeg ? '*(Math.PI/180)' : '';

        // Replace trig functions with safe Math equivalents
        raw = raw.replace(/sin\(/g, isDeg ? 'Math.sin((Math.PI/180)*' : 'Math.sin(');
        raw = raw.replace(/cos\(/g, isDeg ? 'Math.cos((Math.PI/180)*' : 'Math.cos(');
        raw = raw.replace(/tan\(/g, isDeg ? 'Math.tan((Math.PI/180)*' : 'Math.tan(');

        raw = raw.replace(/asin\(/g, isDeg ? '(180/Math.PI)*Math.asin(' : 'Math.asin(');
        raw = raw.replace(/acos\(/g, isDeg ? '(180/Math.PI)*Math.acos(' : 'Math.acos(');
        raw = raw.replace(/atan\(/g, isDeg ? '(180/Math.PI)*Math.atan(' : 'Math.atan(');

        // Replace other functions
        raw = raw.replace(/log\(/g, 'Math.log10(');
        raw = raw.replace(/ln\(/g, 'Math.log(');
        raw = raw.replace(/sqrt\(/g, 'Math.sqrt(');
        raw = raw.replace(/cbrt\(/g, 'Math.cbrt(');
        raw = raw.replace(/abs\(/g, 'Math.abs(');
        raw = raw.replace(/\^/g, '**');

        return raw;
    }

    function evaluateExpression(fullExpr) {
        try {
            const sanitized = sanitizeAndTokenize(fullExpr);
            // Safe evaluation scope with explicit Math & factorial bound
            const evaluator = new Function('Math', 'factorial', `"use strict"; return (${sanitized});`);
            const res = evaluator(Math, factorial);
            return typeof res === 'number' && !isNaN(res) ? res : 'Error';
        } catch (err) {
            return 'Error';
        }
    }

    function calculatePreview(exprStr) {
        if (!exprStr.trim()) return null;
        // Fix trailing operators for preview
        let clean = exprStr.trim();
        if (/[+\-*/^%]$/.test(clean)) {
            clean = clean.slice(0, -1);
        }
        // Auto close open parens
        const openParen = (clean.match(/\(/g) || []).length;
        const closeParen = (clean.match(/\)/g) || []).length;
        for (let i = 0; i < openParen - closeParen; i++) {
            clean += ')';
        }

        const res = evaluateExpression(clean);
        return res !== 'Error' ? res : null;
    }

    // ----------------------------------------------------------------------
    // Keypad Input Handlers
    // ----------------------------------------------------------------------
    function handleNumber(num) {
        playKeySound();

        if (state.isEvaluated) {
            state.currentInput = num === '.' ? '0.' : num;
            state.expression = '';
            state.isEvaluated = false;
        } else {
            if (num === '.') {
                if (!state.currentInput.includes('.')) {
                    state.currentInput = state.currentInput ? state.currentInput + '.' : '0.';
                }
            } else {
                if (state.currentInput === '0') {
                    state.currentInput = num;
                } else {
                    state.currentInput += num;
                }
            }
        }
        updateDisplay();
    }

    function handleOperator(op) {
        playKeySound();

        if (state.isEvaluated) {
            state.isEvaluated = false;
            state.expression = state.currentInput + ' ' + op + ' ';
            state.currentInput = '0';
        } else {
            if (state.currentInput) {
                state.expression += state.currentInput + ' ' + op + ' ';
                state.currentInput = '0';
            } else if (state.expression) {
                // Replace trailing operator if exists
                state.expression = state.expression.replace(/[+\-×÷^%]\s*$/, op + ' ');
            }
        }
        updateDisplay();
    }

    function handleFunction(funcStr) {
        playKeySound();

        if (funcStr === 'factorial') {
            state.currentInput += '!';
        } else {
            if (state.isEvaluated) {
                state.expression = funcStr;
                state.currentInput = '0';
                state.isEvaluated = false;
            } else {
                if (state.currentInput !== '0' && state.currentInput !== '') {
                    state.expression += state.currentInput + ' × ' + funcStr;
                } else {
                    state.expression += funcStr;
                }
                state.currentInput = '0';
            }
        }
        updateDisplay();
    }

    function handleConstant(c) {
        playKeySound();

        if (state.isEvaluated) {
            state.expression = '';
            state.isEvaluated = false;
        }
        state.currentInput = c;
        updateDisplay();
    }

    function handleEquals() {
        playKeySound('equals');

        const fullExpr = state.expression + state.currentInput;
        if (!fullExpr.trim()) return;

        const rawResult = evaluateExpression(fullExpr);
        
        if (rawResult === 'Error') {
            mainDisplay.textContent = 'Error';
            state.currentInput = '0';
            state.expression = '';
            return;
        }

        const formatted = formatNumber(rawResult);

        // Record History
        addHistoryItem(fullExpr, formatted, rawResult);

        state.lastResult = rawResult;
        state.currentInput = rawResult.toString();
        state.expression = fullExpr + ' =';
        state.isEvaluated = true;

        updateDisplay();
    }

    function handleClearAll() {
        playKeySound('clear');
        state.expression = '';
        state.currentInput = '0';
        state.isEvaluated = false;
        updateDisplay();
    }

    function handleClearEntry() {
        playKeySound('clear');
        state.currentInput = '0';
        updateDisplay();
    }

    function handleBackspace() {
        playKeySound();
        if (state.isEvaluated) {
            handleClearAll();
            return;
        }

        if (state.currentInput.length > 1) {
            state.currentInput = state.currentInput.slice(0, -1);
        } else {
            state.currentInput = '0';
        }
        updateDisplay();
    }

    function handleNegate() {
        playKeySound();
        if (state.currentInput !== '0') {
            if (state.currentInput.startsWith('-')) {
                state.currentInput = state.currentInput.slice(1);
            } else {
                state.currentInput = '-' + state.currentInput;
            }
            updateDisplay();
        }
    }

    // Memory Handlers
    function handleMemory(action) {
        playKeySound();
        const currentVal = parseFloat(state.currentInput) || 0;

        switch (action) {
            case 'mc':
                state.memory = 0;
                break;
            case 'mr':
                state.currentInput = state.memory.toString();
                state.isEvaluated = false;
                break;
            case 'm-plus':
                state.memory += currentVal;
                break;
            case 'm-minus':
                state.memory -= currentVal;
                break;
            case 'ms':
                state.memory = currentVal;
                break;
        }
        updateDisplay();
    }

    // ----------------------------------------------------------------------
    // History Panel Management
    // ----------------------------------------------------------------------
    function addHistoryItem(expr, formattedRes, rawRes) {
        state.history.unshift({ expr, formattedRes, rawRes });
        if (state.history.length > 30) state.history.pop();
        renderHistory();
    }

    function renderHistory() {
        if (state.history.length === 0) {
            historyList.innerHTML = `
                <div class="history-empty">
                    <i data-lucide="clock"></i>
                    <p>No history yet</p>
                    <span>Calculations will appear here</span>
                </div>`;
            historyBadge.classList.remove('visible');
        } else {
            historyBadge.classList.add('visible');
            historyList.innerHTML = state.history.map((item, idx) => `
                <div class="history-item" data-idx="${idx}">
                    <span class="history-item-expr">${item.expr}</span>
                    <span class="history-item-res">= ${item.formattedRes}</span>
                </div>
            `).join('');
        }
        if (window.lucide) lucide.createIcons();
    }

    historyList.addEventListener('click', (e) => {
        const itemEl = e.target.closest('.history-item');
        if (!itemEl) return;
        const idx = parseInt(itemEl.dataset.idx);
        const item = state.history[idx];
        if (item) {
            state.currentInput = item.rawRes.toString();
            state.expression = '';
            state.isEvaluated = false;
            updateDisplay();
        }
    });

    document.getElementById('clearHistoryBtn').addEventListener('click', () => {
        playKeySound('clear');
        state.history = [];
        renderHistory();
    });

    document.getElementById('historyToggleBtn').addEventListener('click', () => {
        playKeySound();
        calculatorApp.classList.toggle('has-history');
        document.getElementById('historyToggleBtn').classList.toggle('active');
    });

    // ----------------------------------------------------------------------
    // Mode & Tab Controls
    // ----------------------------------------------------------------------
    const modeBtns = document.querySelectorAll('#modeSelector .segment-btn');
    modeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            playKeySound();
            const mode = btn.dataset.mode;
            state.mode = mode;

            modeBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            if (mode === 'standard') {
                keypadView.classList.remove('hidden');
                scientificPanel.classList.add('hidden');
                converterView.classList.add('hidden');
            } else if (mode === 'scientific') {
                keypadView.classList.remove('hidden');
                scientificPanel.classList.remove('hidden');
                converterView.classList.add('hidden');
            } else if (mode === 'converter') {
                keypadView.classList.add('hidden');
                converterView.classList.remove('hidden');
                updateConverter();
            }
        });
    });

    // Angle Unit Toggle (DEG / RAD)
    document.getElementById('degRadBtn').addEventListener('click', () => {
        playKeySound();
        state.angleUnit = state.angleUnit === 'DEG' ? 'RAD' : 'DEG';
        document.getElementById('degRadBtn').textContent = state.angleUnit;
        updateDisplay();
    });

    // Copy Result to Clipboard
    copyResultBtn.addEventListener('click', () => {
        playKeySound();
        const textToCopy = mainDisplay.textContent;
        navigator.clipboard.writeText(textToCopy).then(() => {
            copyResultBtn.classList.add('copied');
            setTimeout(() => copyResultBtn.classList.remove('copied'), 1500);
        });
    });

    // Theme Switcher Menu
    const themeBtn = document.getElementById('themeBtn');
    const themeMenu = document.getElementById('themeMenu');
    const themeOptions = document.querySelectorAll('.theme-option');

    themeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        playKeySound();
        themeMenu.classList.toggle('show');
    });

    document.addEventListener('click', () => {
        themeMenu.classList.remove('show');
    });

    themeOptions.forEach(opt => {
        opt.addEventListener('click', () => {
            playKeySound();
            const themeVal = opt.dataset.themeVal;
            document.body.setAttribute('data-theme', themeVal);
            themeOptions.forEach(o => o.classList.remove('active'));
            opt.classList.add('active');
            themeMenu.classList.remove('show');
        });
    });

    // Sound Toggle Button
    const soundToggleBtn = document.getElementById('soundToggleBtn');
    soundToggleBtn.addEventListener('click', () => {
        state.soundEnabled = !state.soundEnabled;
        soundToggleBtn.classList.toggle('active', !state.soundEnabled);
        soundToggleBtn.innerHTML = state.soundEnabled 
            ? '<i data-lucide="volume-2"></i>' 
            : '<i data-lucide="volume-x"></i>';
        if (window.lucide) lucide.createIcons();
    });

    // Modal Keyboard Shortcuts
    const shortcutsBtn = document.getElementById('shortcutsBtn');
    const shortcutsModal = document.getElementById('shortcutsModal');
    const closeModalBtn = document.getElementById('closeModalBtn');

    shortcutsBtn.addEventListener('click', () => {
        playKeySound();
        shortcutsModal.classList.remove('hidden');
    });

    closeModalBtn.addEventListener('click', () => {
        shortcutsModal.classList.add('hidden');
    });

    shortcutsModal.addEventListener('click', (e) => {
        if (e.target === shortcutsModal) {
            shortcutsModal.classList.add('hidden');
        }
    });

    // ----------------------------------------------------------------------
    // Unit & Tools Converter Engine
    // ----------------------------------------------------------------------
    const unitsData = {
        length: {
            Meter: 1,
            Kilometer: 1000,
            Centimeter: 0.01,
            Millimeter: 0.001,
            Mile: 1609.34,
            Yard: 0.9144,
            Foot: 0.3048,
            Inch: 0.0254
        },
        weight: {
            Kilogram: 1,
            Gram: 0.001,
            Milligram: 0.000001,
            Pound: 0.453592,
            Ounce: 0.0283495
        },
        area: {
            'Square Meter': 1,
            'Square Kilometer': 1000000,
            'Square Foot': 0.092903,
            'Square Mile': 2589988.11,
            'Acre': 4046.86,
            'Hectare': 10000
        },
        speed: {
            'm/s': 1,
            'km/h': 0.277778,
            'mph': 0.44704,
            'Knot': 0.514444
        }
    };

    const converterCategorySelect = document.getElementById('converterCategory');
    const convertFromSelect = document.getElementById('convertFromUnit');
    const convertToSelect = document.getElementById('convertToUnit');
    const convertFromVal = document.getElementById('convertFromVal');
    const convertToVal = document.getElementById('convertToVal');
    const unitConverterBody = document.getElementById('unitConverterBody');
    const tipCalculatorBody = document.getElementById('tipCalculatorBody');

    function populateUnits() {
        const cat = converterCategorySelect.value;
        if (cat === 'tip') {
            unitConverterBody.classList.add('hidden');
            tipCalculatorBody.classList.remove('hidden');
            updateTipCalculator();
            return;
        }

        unitConverterBody.classList.remove('hidden');
        tipCalculatorBody.classList.add('hidden');

        let optionsHtml = '';
        if (cat === 'temperature') {
            optionsHtml = `
                <option value="C">Celsius (°C)</option>
                <option value="F">Fahrenheit (°F)</option>
                <option value="K">Kelvin (K)</option>`;
        } else {
            const units = Object.keys(unitsData[cat] || {});
            optionsHtml = units.map(u => `<option value="${u}">${u}</option>`).join('');
        }

        convertFromSelect.innerHTML = optionsHtml;
        convertToSelect.innerHTML = optionsHtml;

        if (convertToSelect.options.length > 1) {
            convertToSelect.selectedIndex = 1;
        }
        updateConverter();
    }

    function updateConverter() {
        const cat = converterCategorySelect.value;
        if (cat === 'tip') {
            updateTipCalculator();
            return;
        }

        const val = parseFloat(convertFromVal.value) || 0;
        const fromUnit = convertFromSelect.value;
        const toUnit = convertToSelect.value;

        let result = 0;

        if (cat === 'temperature') {
            // Temperature Conversion logic
            let tempInC = val;
            if (fromUnit === 'F') tempInC = (val - 32) * (5 / 9);
            if (fromUnit === 'K') tempInC = val - 273.15;

            if (toUnit === 'C') result = tempInC;
            if (toUnit === 'F') result = tempInC * (9 / 5) + 32;
            if (toUnit === 'K') result = tempInC + 273.15;
        } else {
            const map = unitsData[cat];
            if (map && map[fromUnit] && map[toUnit]) {
                const baseVal = val * map[fromUnit];
                result = baseVal / map[toUnit];
            }
        }

        convertToVal.value = formatNumber(result);
    }

    // Tip Calculator Logic
    const tipBillAmount = document.getElementById('tipBillAmount');
    const tipCustomPercent = document.getElementById('tipCustomPercent');
    const tipPeople = document.getElementById('tipPeople');
    const tipPresetBtns = document.querySelectorAll('.tip-preset-btn');
    const tipAmountResult = document.getElementById('tipAmountResult');
    const tipTotalResult = document.getElementById('tipTotalResult');
    const tipPerPersonResult = document.getElementById('tipPerPersonResult');

    function updateTipCalculator() {
        const bill = parseFloat(tipBillAmount.value) || 0;
        const percent = parseFloat(tipCustomPercent.value) || 0;
        const people = Math.max(1, parseInt(tipPeople.value) || 1);

        const tipAmount = bill * (percent / 100);
        const totalBill = bill + tipAmount;
        const perPerson = totalBill / people;

        tipAmountResult.textContent = `$${tipAmount.toFixed(2)}`;
        tipTotalResult.textContent = `$${totalBill.toFixed(2)}`;
        tipPerPersonResult.textContent = `$${perPerson.toFixed(2)}`;
    }

    tipPresetBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            playKeySound();
            tipPresetBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            tipCustomPercent.value = btn.dataset.tip;
            updateTipCalculator();
        });
    });

    [tipBillAmount, tipCustomPercent, tipPeople].forEach(input => {
        input.addEventListener('input', updateTipCalculator);
    });

    converterCategorySelect.addEventListener('change', populateUnits);
    convertFromSelect.addEventListener('change', updateConverter);
    convertToSelect.addEventListener('change', updateConverter);
    convertFromVal.addEventListener('input', updateConverter);

    document.getElementById('swapUnitsBtn').addEventListener('click', () => {
        playKeySound();
        const temp = convertFromSelect.value;
        convertFromSelect.value = convertToSelect.value;
        convertToSelect.value = temp;
        updateConverter();
    });

    // ----------------------------------------------------------------------
    // Global Event Delegation for Keypad Buttons
    // ----------------------------------------------------------------------
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.key-btn, .mem-btn');
        if (!btn) return;

        // Visual click highlight feedback
        btn.classList.add('pressed');
        setTimeout(() => btn.classList.remove('pressed'), 120);

        const action = btn.dataset.action;
        const val = btn.dataset.val;

        if (btn.classList.contains('mem-btn')) {
            handleMemory(action);
            return;
        }

        if (action === 'clear-all') handleClearAll();
        else if (action === 'clear-entry') handleClearEntry();
        else if (action === 'backspace') handleBackspace();
        else if (action === 'negate') handleNegate();
        else if (action === 'equals') handleEquals();
        else if (action === 'operator') handleOperator(val);
        else if (action === 'func') handleFunction(val);
        else if (action === 'constant') handleConstant(val);
        else if (val !== undefined) handleNumber(val);
    });

    // ----------------------------------------------------------------------
    // Keyboard Event Listener
    // ----------------------------------------------------------------------
    document.addEventListener('keydown', (e) => {
        // Ignore keydowns when focused inside inputs
        if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

        const key = e.key;

        if (/^[0-9]$/.test(key)) {
            handleNumber(key);
        } else if (key === '.') {
            handleNumber('.');
        } else if (key === '+') {
            handleOperator('+');
        } else if (key === '-') {
            handleOperator('−');
        } else if (key === '*') {
            handleOperator('×');
        } else if (key === '/') {
            e.preventDefault();
            handleOperator('÷');
        } else if (key === '^') {
            handleOperator('^');
        } else if (key === '%') {
            handleOperator('%');
        } else if (key === '(' || key === ')') {
            handleFunction(key);
        } else if (key === 'Enter' || key === '=') {
            e.preventDefault();
            handleEquals();
        } else if (key === 'Backspace') {
            e.preventDefault();
            handleBackspace();
        } else if (key === 'Escape') {
            handleClearAll();
        } else if (key.toLowerCase() === 's') {
            handleFunction('sin(');
        } else if (key.toLowerCase() === 'c') {
            handleFunction('cos(');
        } else if (key.toLowerCase() === 't') {
            handleFunction('tan(');
        } else if (key.toLowerCase() === 'l') {
            handleFunction('log(');
        } else if (key.toLowerCase() === 'p') {
            handleConstant('π');
        }
    });

    // Initial setup
    populateUnits();
    updateDisplay();
});
