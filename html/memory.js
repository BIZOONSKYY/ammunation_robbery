/** Some of the blocks light up for a moment, the player then clicks the same ones in any order. */
function startMemory(board, settings, finish) {
    const PAUSE = 0.8; // seconds between two patterns, long enough to see how the last click went

    const lamps = createElement('div', 'lamps');
    lamps.append(...settings.rounds.map(() => createElement('i')));
    const grid = createElement('div', 'blocks');
    const blocks = Array.from({ length: 9 }, (_, index) => {
        const block = createElement('button', 'block');
        block.type = 'button';
        block.setAttribute('aria-label', index + 1);
        block.addEventListener('click', () => pick(index));
        return block;
    });
    grid.append(...blocks);
    board.append(lamps, grid);

    let round = 0;
    let mistakes = 0;
    let missing = new Set(); // lit blocks the player has not clicked yet
    let phase;
    let timeLeft;

    function enter(name, seconds) {
        phase = name;
        timeLeft = seconds;
        grid.classList.toggle('is-active', name === 'pick');
    }

    function showPattern() {
        missing = new Set(shuffled(blocks.keys()).slice(0, settings.rounds[round]));
        blocks.forEach((block, i) => { block.className = missing.has(i) ? 'block is-lit' : 'block'; });
        setHint('memory_hint');
        enter('show', settings.showTime);
    }

    function hidePattern() {
        blocks.forEach((block) => { block.className = 'block'; });
        setHint('memory_pick');
        enter('pick', Infinity);
    }

    function pick(index) {
        const block = blocks[index];
        if (phase !== 'pick' || block.classList.contains('is-lit')) return;

        if (!missing.delete(index)) {
            block.classList.add('is-wrong');
            for (const i of missing) blocks[i].classList.add('is-missed');
            mistakes += 1;
            if (mistakes > settings.allowedMistakes) {
                finish(false);
                return;
            }
            playSound(true);
            setHint('memory_mistake', true, settings.allowedMistakes - mistakes);
            enter('pause', PAUSE * 2);
            return;
        }

        block.classList.add('is-lit');
        if (missing.size > 0) return;

        lamps.children[round].style.setProperty('--fill', 1);
        round += 1;
        if (round === settings.rounds.length) {
            finish(true);
            return;
        }
        playSound(false);
        enter('pause', PAUSE);
    }

    enter('pause', PAUSE);
    return (seconds) => {
        timeLeft -= seconds;
        if (timeLeft > 0) return;
        if (phase === 'pause') showPattern();
        else hidePattern();
    };
}
