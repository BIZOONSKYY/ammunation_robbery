local config = require 'config.shared'

local anims = {
    case = { dict = 'missheist_jewel', clips = { 'smash_case_tray_a', 'smash_case_d', 'smash_case_e' }, flag = 1 },
    register = { dict = 'oddjobs@shop_robbery@rob_till', clips = { 'loop' }, flag = 1 },
}
local icons = { case = 'fa-solid fa-gun', register = 'fa-solid fa-cash-register' }
local grabAnim = { dict = 'anim@heists@ornate_bank@grab_cash_heels', clip = 'grab' }
local glassDelay = 350  -- ms from the start of the animation until the hand hits the glass
local grabDelay = 2500  -- ms from breaking the glass until the player starts taking things out

---@param coords vector3
local function breakGlass(coords)
    lib.requestNamedPtfxAsset('scr_jewelheist')
    UseParticleFxAsset('scr_jewelheist')
    StartNetworkedParticleFxNonLoopedAtCoord('scr_jewel_cab_smash', coords.x, coords.y, coords.z, 0.0, 0.0, 0.0, 1.0, false, false, false)
    RemoveNamedPtfxAsset('scr_jewelheist')
    PlaySoundFromCoord(-1, 'Glass_Smash', coords.x, coords.y, coords.z, '', true, 15.0, false)
end

---@param store number
---@param spot number
local function loot(store, spot)
    local spotType = config.spots[spot].type
    local coords = config.stores[store].spots[spot]
    local isStarted, reason = lib.callback.await('ammunation_robbery:server:startLoot', false, store, spot)
    if not isStarted then
        if reason then exports.qbx_core:Notify(locale(reason), 'error') end
        return
    end

    TaskTurnPedToFaceCoord(cache.ped, coords.x, coords.y, coords.z, 600)
    Wait(600)

    local canContinue = CanContinueNear(coords, config.maxSpotDistance)
    local isLooting = true
    if spotType == 'case' then
        CreateThread(function()
            Wait(glassDelay)
            if not isLooting then return end
            breakGlass(coords)
            Wait(grabDelay)
            if isLooting then lib.playAnim(cache.ped, grabAnim.dict, grabAnim.clip, 3.0, 3.0, -1, 1, 0, false, false, false) end
        end)
    end
    CreateThread(function()
        while isLooting do
            if not canContinue() and lib.progressActive() then
                lib.cancelProgress()
                return
            end
            Wait(200)
        end
    end)

    local anim = anims[spotType]
    local isDone = lib.progressBar({
        duration = config.lootDuration[spotType],
        label = locale('info.' .. spotType),
        useWhileDead = false,
        canCancel = true,
        disable = { move = true, car = true, combat = true },
        anim = { dict = anim.dict, clip = anim.clips[math.random(#anim.clips)], flag = anim.flag },
    })
    isLooting = false
    StopAnimTask(cache.ped, grabAnim.dict, grabAnim.clip, 1.0)

    if not isDone then
        TriggerServerEvent('ammunation_robbery:server:cancelLoot')
        exports.qbx_core:Notify(locale('error.canceled'), 'error')
        return
    end

    local label, count = lib.callback.await('ammunation_robbery:server:finishLoot', false)
    if label then
        exports.qbx_core:Notify(locale('success.looted', label, count), 'success')
    else
        exports.qbx_core:Notify(locale('error.canceled'), 'error')
    end
end

for store = 1, #config.stores do
    for spot = 1, #config.spots do
        local spotType = config.spots[spot].type
        exports.ox_target:addSphereZone({
            coords = config.stores[store].spots[spot],
            radius = config.spotRadius,
            options = {
                {
                    name = 'ammunation_loot',
                    icon = icons[spotType],
                    label = locale('target.' .. spotType),
                    distance = config.spotDistance,
                    canInteract = function()
                        if IsBusy() or not GlobalState.ammunationPowerOff[store] then return false end
                        return not GlobalState.ammunationLooted[store][spot] and IsAbleToAct()
                    end,
                    onSelect = function() RunOnce(loot, store, spot) end,
                },
            },
        })
    end
end
