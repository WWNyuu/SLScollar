# SLS COLLAR for the MiG-29A

**C**ombat **O**verlay and **L**ink **L**ayer, **A**vionics **R**etrofit, by Short Leash Systems. Formerly the MiG-29 WW MFD of the 59th TFW "Dongos".

A modern cockpit and avionics for the DCS MiG-29A Fulcrum, version 0.5 (coming soon, the download today is still 0.4.37): three cockpits (Polish, Tall MFI and Wide MFI), a datalink SA page on a moving map, PICTURE and intercept steering, NAV with time on target, fuel planning, stores, RWR with missile warnings, a terrain page with TERRAIN and PULL UP, a helmet display and optional HUD symbols. Optional extras: a Link 16 overlay, extra weapons, air-to-air refuelling with a fixed or a folding probe, and carrier operations with catapult and arresting hook.

**Website and pilot manual:** see the GitHub Pages site of this repository (`index.html`, `manual.html`). The planner also runs online at `planner/` (the WW DTC Planner, with the F-15C SIT and Su-27 Radio planners).

## Requirements

- DCS: MiG-29A Fulcrum (full-fidelity module)
- Windows. Nothing else: the setup brings the cockpits.
- For the deck crew on the American carriers: ED's Supercarrier module.

## Install

1. Download the setup from the latest release: https://github.com/WWNyuu/vitezovi-mig29-mfd/releases/latest/download/SLS_COLLAR_Setup_web.exe (under 1 MB). It is not code-signed: on Windows SmartScreen choose "More info", then "Run anyway".
2. Run it with DCS closed. It finds DCS and asks where you fly most (MP-safe or Everything) and which cockpit you want.
3. SLS Hub stays in the tray: options, cockpit choice, MP-safe mode, Repair after a DCS update, updates with one click.
4. In the jet: battery on, press PWR (top-left rocker on the MFD), choose a cartridge.

## Multiplayer

In the public version the datalink fails the integrity check on purpose, and HUD symbols, goggles, the glass monocle, extra weapons, ECM, air refuelling and carrier operations fail it too. MP-safe mode in SLS Hub (close DCS, press Apply) takes them all out and puts them back.

## Credits

SLS COLLAR (MFD pages, start-up, datalink, Link 16 overlay, air refuelling, IFR probe, setup, SLS Hub and planner): Short Leash Systems / 59th TFW "Dongos". COLLAR Cockpit (MFD, UFCP keypad, radio display, model and textures): Short Leash Systems, built in reference to two real upgrades of the MiG-29: the Polish Air Force one (Polish cockpit) and the one with the MFI-55 display (MFI cockpits). DCS World and the MiG-29A Fulcrum: Eagle Dynamics. MFD font: Share Tech Mono (SIL Open Font License).

## The website

Plain HTML, no build step. `site.css` and `site.js` are shared by `index.html`, `manual.html`, `history.html` and `manual-0.4.37.html`. Text that is only true before or after the release carries the class `soon` or `out`; the one line at the top of `site.css` picks which of them shows. A release gets a new section at the top of `history.html`.
