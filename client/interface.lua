local config = require 'config.shared'

local extraTime = 5000 -- ms after the minigame's own limit, gives the mouse back if the interface stops responding

local viewId = 0
---@type { id: number, promise: table }?
local activeView

---@param result any
local function finishView(result)
    if not activeView then return end
    local view = activeView
    activeView = nil
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'close' })
    view.promise:resolve(result)
end

function IsInterfaceOpen()
    return activeView ~= nil
end

---Shows a view and blocks until the player is done with it.
---@param data table
---@param canContinue fun(): boolean the view is closed once this returns false
---@param timeLimit? number ms
---@return any result `nil` if the view was closed
local function showView(data, canContinue, timeLimit)
    if activeView then return end

    viewId += 1
    local view = { id = viewId, promise = promise.new() }
    activeView = view

    data.id = viewId
    data.texts = lib.getLocales()
    SendNUIMessage(data)
    SetNuiFocus(true, true)

    CreateThread(function()
        local endsAt = timeLimit and GetGameTimer() + timeLimit
        while activeView == view do
            if endsAt and GetGameTimer() > endsAt or not canContinue() then
                finishView('aborted')
                return
            end
            Wait(200)
        end
    end)

    local result = Citizen.Await(view.promise)
    if result ~= 'aborted' then return result end
end

---Heights of the city around the shops, row by row from the south-west corner.
---@return { size: number, cell: number, minX: number, minY: number, bottom: number[], top: number[] }
local function getCity()
    local map = config.map
    local count = math.floor(map.size / map.cell)
    local bottom, top = {}, {}
    for row = 0, count - 1 do
        for column = 0, count - 1 do
            local x, y = map.minX + (column + 0.5) * map.cell, map.minY + (row + 0.5) * map.cell
            bottom[#bottom + 1] = math.floor(GetHeightmapBottomZForPosition(x, y) + 0.5)
            top[#top + 1] = math.floor(GetHeightmapTopZForPosition(x, y) + 0.5)
        end
    end
    return { size = count, cell = map.cell, minX = map.minX, minY = map.minY, bottom = bottom, top = top }
end

---@param states { status: string, minutes: number? }[]
---@param hasJammer boolean
---@param canContinue fun(): boolean
---@return number? index of the chosen shop
function OpenStoreMap(states, hasJammer, canContinue)
    local position = GetEntityCoords(cache.ped)
    local stores = {}
    for i = 1, #config.stores do
        local store = config.stores[i]
        stores[i] = {
            name = store.name,
            game = store.game,
            x = store.shop.x,
            y = store.shop.y,
            distance = math.floor(#(position - store.shop) / 10 + 0.5) * 10,
            status = states[i].status,
            minutes = states[i].minutes,
        }
    end

    return showView({
        action = 'map',
        city = getCity(),
        stores = stores,
        player = { x = position.x, y = position.y },
        hasJammer = hasJammer,
    }, canContinue)
end

---@param game 'frequency' | 'wires' | 'memory'
---@param canContinue fun(): boolean
---@return boolean? isSuccess `nil` if the minigame was aborted
function PlayBoxGame(game, canContinue)
    local settings = config.games[game]
    return showView({ action = 'game', game = game, settings = settings }, canContinue, settings.time * 1000 + extraTime)
end

RegisterNUICallback('result', function(data, cb)
    cb({})
    if not activeView or data.id ~= activeView.id then return end
    finishView(data.result == nil and 'aborted' or data.result)
end)

RegisterNUICallback('sound', function(data, cb)
    cb({})
    PlaySoundFrontend(-1, data.isError and 'ERROR' or 'SELECT', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
end)
