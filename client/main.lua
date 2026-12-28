local config = require 'config.shared'

local workAnim = { dict = 'anim@amb@clubhouse@tutorial@bkr_tut_ig3@', clip = 'machinic_loop_mechandplayer' }

local isBusy = false

function IsBusy()
    return isBusy
end

---@type { store: number, expiresAt: number }?
local contract

function IsAbleToAct()
    local metadata = QBX.PlayerData.metadata
    return metadata and not metadata.ishandcuffed and not LocalPlayer.state.isDead and not cache.vehicle or false
end

---@param coords vector3
---@param distance number
---@return fun(): boolean
function CanContinueNear(coords, distance)
    return function()
        return IsAbleToAct() and #(GetEntityCoords(cache.ped) - coords) <= distance
    end
end

local function talkToContact()
    local states, hasJammer = lib.callback.await('ammunation_robbery:server:getStores', false)
    if not states then return end

    local contact = config.contact
    local index = OpenStoreMap(states, hasJammer, CanContinueNear(contact.coords.xyz, contact.distance + 2.0))
    if not index then return end

    local duration, reason = lib.callback.await('ammunation_robbery:server:choose', false, index)
    if not duration then
        if reason then exports.qbx_core:Notify(locale(reason), 'error') end
        return
    end

    local store = config.stores[index]
    contract = { store = index, expiresAt = GetGameTimer() + duration * 1000 }
    SetNewWaypoint(store.box.x, store.box.y)
    exports.qbx_core:Notify(locale('success.chosen', store.name), 'success', 8000)
end

---@param coords vector3
local function playSparks(coords)
    lib.requestNamedPtfxAsset('core')
    UseParticleFxAsset('core')
    StartParticleFxNonLoopedAtCoord('ent_dst_elec_fire_sp', coords.x, coords.y, coords.z + 0.5, 0.0, 0.0, 0.0, 1.0, false, false, false)
    RemoveNamedPtfxAsset('core')
end

---@param index number
local function cutPower(index)
    local store = config.stores[index]
    local isStarted, reason, seconds = lib.callback.await('ammunation_robbery:server:startCut', false)
    if not isStarted then
        if reason == 'error.no_contract' then contract = nil end
        if reason then exports.qbx_core:Notify(locale(reason, seconds), 'error') end
        return
    end

    TaskTurnPedToFaceCoord(cache.ped, store.box.x, store.box.y, store.box.z, 800)
    Wait(800)

    lib.playAnim(cache.ped, workAnim.dict, workAnim.clip, 3.0, 3.0, -1, 17, 0, false, false, false)
    local isCut = PlayBoxGame(store.game, CanContinueNear(store.box, config.maxDistance))
    StopAnimTask(cache.ped, workAnim.dict, workAnim.clip, 1.0)

    if isCut == nil then
        TriggerServerEvent('ammunation_robbery:server:cancelCut')
        exports.qbx_core:Notify(locale('error.canceled'), 'error')
        return
    end

    local minutes = lib.callback.await('ammunation_robbery:server:finishCut', false, isCut)
    if not minutes then
        exports.qbx_core:Notify(locale(isCut and 'error.canceled' or 'error.failed'), 'error')
        return
    end

    contract = nil
    playSparks(store.box)
    exports.qbx_core:Notify(locale('success.power_off', minutes), 'success', 8000)
end

---Only one thing at a time: the map, the box or a display case.
---@param action fun(...)
function RunOnce(action, ...)
    if isBusy then return end
    isBusy = true
    action(...)
    isBusy = false
end

for i = 1, #config.stores do
    exports.ox_target:addSphereZone({
        coords = config.stores[i].box + vec3(0.0, 0.0, 0.5), -- the given heights are close to the ground
        radius = 1.2,
        options = {
            {
                name = 'ammunation_cut_power',
                icon = 'fa-solid fa-plug-circle-xmark',
                label = locale('target.cut_power'),
                distance = config.boxDistance + 0.5,
                canInteract = function()
                    return not isBusy and contract ~= nil and contract.store == i
                        and contract.expiresAt > GetGameTimer() and IsAbleToAct()
                end,
                onSelect = function() RunOnce(cutPower, i) end,
            },
        },
    })
end

local contactPoint = lib.points.new({
    coords = config.contact.coords.xyz,
    distance = 60.0,
})

function contactPoint:onEnter()
    if self.entity then return end
    local contact = config.contact
    local model = lib.requestModel(contact.model)
    if not model then return end

    local ped = CreatePed(0, model, contact.coords.x, contact.coords.y, contact.coords.z, contact.coords.w, false, true)
    SetModelAsNoLongerNeeded(model)
    FreezeEntityPosition(ped, true)
    SetEntityInvincible(ped, true)
    SetBlockingOfNonTemporaryEvents(ped, true)
    TaskStartScenarioInPlace(ped, contact.scenario, 0, true)
    self.entity = ped

    exports.ox_target:addLocalEntity(ped, {
        {
            name = 'ammunation_contact',
            icon = 'fa-solid fa-user-secret',
            label = locale('target.start'),
            distance = contact.distance,
            canInteract = function() return not isBusy and IsAbleToAct() end,
            onSelect = function() RunOnce(talkToContact) end,
        },
    })
end

function contactPoint:onExit()
    if not self.entity then return end
    exports.ox_target:removeLocalEntity(self.entity)
    DeleteEntity(self.entity)
    self.entity = nil
end

RegisterNetEvent('QBCore:Client:OnPlayerUnload', function() contract = nil end)

AddEventHandler('onResourceStop', function(resource)
    if resource ~= cache.resource then return end
    if contactPoint.entity then DeleteEntity(contactPoint.entity) end
    if IsInterfaceOpen() then SetNuiFocus(false, false) end
end)
