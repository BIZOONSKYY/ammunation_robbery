local config = {
    jammer = 'signal_jammer', -- sold by the homeless man, see the Homeless shop in ox_inventory/data/shops.lua

    contact = {
        model = `s_m_y_dealer_01`,
        scenario = 'WORLD_HUMAN_SMOKING',
        coords = vec4(-3.42, -1086.24, 25.67, 160.0),
        distance = 2.0,
    },

    boxDistance = 1.5,
    maxDistance = 4.0, -- the minigame stops when the player ends up further away from the box than this

    -- shop: position on the map, box: the electrical box
    -- counter: the till on the counter and the direction of the interior, taken from the game's own gunclub_shop script
    -- game: frequency | wires | memory
    stores = {
        {
            name = 'Legion Square',
            shop = vec3(23.68, -1106.46, 29.91),
            counter = vec4(23.69, -1106.46, 29.92, 160.0),
            box = vec3(6.08, -1113.36, 28.86),
            game = 'frequency',
        },
        {
            name = 'Little Seoul',
            shop = vec3(-660.92, -934.10, 21.94),
            counter = vec4(-660.93, -934.10, 21.95, 180.0),
            box = vec3(-678.90, -924.25, 23.29),
            game = 'wires',
        },
        {
            name = 'Hawick',
            shop = vec3(252.85, -51.62, 70.0),
            counter = vec4(252.86, -51.63, 70.06, 70.0),
            box = vec3(216.66, -50.25, 69.24),
            game = 'memory',
        },
    },

    -- time: seconds the player gets, minTime: ms below which the server does not believe the result
    -- tolerance: how much of the alarm signal may be left, 0 = the waves have to match perfectly, higher = easier
    -- rounds: how many of the 9 blocks light up in each round, showTime: seconds they stay lit
    games = {
        frequency = { time = 75, minTime = 4000, signals = 3, tolerance = 0.4, hold = 1.2 },
        wires = { time = 60, minTime = 3000, wires = 7, cuts = 5, allowedMistakes = 1 },
        memory = { time = 75, minTime = 5000, rounds = { 3, 3, 4, 4 }, showTime = 1.6, allowedMistakes = 2 },
    },

    -- Part of the city shown on the 3D map, sampled from the game's own height map
    map = { minX = -1000.0, minY = -1350.0, size = 1550.0, cell = 50.0 },

    -- What can be robbed while the alarm is off. Every Ammu-Nation has the same furniture, so one layout is enough:
    -- offset is counted from the counter of the shop and turned together with the interior.
    spots = {
        { type = 'register', offset = vec3(0.0, 0.1, -0.1) },
        { type = 'case', offset = vec3(3.5, 0.15, -0.25) },
        { type = 'case', offset = vec3(1.5, 0.12, -0.25) },
        { type = 'case', offset = vec3(0.0, 1.55, -0.25) },
        { type = 'case', offset = vec3(-0.4, 2.9, -0.25) },
        { type = 'case', offset = vec3(4.45, 5.15, -0.25) },
        { type = 'case', offset = vec3(4.45, 7.2, -0.25) },
    },
    spotRadius = 0.65,
    spotDistance = 1.8,
    maxSpotDistance = 3.0, -- robbing stops when the player ends up further away than this

    lootDuration = { case = 7000, register = 10000 }, -- ms
}

---Position of every spot in every shop: store.spots[index]
for i = 1, #config.stores do
    local store = config.stores[i]
    local angle = math.rad(store.counter.w)
    local cos, sin = math.cos(angle), math.sin(angle)
    store.spots = {}
    for j = 1, #config.spots do
        local offset = config.spots[j].offset
        store.spots[j] = vec3(
            store.counter.x + offset.x * cos - offset.y * sin,
            store.counter.y + offset.x * sin + offset.y * cos,
            store.counter.z + offset.z
        )
    end
end

return config
