const PIN_HEIGHT = 230;      // metres above the ground
const FIELD_OF_VIEW = 0.62;  // radians
const LIGHT_RADIUS = 170;    // metres lit up around the chosen shop

let map = null;

const VERTEX_SHADER = `
attribute vec3 position;
attribute vec4 color;
uniform mat4 matrix;
uniform float growth;
uniform float ground;
varying vec4 vColor;
varying vec2 vPlace;
void main() {
    vColor = color;
    vPlace = position.xy;
    gl_Position = matrix * vec4(position.xy, ground + (position.z - ground) * growth, 1.0);
}`;
const FRAGMENT_SHADER = `
precision mediump float;
varying vec4 vColor;
varying vec2 vPlace;
uniform vec2 center;
uniform float radius;
uniform vec3 light;
void main() {
    float edge = 1.0 - smoothstep(radius * 0.74, radius, distance(vPlace, center));
    float glow = 1.0 - smoothstep(0.0, ${LIGHT_RADIUS}.0, distance(vPlace, light.xy));
    vec3 color = vColor.rgb * (1.0 + glow * light.z * 1.6) + vec3(0.42, 0.16, 0.02) * glow * light.z;
    gl_FragColor = vec4(color, vColor.a) * edge;
}`;

/** Repeatable "random" number between 0 and 1 for a place on the map. */
function noise(x, y) {
    const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return value - Math.floor(value);
}

/** Stands in when the game gives no heights, otherwise the map would be an empty plate. */
function inventHeights(city) {
    city.bottom = city.bottom.map(() => 30);
    city.top = city.top.map((_, i) => {
        const x = city.minX + (i % city.size) * city.cell;
        const y = city.minY + Math.floor(i / city.size) * city.cell;
        const downtown = Math.exp(-((x + 80) ** 2 + (y + 780) ** 2) / 90000);
        const height = noise(x, y);
        return height < 0.16 ? 30 : 38 + height * 18 + downtown * height * height * 260;
    });
}

/** Two buffers: the blocks and the lines along the edges of their roofs. */
function buildCity(city) {
    const faces = [];
    const lines = [];

    const block = (x, y, size, bottom, top) => {
        const inset = top - bottom > 4 ? size * 0.09 : 0; // the gaps read as streets
        const [x0, x1, y0, y1] = [x + inset, x + size - inset, y + inset, y + size - inset];
        const tone = clamp((top - bottom) / 190, 0, 1);
        const color = [0.23 + tone * 0.3, 0.145 + tone * 0.13, 0.1 + tone * 0.05];
        const face = (corners, shade) => {
            for (const i of [0, 1, 2, 0, 2, 3]) faces.push(...corners[i], ...color.map((part) => part * shade), 1);
        };
        face([[x0, y0, top], [x1, y0, top], [x1, y1, top], [x0, y1, top]], 1.25);
        if (!inset) return;
        face([[x0, y0, bottom], [x1, y0, bottom], [x1, y0, top], [x0, y0, top]], 0.72);
        face([[x1, y0, bottom], [x1, y1, bottom], [x1, y1, top], [x1, y0, top]], 0.5);
        face([[x1, y1, bottom], [x0, y1, bottom], [x0, y1, top], [x1, y1, top]], 0.4);
        face([[x0, y1, bottom], [x0, y0, bottom], [x0, y0, top], [x0, y1, top]], 0.6);
        const roof = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
        const alpha = 0.26 + tone * 0.5;
        roof.forEach((from, i) => {
            for (const [cornerX, cornerY] of [from, roof[(i + 1) % 4]]) {
                lines.push(cornerX, cornerY, top + 0.6, 0.88 * alpha, 0.44 * alpha, 0.16 * alpha, alpha);
            }
        });
    };

    for (let row = 0; row < city.size; row++) {
        for (let column = 0; column < city.size; column++) {
            const i = row * city.size + column;
            const x = city.minX + column * city.cell;
            const y = city.minY + row * city.cell;
            const bottom = city.bottom[i];
            const height = city.top[i] - bottom;
            block(x, y, city.cell, bottom, bottom);
            if (height < 5) continue;
            // The height map knows only the tallest point of a cell, so one quarter gets it and the others stay lower.
            const half = city.cell / 2;
            const tallest = Math.floor(noise(x, y) * 4);
            for (let part = 0; part < 4; part++) {
                const share = part === tallest ? 1 : 0.35 + noise(x + part * 7, y - part * 3) * 0.5;
                block(x + (part % 2) * half, y + (part >> 1) * half, half, bottom, bottom + height * share);
            }
        }
    }
    return { faces: new Float32Array(faces), lines: new Float32Array(lines) };
}

function createRenderer(canvas, city) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return null;

    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const { faces, lines } = buildCity(city);
    const meshes = [[gl.TRIANGLES, faces], [gl.LINES, lines]].map(([mode, data]) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        return { mode, buffer, count: data.length / 7 };
    });
    const uniform = Object.fromEntries(
        ['matrix', 'growth', 'ground', 'center', 'radius', 'light'].map((name) => [name, gl.getUniformLocation(program, name)]),
    );
    const position = gl.getAttribLocation(program, 'position');
    const color = gl.getAttribLocation(program, 'color');
    gl.enableVertexAttribArray(position);
    gl.enableVertexAttribArray(color);

    return {
        draw(matrix, { center, radius, ground, growth, light }) {
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniformMatrix4fv(uniform.matrix, false, matrix);
            gl.uniform2f(uniform.center, center.x, center.y);
            gl.uniform1f(uniform.radius, radius);
            gl.uniform1f(uniform.ground, ground);
            gl.uniform1f(uniform.growth, growth);
            gl.uniform3f(uniform.light, light.x, light.y, light.strength);
            for (const mesh of meshes) {
                gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
                gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 28, 0);
                gl.vertexAttribPointer(color, 4, gl.FLOAT, false, 28, 12);
                gl.drawArrays(mesh.mode, 0, mesh.count);
            }
        },
        release() {
            meshes.forEach((mesh) => gl.deleteBuffer(mesh.buffer));
            gl.deleteProgram(program);
        },
    };
}

/** Column-major projection * view matrix of a camera circling around a point. */
function cameraMatrix({ x, y, z, yaw, pitch, distance }, aspect) {
    const forward = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), -Math.sin(pitch)];
    const right = [Math.cos(yaw), -Math.sin(yaw), 0];
    const up = [Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.sin(pitch), Math.cos(pitch)];
    const eye = [x - forward[0] * distance, y - forward[1] * distance, z - forward[2] * distance];
    const dot = (vector) => vector[0] * eye[0] + vector[1] * eye[1] + vector[2] * eye[2];
    const [near, far] = [50, 6000];
    const scaleY = 1 / Math.tan(FIELD_OF_VIEW / 2);
    const scaleX = scaleY / aspect;
    const depth = (far + near) / (far - near);
    const matrix = [];
    for (let i = 0; i < 3; i++) matrix.push(right[i] * scaleX, up[i] * scaleY, forward[i] * depth, forward[i]);
    matrix.push(-dot(right) * scaleX, -dot(up) * scaleY, -dot(forward) * depth - (2 * far * near) / (far - near), -dot(forward));
    return matrix;
}

/** Place on the screen in CSS pixels. */
function project(matrix, [x, y, z]) {
    const row = (i) => matrix[i] * x + matrix[4 + i] * y + matrix[8 + i] * z + matrix[12 + i];
    const w = row(3);
    return { x: ((row(0) / w + 1) / 2) * map.width, y: ((1 - row(1) / w) / 2) * map.height };
}

function groundAt({ x, y }) {
    const { city } = map;
    const column = clamp(Math.floor((x - city.minX) / city.cell), 0, city.size - 1);
    const row = clamp(Math.floor((y - city.minY) / city.cell), 0, city.size - 1);
    return city.bottom[row * city.size + column];
}

function describeStatus(store) {
    return store.status === 'cooldown' ? text('map.cooldown', store.minutes) : text(`map.${store.status}`);
}

const isAvailable = (store) => store.status === 'free' || store.status === 'chosen';

function selectStore(index) {
    map.selected = index;
    const store = map.stores[index];
    map.stores.forEach((other, i) => {
        other.row.setAttribute('aria-pressed', i === index);
        other.pin.classList.toggle('is-selected', i === index);
        other.beam.classList.toggle('is-selected', i === index);
    });
    $('lock-name').textContent = text(`map.${store.game}`);
    $('lock-info').textContent = text(`map.${store.game}_info`);
    $('choose').disabled = !isAvailable(store);
    // Leans towards the shop but keeps the whole city in view.
    const { center } = map;
    map.goal.x = center.x + (store.x - center.x) * 0.25;
    map.goal.y = center.y + (store.y - center.y) * 0.25;
    map.light.goal = isAvailable(store) ? 1 : 0.25;
    map.light.x = store.x;
    map.light.y = store.y;
    map.light.strength = reducedMotion ? map.light.goal : 0;
}

function createStore(store, index) {
    store.row = createElement('button', `store is-${store.status}`);
    store.row.type = 'button';
    const name = createElement('span', 'store-name', store.name);
    const distance = createElement('span', 'store-distance', text('map.distance', store.distance));
    store.row.append(name, distance, createElement('span', 'store-status', describeStatus(store)));
    store.pin = createElement('button', `pin is-${store.status}`);
    store.pin.type = 'button';
    store.pin.tabIndex = -1; // the same choice is in the list
    store.pin.append(createElement('i', 'icon icon-store'), createElement('span', '', store.name));
    store.beam = draw('line', { class: 'beam' }, $('beams'));
    for (const button of [store.row, store.pin]) button.addEventListener('click', () => selectStore(index));
}

function openMap(data) {
    closeMap();
    const { city } = data;
    if (city.top.every((height, i) => height - city.bottom[i] < 5)) inventHeights(city);

    const extent = city.size * city.cell;
    const center = { x: city.minX + extent / 2, y: city.minY + extent / 2 };
    const ground = [...city.bottom].sort((a, b) => a - b)[Math.floor(city.bottom.length / 2)];
    const camera = { x: center.x, y: center.y, z: ground, yaw: reducedMotion ? 0.35 : -0.5, pitch: 0.72, distance: reducedMotion ? 2020 : 2900 };
    // A canvas keeps its WebGL context, so every opening gets a fresh one.
    const canvas = createElement('canvas');
    canvas.id = 'city';
    $('city').replaceWith(canvas);

    $('beams').replaceChildren();
    map = {
        city, center, ground, camera, canvas,
        radius: extent * 0.54,
        goal: { ...camera, yaw: 0.35, distance: 2020 },
        light: { x: center.x, y: center.y, strength: 0, goal: 0 },
        stores: data.stores,
        player: data.player,
        startedAt: performance.now(),
        lastFrame: performance.now(),
        width: 0,
        height: 0,
        renderer: createRenderer(canvas, city),
    };

    data.stores.forEach(createStore);
    map.playerLabel = createElement('div', 'you', text('map.you'));
    map.north = createElement('div', 'north', 'N');
    $('pins').replaceChildren(map.north, map.playerLabel, ...data.stores.map((store) => store.pin));
    $('stores').replaceChildren(...data.stores.map((store) => store.row));
    $('map-title').textContent = text('map.title');
    $('map-hint').textContent = text('map.hint');
    $('map-close').setAttribute('aria-label', text('map.close'));
    $('choose').textContent = text('map.choose');
    $('jammer').textContent = text(data.hasJammer ? 'map.has_jammer' : 'map.need_jammer');
    $('jammer').classList.toggle('is-missing', !data.hasJammer);
    $('map').hidden = false;

    const chosen = data.stores.findIndex((store) => store.status === 'chosen');
    const free = data.stores.findIndex((store) => store.status === 'free');
    selectStore(Math.max(chosen >= 0 ? chosen : free, 0));
    requestAnimationFrame(renderMap);
}

function closeMap() {
    if (!map) return;
    map.renderer?.release();
    map = null;
    $('map').hidden = true;
}

function place(element, point) {
    element.style.transform = `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px)`;
}

function renderMap(now) {
    if (!map) return;
    const { canvas, camera, goal, light } = map;
    const seconds = Math.min((now - map.lastFrame) / 1000, 0.1);
    map.lastFrame = now;

    const width = $('viewport').clientWidth;
    const height = $('viewport').clientHeight;
    if (width !== map.width || height !== map.height) {
        map.width = width;
        map.height = height;
        canvas.width = width * devicePixelRatio;
        canvas.height = height * devicePixelRatio;
    }

    const ease = reducedMotion ? 1 : 1 - Math.exp(-seconds * 3.2);
    for (const key of ['x', 'y', 'yaw', 'pitch', 'distance']) camera[key] += (goal[key] - camera[key]) * ease;
    light.strength += (light.goal - light.strength) * ease;
    const progress = reducedMotion ? 1 : clamp((now - map.startedAt) / 1100, 0, 1);

    const matrix = cameraMatrix(camera, width / height);
    map.renderer?.draw(matrix, { ...map, growth: 1 - (1 - progress) ** 3 });

    for (const store of map.stores) {
        const base = groundAt(store);
        const foot = project(matrix, [store.x, store.y, base]);
        const head = project(matrix, [store.x, store.y, base + PIN_HEIGHT]);
        // The label stays readable even when the shop is outside of the view.
        head.x = clamp(head.x, store.pin.offsetHeight, map.width - store.pin.offsetWidth);
        head.y = clamp(head.y, store.pin.offsetHeight * 1.4, map.height - store.pin.offsetHeight);
        for (const [name, value] of Object.entries({ x1: foot.x, y1: foot.y, x2: head.x, y2: head.y })) store.beam.setAttribute(name, value.toFixed(1));
        place(store.pin, head);
    }
    place(map.playerLabel, project(matrix, [map.player.x, map.player.y, groundAt(map.player)]));
    place(map.north, project(matrix, [map.center.x, map.center.y + map.radius * 0.92, map.ground]));
    requestAnimationFrame(renderMap);
}

$('viewport').addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;
    $('viewport').setPointerCapture(event.pointerId);
});
$('viewport').addEventListener('pointermove', (event) => {
    if (!map || !$('viewport').hasPointerCapture(event.pointerId)) return;
    map.goal.yaw += event.movementX * 0.006;
    map.goal.pitch = clamp(map.goal.pitch + event.movementY * 0.004, 0.4, 1.35);
});
$('viewport').addEventListener('wheel', (event) => {
    if (map) map.goal.distance = clamp(map.goal.distance * (event.deltaY > 0 ? 1.12 : 0.89), 900, 2600);
}, { passive: true });

$('choose').addEventListener('click', () => sendResult(map.selected + 1)); // Lua counts from 1
$('map-close').addEventListener('click', () => sendResult());
