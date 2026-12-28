local config = require 'config.server'
local sharedConfig = require 'config.shared'

local stores = sharedConfig.stores

---@class StoreState
---@field availableAt number seconds, when the shop can be chosen again
---@field unlockedAt number seconds, when the box can be used again after a lost minigame

---@type StoreState[]
local states = {}
---@type table<number, { store: number, expiresAt: number }> chosen shops by player
local contracts = {}
---@type table<number, { store: number, startedAt: number }> running minigames by player
local sessions = {}

local powerOff = {}
for i = 1, #stores do
    states[i] = { availableAt = 0, unlockedAt = 0 }
    powerOff[i] = false
end
GlobalState.ammunationPowerOff = powerOff

---@param source number
---@param coords vector3
---@param distance number
local function isNear(source, coords, distance)
    return #(GetEntityCoords(GetPlayerPed(source)) - coords) <= distance
end

---@param source number
local function isAbleToAct(source)
    local player = exports.qbx_core:GetPlayer(source)
    local metadata = player and player.PlayerData.metadata
    return metadata and not metadata.ishandcuffed and not Player(source).state.isDead
end

---@param source number
local function getContract(source)
    local contract = contracts[source]
    if contract and contract.expiresAt <= os.time() then
        contracts[source] = nil
        return
    end
    return contract
end

---@param source number
---@param index number
local function isReservedByOther(source, index)
    for src in pairs(contracts) do
        if src ~= source then
            local contract = getContract(src)
            if contract and contract.store == index then return true end
        end
    end
    return false
end

---@param source number
---@param coords vector3
---@param chance number
local function alertPolice(source, coords, chance)
    if math.random(100) > chance then return end
    TriggerEvent('police:server:policeAlert', locale('info.police_alert'), nil, source, coords)
end

local function isNearContact(source)
    return isNear(source, sharedConfig.contact.coords.xyz, sharedConfig.contact.distance + 3.0)
end

---@param index number
local function cutPower(index)
    ResetLoot(index)
    powerOff[index] = true
    GlobalState.ammunationPowerOff = powerOff
    SetTimeout(config.powerOffTime * 1000, function()
        powerOff[index] = false
        GlobalState.ammunationPowerOff = powerOff
    end)
end

---@return { status: 'free' | 'chosen' | 'reserved' | 'cooldown', minutes: number? }[]? storeList
---@return boolean? hasJammer
lib.callback.register('ammunation_robbery:server:getStores', function(source)
    if not isNearContact(source) then return end

    local now = os.time()
    local contract = getContract(source)
    local list = {}
    for i = 1, #stores do
        local wait = states[i].availableAt - now
        if contract and contract.store == i then
            list[i] = { status = 'chosen' }
        elseif wait > 0 then
            list[i] = { status = 'cooldown', minutes = math.ceil(wait / 60) }
        elseif isReservedByOther(source, i) then
            list[i] = { status = 'reserved' }
        else
            list[i] = { status = 'free' }
        end
    end
    return list, exports.ox_inventory:GetItemCount(source, sharedConfig.jammer) > 0
end)

---@param index number
---@return number? duration seconds left to disable the alarm
---@return string? reason locale key
lib.callback.register('ammunation_robbery:server:choose', function(source, index)
    if type(index) ~= 'number' or not stores[index] then return end
    if not isNearContact(source) or not isAbleToAct(source) then return end
    if exports.qbx_core:GetDutyCountType('leo') < config.minimumCops then return nil, 'error.no_police' end
    if states[index].availableAt > os.time() then return nil, 'error.cooldown' end
    if isReservedByOther(source, index) then return nil, 'error.reserved' end

    sessions[source] = nil
    contracts[source] = { store = index, expiresAt = os.time() + config.contractTime }
    return config.contractTime
end)

---@return boolean isStarted
---@return string? reason locale key
---@return number? seconds until the box unlocks
lib.callback.register('ammunation_robbery:server:startCut', function(source)
    local contract = getContract(source)
    if not contract then return false, 'error.no_contract' end

    local index = contract.store
    if not isNear(source, stores[index].box, sharedConfig.maxDistance) or not isAbleToAct(source) then return false end
    if exports.ox_inventory:GetItemCount(source, sharedConfig.jammer) < 1 then return false, 'error.no_jammer' end

    local lockedFor = states[index].unlockedAt - os.time()
    if lockedFor > 0 then return false, 'error.locked', lockedFor end

    sessions[source] = { store = index, startedAt = GetGameTimer() }
    return true
end)

---@param isSuccess boolean result of the minigame
---@return number? minutes the alarm stays off for
lib.callback.register('ammunation_robbery:server:finishCut', function(source, isSuccess)
    local session = sessions[source]
    sessions[source] = nil
    if not session then return end

    local index = session.store
    local store = stores[index]
    if isSuccess ~= true then
        states[index].unlockedAt = os.time() + config.failCooldown
        alertPolice(source, store.box, config.alertChanceOnFail)
        return
    end

    -- The contract may have run out during the minigame, whoever started in time may still finish.
    if GetGameTimer() - session.startedAt < sharedConfig.games[store.game].minTime
        or not isNear(source, store.box, sharedConfig.maxDistance)
        or not isAbleToAct(source)
        or states[index].availableAt > os.time()
        or not exports.ox_inventory:RemoveItem(source, sharedConfig.jammer, 1) then return end

    contracts[source] = nil
    states[index].availableAt = os.time() + config.storeCooldown
    cutPower(index)
    alertPolice(source, store.box, config.alertChanceOnSuccess)
    return math.floor(config.powerOffTime / 60)
end)

RegisterNetEvent('ammunation_robbery:server:cancelCut', function()
    sessions[source] = nil
end)

---@param src number
local function forgetPlayer(src)
    sessions[src] = nil
    contracts[src] = nil
end

AddEventHandler('playerDropped', function() forgetPlayer(source) end)
AddEventHandler('QBCore:Server:OnPlayerUnload', forgetPlayer)
