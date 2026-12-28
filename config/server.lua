return {
    minimumCops = 0,

    contractTime = 20 * 60,   -- seconds the player has to disable the alarm after choosing the shop
    powerOffTime = 10 * 60,   -- seconds the alarm stays off, the shop can be robbed until then
    storeCooldown = 60 * 60,  -- seconds from disabling the alarm until the shop can be chosen again
    failCooldown = 60,        -- seconds the box stays locked after a lost minigame

    -- Chance (0-100) of alerting the police
    alertChanceOnFail = 50,
    alertChanceOnSuccess = 0, -- the jammer keeps the alarm silent
    alertChanceOnCase = 25,   -- rolled for every smashed case, one alert per robbery at most

    -- Exactly one of these comes out of a case, the chances add up to 100
    caseRewards = {
        { item = 'gun_parts', chance = 55, min = 1, max = 9 },
        { item = 'ammo-9', chance = 30, min = 15, max = 45 },
        { item = 'WEAPON_PISTOL', chance = 15, min = 1, max = 1, metadata = { registered = false } }, -- no serial number
    },
    registerReward = { item = 'black_money', min = 1000, max = 2000 },
}
