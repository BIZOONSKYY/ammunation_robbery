const RESULT_DELAY = 1100;

let game = null;

/** Each minigame draws its board and returns an optional function called on every frame. */
const GAMES = { frequency: startFrequency, wires: startWires, memory: startMemory };

function setHint(key, isWarning = false, value) {
    $('game-hint').textContent = text(`game.${key}`, value);
    $('game-hint').classList.toggle('is-warning', isWarning);
}

function openGame(data) {
    closeGame();
    $('game-title').textContent = text(`game.${data.game}_title`);
    $('game-cancel').textContent = text('game.cancel');
    $('board').className = `board ${data.game}`;
    $('board').replaceChildren();
    $('board').inert = false;
    $('game').className = 'window game';
    $('game').hidden = false;
    setHint(`${data.game}_hint`);

    const now = performance.now();
    game = { endsAt: now + data.settings.time * 1000, time: data.settings.time * 1000, lastFrame: now, isFinished: false };
    game.update = GAMES[data.game]($('board'), data.settings, finishGame);
    requestAnimationFrame(tickGame);
}

function closeGame() {
    game = null;
    $('game').hidden = true;
}

/** @param reason locale key shown instead of the usual "lost" */
function finishGame(isWon, reason) {
    if (!game || game.isFinished) return;
    game.isFinished = true;
    $('board').inert = true;
    $('game').classList.add(isWon ? 'is-won' : 'is-lost');
    setHint(reason ?? (isWon ? 'won' : 'lost'), !isWon);
    playSound(!isWon);
    const current = game;
    setTimeout(() => { if (game === current) sendResult(isWon); }, RESULT_DELAY);
}

function tickGame(now) {
    if (!game || game.isFinished) return;
    const seconds = Math.min((now - game.lastFrame) / 1000, 0.1);
    game.lastFrame = now;

    const left = Math.max(game.endsAt - now, 0);
    $('timer').style.transform = `scaleX(${left / game.time})`;
    $('clock').textContent = `${Math.ceil(left / 1000)} s`;
    $('game').classList.toggle('is-hurried', left < 10000);
    if (left === 0) {
        finishGame(false, 'timeout');
        return;
    }
    game.update?.(seconds, now);
    requestAnimationFrame(tickGame);
}
