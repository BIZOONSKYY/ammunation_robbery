# Ammu-Nation robbery

![Ammu-Nation robbery](.github/preview.jpg)

Free Ammu-Nation robbery for Qbox. [Watch the video](https://youtu.be/9a9mUdpdBx8)

The blackout from the video is not part of the script: the lights stay on, only the alarm goes off.

1. Buy a jammer from the homeless man.
2. Talk to the contact and pick one of three shops on a 3D map of the city.
3. Find the electrical box behind the shop and disable the alarm. Every shop has its own hack:
   radio waves (Legion Square), tangled wires (Little Seoul) or block memory (Hawick).
4. Smash the display cases and empty the till before the alarm comes back.

## Requirements

Qbox (`qbx_core`), `ox_lib`, `ox_target`, `ox_inventory`.
Police alerts are sent with the `police:server:policeAlert` event (`qbx_police`).

## Installation

1. Download `ammunation_robbery.zip` from [Releases](https://github.com/BIZOONSKYY/ammunation_robbery/releases/latest)
   and copy the `ammunation_robbery` folder to your resources.
2. Copy both pictures from `install/images` to `ox_inventory/web/images`.
3. Add the items from `install/items.lua` to `ox_inventory/data/items.lua`.
4. Add the shop from `install/shop.lua` to `ox_inventory/data/shops.lua`.
5. Add `ensure ammunation_robbery` to `server.cfg`, after the resources listed above.

## Configuration

- `config/shared.lua`: shops, electrical boxes, difficulty of the hacks, looting times.
- `config/server.lua`: number of police officers, cooldowns, alert chances, rewards.
- `locales/en.json`: every text. For another language see `locale.lua`.

## Support the project

The script is free. If it is useful on your server, you can [buy me a coffee on Ko-fi](https://ko-fi.com/glutekdev).
Found a bug? Open an issue on GitHub.

## Licence

The code is under the MIT licence, see `LICENSE`. The pictures and icons have their own licences, see `CREDITS.md`.
Please keep both files with the script.
