/** Follow the wire from the lit lamp back to its end on the left and cut it there. */
function startWires(board, settings, finish) {
    const WIDTH = 720;
    const HEIGHT = 380;
    const LEFT = 96;
    const RIGHT = WIDTH - 70;
    const BENDS = 4;
    const TONES = ['#a08c7e', '#7d6a5d', '#c2ad9d']; // close to each other on purpose, but still tellable apart

    const count = settings.wires;
    const rowY = (row) => 34 + (row * (HEIGHT - 68)) / (count - 1);
    const svg = draw('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, class: 'wire-box' }, board);

    // The rows every wire goes through. A wire that stayed in its row would be too easy to follow.
    const rows = [...Array(count).keys()];
    const stops = [rows];
    while (stops.length <= BENDS) {
        const next = shuffled(rows);
        if (next.filter((row, i) => row === stops.at(-1)[i]).length <= 1) stops.push(next);
    }

    const lamps = [];
    const wires = rows.map((row) => {
        const points = stops.map((stop, i) => ({ x: LEFT + (i * (RIGHT - LEFT)) / BENDS, y: rowY(stop[row]) }));
        const d = points.reduce((path, point, i) => {
            if (i === 0) return `M${point.x} ${point.y}`;
            const previous = points[i - 1];
            const middle = (previous.x + point.x) / 2;
            return `${path}C${middle} ${previous.y} ${middle} ${point.y} ${point.x} ${point.y}`;
        }, '');
        const group = draw('g', { class: 'wire' }, svg);
        draw('path', { d, class: 'wire-edge' }, group);
        draw('path', { d, class: 'wire-core', stroke: TONES[row % TONES.length] }, group);
        return { row, end: stops.at(-1)[row], group, isCut: false };
    });

    // Lamps and plugs go on top of the tangle.
    for (const row of rows) {
        const lamp = draw('g', { class: 'lamp', transform: `translate(${RIGHT + 24} ${rowY(row)})` }, svg);
        draw('path', { d: 'M-24 0H-10', class: 'lamp-lead' }, lamp);
        draw('circle', { r: 13 }, lamp);
        lamps.push(lamp);
    }

    const order = shuffled(wires).slice(0, settings.cuts);
    let mistakes = 0;
    let isWarned = false;

    const lightNext = () => {
        lamps.forEach((lamp, row) => lamp.classList.toggle('is-lit', order[0]?.end === row));
    };

    function cut(wire, plug) {
        if (wire.isCut) return;
        if (wire !== order[0]) {
            mistakes += 1;
            if (mistakes > settings.allowedMistakes) {
                finish(false);
                return;
            }
            isWarned = true;
            playSound(true);
            setHint('wires_mistake', true);
            return;
        }

        wire.isCut = true;
        order.shift();
        wire.group.classList.add('is-cut');
        lamps[wire.end].classList.add('is-dead');
        plug.classList.add('is-cut');
        plug.removeAttribute('tabindex');
        lightNext();
        if (order.length === 0) {
            finish(true);
            return;
        }
        playSound(false);
        if (!isWarned) setHint('wires_hint');
    }

    for (const wire of wires) {
        const plug = draw('g', { class: 'plug', tabindex: 0, role: 'button', 'aria-label': wire.row + 1, transform: `translate(0 ${rowY(wire.row)})` }, svg);
        draw('rect', { x: 14, y: -17, width: 88, height: 34, rx: 4, class: 'plug-body' }, plug);
        draw('path', { d: 'M30 0H54M66 0H90', class: 'plug-wire' }, plug);
        draw('path', { d: 'M56 -9L64 9M64 -9L56 9', class: 'plug-mark' }, plug);
        plug.addEventListener('click', () => cut(wire, plug));
        plug.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') cut(wire, plug); });
    }
    lightNext();
}
