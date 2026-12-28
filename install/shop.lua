-- Add to the table in ox_inventory/data/shops.lua

    -- Sells the jammer needed by ammunation_robbery
    Homeless = {
        name = 'Homeless Man',
        label = 'Talk',
        icon = 'fa-solid fa-comments',
        inventory = {
            { name = 'signal_jammer', price = 1500 }
        }, locations = {
            vec3(17.40, -1410.04, 28.33)
        }, targets = {
            { ped = `a_m_m_tramp_01`, scenario = 'PROP_HUMAN_BUM_BIN', loc = vec3(17.40, -1410.04, 28.33), heading = 90.0, distance = 2.0 }
        }
    },
