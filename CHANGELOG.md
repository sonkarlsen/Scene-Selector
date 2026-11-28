# Changelog

## 1.2.2

- The dropdown menu lines up with the right edge of its button again, also in the Home Assistant app on iPhone. Browsers that support CSS anchor positioning (Safari 26, Chrome 125 and newer) tie the menu to the button themselves; others keep the measured placement.
- Fixed: when an Adaptive Lighting switch was unavailable, the Adaptive choice could treat a newer profile's Sleep Mode, Adapt Color or Adapt Brightness switch (`switch.adaptive_lighting_<name>_sleep_mode`) as a main switch.

## 1.2.1

- Fixed: the dropdown menu could open far away from the button (seen in the Home Assistant app on iPhone). The menu now checks where it really landed and moves until it sits right under the button. The entrance animation no longer pushes it a few pixels too low.

## 1.2.0

- Scripts can be added next to scenes, in the editor and in YAML (`script.*` under `scenes`). A tap runs the script, and the card marks the scene or script that was used last.

## 1.1.2

- Fixed: the visual editor did not open for a card without an `adaptive` section ("Cannot read properties of undefined (reading 'enabled')").

## 1.1.1

- The dropdown menu now has the same background as the card in every theme, also themes with see-through (glass) cards. Text and dividers follow the theme too.

## 1.1.0

- The dropdown menu always has a title: "Select scene" in English and "Velg stemning" in Norwegian. It's filled in in the editor and can be changed.
- The Adaptive choice resumes Adaptive Lighting on all Adaptive Lighting switches by default. You can still pick specific switches.
- Dropdown menu: placed correctly inside containers that change the position of fixed elements (such as Home Assistant's sections), works in browsers without the popover API, fits the screen, and closes when the page scrolls - also inside Home Assistant's own scroll areas. It no longer closes when a mobile browser's address bar slides in or out.

## 1.0.0

- First version: pick a lighting scene from a button row (icon and name, or icons only) or a dropdown menu.
- Marks the scene that was turned on last, also from automations and other cards.
- Optional choice that hands the lights back to Adaptive Lighting.
- Visual editor: choose the layout, add and drag scenes into order, set name, icon and colour per scene.
- Reads the options of the older nordic-scene-selector card.
- English and Norwegian, following the Home Assistant profile.
