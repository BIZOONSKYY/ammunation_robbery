local config = require 'config.server'
local sharedConfig = require 'config.shared'

local stores = sharedConfig.stores
local spots = sharedConfig.spots
local extraTime = 10000 -- ms after which an unfinished attempt no longer blocks the spot

---@type table<number, table<number, boolean>> emptied spots by shop
local looted = {}
---@type table<number, { store: number, spot: number, startedAt: number }> by player
local attempts = {}
---@type table<number, boolean> shops the police already know about
local alerted = {}

local function publish()
    GlobalState.ammunationLooted = looted
end

---@param store number
function ResetLoot(store)
    looted[store] = {}
    for i = 1, #spots do looted[store][i] = false end
    alerted[store] = nil
    publish()
end

for i = 1, #stores do ResetLoot(i) end

---@param source number
---@param store number
---@param spot number
local function canLoot(source, store, spot)
    local player = exports.qbx_core:GetPlayer(source)
    local metadata = player and player.PlayerData.metadata
    return metadata and not metadata.ishandcuffed and not Player(source).state.isDead
        and #(GetEntityCoords(GetPlayerPed(source)) - stores[store].spots[spot]) <= sharedConfig.maxSpotDistance
end

---@param source number
---@param store number
---@param spot number
local function isOccupied(source, store, spot)
    local now = GetGameTimer()
    for src, attempt in pairs(attempts) do
        if src ~= source and attempt.store == store and attempt.spot == spot
            and now - attempt.startedAt < sharedConfig.lootDuration[spots[spot].type] + extraTime then return true end
    end
    return false
end

---@return table reward one entry of config.caseRewards
local function rollCaseReward()
    local total = 0
    for i = 1, #config.caseRewards do
        total += config.caseRewards[i].chance
    end

    local roll = math.random() * total
    for i = 1, #config.caseRewards do
        local reward = config.caseRewards[i]
        roll -= reward.chance
        if roll < 0 then return reward end
    end
    return config.caseRewards[1]
end

---@param store number
---@param spot number
---@return boolean isStarted
---@return string? reason locale key
lib.callback.register('ammunation_robbery:server:startLoot', function(source, store, spot)
    if type(store) ~= 'number' or type(spot) ~= 'number' or not stores[store] or not spots[spot] then return false end
    if not canLoot(source, store, spot) then return false end
    if not GlobalState.ammunationPowerOff[store] then return false, 'error.power_back' end
    if looted[store][spot] then return false, 'error.looted' end
    if isOccupied(source, store, spot) then return false, 'error.occupied' end

    attempts[source] = { store = store, spot = spot, startedAt = GetGameTimer() }

    if spots[spot].type == 'case' and not alerted[store] and math.random(100) <= config.alertChanceOnCase then
        alerted[store] = true
        TriggerEvent('police:server:policeAlert', locale('info.robbery_alert'), nil, source, stores[store].spots[spot])
    end
    return true
end)

---@return string? label of the item
---@return number? count
lib.callback.register('ammunation_robbery:server:finishLoot', function(source)
    local attempt = attempts[source]
    attempts[source] = nil
    if not attempt then return end

    -- The progress bar starts after this timer does, the second is for its rounding.
    local store, spot = attempt.store, attempt.spot
    if GetGameTimer() - attempt.startedAt < sharedConfig.lootDuration[spots[spot].type] - 1000
        or looted[store][spot] or not canLoot(source, store, spot) then return end

    looted[store][spot] = true
    publish()

    local reward = spots[spot].type == 'case' and rollCaseReward() or config.registerReward
    local count = math.random(reward.min, reward.max)
    local isAdded, reason = exports.ox_inventory:AddItem(source, reward.item, count, reward.metadata)
    if not isAdded then
        if reason ~= 'inventory_full' then return end
        exports.ox_inventory:CustomDrop('Loot', { { reward.item, count, reward.metadata } }, GetEntityCoords(GetPlayerPed(source)))
    end
    return exports.ox_inventory:Items(reward.item).label, count
end)

RegisterNetEvent('ammunation_robbery:server:cancelLoot', function()
    attempts[source] = nil
end)

AddEventHandler('playerDropped', function() attempts[source] = nil end)
AddEventHandler('QBCore:Server:OnPlayerUnload', function(src) attempts[src] = nil end)
