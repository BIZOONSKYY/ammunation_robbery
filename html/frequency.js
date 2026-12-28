/** Lay the jammer wave over the alarm signal: what is left of the signal has to become a flat line. */
function startFrequency(board, settings, finish) {
    const controls = {
        frequency: { min: 2, max: 6 },
        amplitude: { min: 0.3, max: 1 },
        phase: { min: 0, max: 1 },
    };
    const colors = getComputedStyle(document.documentElement);
    const color = (name) => colors.getPropertyValue(name).trim();

    const graph = (label) => {
        const figure = createElement('figure');
        const canvas = createElement('canvas');
        figure.append(createElement('figcaption', '', text(`game.${label}`)), canvas);
        board.append(figure);
        canvas.width = canvas.clientWidth * devicePixelRatio;
        canvas.height = canvas.clientHeight * devicePixelRatio;
        return canvas.getContext('2d');
    };

    const lamps = createElement('div', 'lamps');
    lamps.append(...Array.from({ length: settings.signals }, () => createElement('i')));
    board.append(lamps);
    const input = graph('frequency_signal');
    const output = graph('frequency_result');

    const sliders = createElement('div', 'sliders');
    for (const [name, control] of Object.entries(controls)) {
        const label = createElement('label', '', text(`game.frequency_${name}`));
        control.slider = createElement('input');
        Object.assign(control.slider, { type: 'range', min: 0, max: 1, step: 0.005 });
        control.read = () => control.min + control.slider.value * (control.max - control.min);
        label.append(control.slider);
        sliders.append(label);
    }
    board.append(sliders);

    let signal;
    let solved = 0;
    let held = 0;
    let wasHolding = false;

    /** Every slider starts far enough from the answer, so no signal comes half solved. */
    function nextSignal() {
        signal = {};
        for (const [name, control] of Object.entries(controls)) {
            const answer = 0.1 + Math.random() * 0.8;
            signal[name] = control.min + answer * (control.max - control.min);
            control.slider.value = answer > 0.5 ? answer - 0.35 - Math.random() * 0.1 : answer + 0.35 + Math.random() * 0.1;
        }
        held = 0;
    }

    // x runs from -0.5 to 0.5: changing the frequency then does not shift the middle of the wave.
    const wave = (parts, x, time) => parts.amplitude * Math.sin(2 * Math.PI * (parts.frequency * x + parts.phase + time));

    function plot(context, value, strokeStyle, lineWidth) {
        const { width, height } = context.canvas;
        context.beginPath();
        for (let i = 0; i <= 240; i++) context.lineTo((i / 240) * width, height / 2 - value(i / 240 - 0.5) * height * 0.23);
        Object.assign(context, { strokeStyle, lineWidth: lineWidth * devicePixelRatio, lineJoin: 'round' });
        context.stroke();
    }

    nextSignal();
    return (seconds, now) => {
        const time = reducedMotion ? 0 : now / 5000;
        const own = Object.fromEntries(Object.entries(controls).map(([name, control]) => [name, control.read()]));
        const rest = (x) => wave(signal, x, time) - wave(own, x, time);

        // How much of the signal is left: 0 is silence, 1 the untouched signal.
        let left = 0;
        let whole = 0;
        for (let i = 0; i < 200; i++) {
            left += rest(i / 199 - 0.5) ** 2;
            whole += wave(signal, i / 199 - 0.5, time) ** 2;
        }
        const isHolding = Math.sqrt(left / whole) < settings.tolerance;
        held = isHolding ? held + seconds : Math.max(held - seconds * 2, 0);

        for (const { canvas } of [input, output]) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
        plot(input, (x) => wave(signal, x, time), color('--muted'), 2);
        plot(input, (x) => wave(own, x, time), color('--orange'), 2);
        plot(output, rest, color(isHolding ? '--orange-hot' : '--text'), isHolding ? 4 : 2.5);
        lamps.children[solved].style.setProperty('--fill', Math.min(held / settings.hold, 1));

        if (isHolding !== wasHolding) {
            setHint(isHolding ? 'frequency_hold' : 'frequency_hint');
            wasHolding = isHolding;
        }
        if (held < settings.hold) return;

        solved += 1;
        if (solved === settings.signals) {
            finish(true);
            return;
        }
        playSound(false);
        nextSignal();
        setHint('frequency_next');
        wasHolding = false;
    };
}
