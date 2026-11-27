# Scene Selector

A compact Home Assistant card for picking a lighting scene or running a script. Show them as a row of buttons or as a dropdown menu. You can add a choice that hands the lights back to Adaptive Lighting.

![Scene Selector in a light theme: a button row with names, a row with icons only, and an open dropdown menu](images/screenshot-light.png)

English and Norwegian (bokmål). [Norsk nedenfor](#norsk).

- **Button row or dropdown menu.** Choose in the visual editor. The button row has no title: only the buttons, with icon and name or icons only.
- **Scenes and scripts.** Mix scenes and scripts in one card. A tap turns on the scene or runs the script.
- **Shows the active scene.** The card marks the scene that was turned on last, also when it was turned on by an automation, a voice assistant or another card.
- **Adaptive Lighting (optional).** One extra choice turns the selected Adaptive Lighting switches on and removes their manual control, so the lights follow the time of day again.
- **Theme colours.** The active scene uses your theme's primary colour, or a colour you choose per scene. Works in light and dark mode.
- **Fits one row** in the sections view. Works with a keyboard and a screen reader.
- Language follows your Home Assistant profile.

| Dark theme | Visual editor |
|---|---|
| ![Scene Selector in a dark theme](images/screenshot-dark.png) | ![The visual editor](images/editor.png) |

## Install

**HACS (recommended)**

1. In HACS, open **⋮ → Custom repositories** and add `https://github.com/sonkarlsen/Scene-Selector` with type **Dashboard**.
2. Install **Scene Selector**.
3. Reload the browser. In the companion app: **Settings → Companion app → Debugging → Reset frontend cache**.

**Manual**

1. Copy `scene-selector-card.js` to `/config/www/`.
2. Under **Settings → Dashboards → ⋮ → Resources**, add `/local/scene-selector-card.js` as a **JavaScript module**.
3. Reload the browser.

## Set up

Add the card from the card picker (**Scene Selector**) and use the visual editor:

- **Layout:** button row or dropdown menu, and whether to show icon and name or the icon only. The dropdown menu gets the title "Select scene" ("Velg stemning" in Norwegian), which you can change.
- **Scenes:** add scenes and scripts, drag them into order (or use the arrows), and open a scene to change its name, icon and colour when active.
- **Adaptive lighting:** turn it on to add the Adaptive choice. It resumes Adaptive Lighting on all Adaptive Lighting switches, or only on the switches you pick.

Or in YAML:

```yaml
type: custom:scene-selector-card
mode: buttons          # buttons or dropdown
show_names: true       # false: icons only
scenes:
  - entity: scene.bright
  - entity: scene.dim
    name: Evening
    icon: mdi:weather-sunset
    color: amber
  - entity: scene.night
  - entity: scene.all_off
adaptive:
  enabled: true        # resumes all Adaptive Lighting switches
```

| Option | Default | Description |
|---|---|---|
| `mode` | `buttons` | `buttons` or `dropdown`. |
| `show_names` | `true` | Show the scene name next to the icon. `false` shows icons only. |
| `title` | `Select scene` | Title to the left of the dropdown menu. Only used with `mode: dropdown`. Without it, the title is "Select scene" in English and "Velg stemning" in Norwegian. |
| `scenes` | – | List of scenes and scripts. Each has `entity` (`scene.*` or `script.*`) and optional `name`, `icon` and `color`. |
| `scenes[].color` | theme primary colour | Colour when active: `red`, `orange`, `amber`, `yellow`, `green`, `teal`, `blue`, `indigo`, `purple`, `pink`, `grey` or a hex code. |
| `adaptive.enabled` | `false` | Add the Adaptive Lighting choice as the last option. |
| `adaptive.switches` | all | The main Adaptive Lighting switches to resume (not the sleep mode or adapt switches). Leave it out to resume Adaptive Lighting on every Adaptive Lighting switch in Home Assistant. |
| `adaptive.name` | `Adaptive` | Name of the choice. |
| `adaptive.icon` | `mdi:creation` | Icon of the choice. |

Name and icon default to the scene's own name and icon in Home Assistant.

### How the active scene is found

A scene in Home Assistant has no on or off state; its state is the time it was last turned on. A script keeps that time in `last_triggered`. The card marks the scene or script that was used last. When the Adaptive Lighting choice is used, it is marked as long as all its switches are on.

### Coming from nordic-scene-selector

The card reads the older `nordic-scene-selector` options. Change `type` to `custom:scene-selector-card` and the card shows a dropdown menu with your old title. Open the visual editor once to save the options in the new format.

## Requirements

- Home Assistant 2024.11 or newer.
- For the Adaptive Lighting choice: the [Adaptive Lighting](https://github.com/basnijholt/adaptive-lighting) integration.

---

## Norsk

Et kompakt kort for å velge lysscene eller kjøre et script i Home Assistant. Vis dem som en knapperad eller som en nedtrekksmeny. Du kan legge til et valg som gir lysene tilbake til Adaptive Lighting.

![Scene Selector på norsk](images/screenshot-light-nb.png)

- **Knapperad eller nedtrekksmeny.** Velg i den visuelle editoren. Knapperaden har ingen tittel, bare knappene, med ikon og navn eller bare ikon.
- **Scener og scripts.** Bland scener og scripts i samme kort. Et trykk slår på scenen eller kjører scriptet.
- **Viser aktiv scene.** Kortet markerer scenen som sist ble slått på, også når en automasjon, en taleassistent eller et annet kort slo den på.
- **Adaptive Lighting (valgfritt).** Ett ekstra valg slår på de valgte Adaptive Lighting-bryterne og fjerner manuell styring, slik at lyset igjen følger tiden på døgnet.
- **Temafarger.** Aktiv scene bruker temaets hovedfarge, eller en farge du velger for hver scene. Virker i lyst og mørkt modus.
- **Passer i én rad** i seksjonsvisningen. Kan brukes med tastatur og skjermleser.
- Språket følger profilen din i Home Assistant.

**Installer:** I HACS, åpne **⋮ → Egendefinerte repositorier**, legg til `https://github.com/sonkarlsen/Scene-Selector` med typen **Dashboard**, og installer **Scene Selector**. Last inn nettleseren på nytt.

**Sett opp:** Legg til kortet fra kortvelgeren (**Scene Selector**). Nedtrekksmenyen får tittelen «Velg stemning», som du kan endre. Adaptiv gjenopptar Adaptive Lighting på alle Adaptive Lighting-bryterne, eller bare på dem du velger. I editoren velger du visning, legger til scener, drar dem i rekkefølge og åpner en scene for å endre navn, ikon og farge når aktiv. Slå på **Adaptiv belysning** og velg bryterne hvis du bruker Adaptive Lighting.

**Fra nordic-scene-selector:** Endre `type` til `custom:scene-selector-card`. Kortet leser de gamle innstillingene og viser en nedtrekksmeny med den gamle tittelen. Åpne editoren én gang for å lagre i det nye formatet.

## License

MIT
