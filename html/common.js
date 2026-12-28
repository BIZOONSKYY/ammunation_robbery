const SVG = 'http://www.w3.org/2000/svg';
const $ = (id) => document.getElementById(id);
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let texts = {};
let viewId = 0;

/** Text from locales/*.json, `%s` is replaced by the value. */
function text(key, value) {
    return (texts[key] ?? key).replace('%s', value);
}

function post(name, data) {
    return fetch(`https://${GetParentResourceName()}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    }).catch(() => {});
}

/** No result means that the player closed the view. */
const sendResult = (result) => post('result', { id: viewId, result });
const playSound = (isError) => post('sound', { isError });

function shuffled(list) {
    const result = [...list];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

function createElement(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined) element.textContent = content;
    return element;
}

function draw(tag, attributes, parent) {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    parent.append(element);
    return element;
}

window.addEventListener('message', ({ data }) => {
    if (data.texts) {
        texts = data.texts;
        viewId = data.id;
    }
    if (data.action === 'map') openMap(data);
    else if (data.action === 'game') openGame(data);
    else if (data.action === 'close') {
        closeMap();
        closeGame();
    }
});

window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.repeat && (!$('map').hidden || !$('game').hidden)) sendResult();
});
