fx_version 'cerulean'
game 'gta5'
lua54 'yes'
use_experimental_fxv2_oal 'yes'

name 'ammunation_robbery'
author 'GLUTEK'
description 'Ammu-Nation robbery: pick a shop on a 3D map, jam the alarm, smash the cases and empty the till'
version '1.0.0'

shared_scripts {
    '@ox_lib/init.lua',
    'locale.lua',
}

client_scripts {
    '@qbx_core/modules/playerdata.lua',
    'client/interface.lua',
    'client/main.lua',
    'client/loot.lua',
}

server_scripts {
    'server/main.lua',
    'server/loot.lua',
}

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/*.css',
    'html/*.js',
    'html/icons/*.svg',
    'locales/*.json',
    'config/shared.lua',
}

dependencies {
    'ox_lib',
    'ox_target',
    'ox_inventory',
    'qbx_core',
}
