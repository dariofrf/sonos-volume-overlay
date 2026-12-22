# Sonos Volume Overlay 2.1.1 (experimental)

A local, read-only Sonos volume indicator for rooted LG webOS televisions.
Designed for the Rezcoo eARC audio bypass configuration. No CEC dependency,
no audio processing, no cloud, no Home Assistant.

## Install
Use webOS Dev Manager on a computer connected to the TV (root SSH enabled).
Install the IPK from file, open Sonos Volume Overlay on the TV, enter your
Sonos IPv4 address (required on first use), choose Save & enable, then return to
the HDMI input. Test overlay first. Start once starts without creating a boot
hook. Disable before uninstalling. UPnP must be enabled in the Sonos app.

If Homebrew root access is denied, use a root SSH session on the TV.
Replace SONOS_IP with the speaker address and run:
    APP=/media/developer/apps/usr/palm/applications/org.synnc.sonosvolume
    [ -d "$APP" ] || APP=/media/cryptofs/apps/usr/palm/applications/org.synnc.sonosvolume
    sh "$APP/runtime/control.sh" save SONOS_IP 2000 right false
    sh "$APP/runtime/control.sh" start
Use enable instead of start to persist after reboot.
To stop and remove the boot hook:
    sh "$APP/runtime/control.sh" disable

Log: /tmp/sonos-volume-overlay.log
Config: /var/lib/sonos-volume-overlay/config.json
The watcher subscribes to local Sonos RenderingControl UPnP events (GENA).
It also polls GetVolume and GetMute: 220 ms delay between polls when events
are unavailable or missed, 130 ms during changes without events, 450 ms during changes with events, and 650 ms (1250 after a confirmed live change)
when events are healthy. These are scheduling delays, not guaranteed latency.
It backs off on connection errors. No volume or mute writes to the speaker.
The overlay stays transparent and passive for 6.5 seconds after fading,
reducing repeated window startup and close/relaunch races. Pending changes
are coalesced and failed launch requests are retried up to twice.
The callback listens on the TV's local IPv4 address, checks the Sonos
source address and uses a random token; no port forwarding is required.
If multicast or event callbacks are blocked, the polling fallback still works.
It does not show limit presses that do not change the actual volume.
Changes from any controller (including the Sonos app) can trigger the overlay.
It operates across inputs, not limited to Apple TV.
Private webOS window APIs need on-device verification; transparent HDMI/DV
overlay, input focus, and boot lifecycle have not been tested on hardware.

## Build and test
npm ci
npm test
npx ares-package app --no-minify -o build

The private webOS floating-window approach is adapted from
https://github.com/Nikolay1243/Webos-EARC-Volume-Overlay (MIT, included in
app/LICENSE-upstream). The Sonos client, watcher, service control and UI are
new. This software is unofficial and not affiliated with LG or Sonos.

## Hide LG volume icons (1.1.0)
Optional, OFF by default. Uses the runtime configd key
com.webos.surfacemanager.volumeOSD; never edits firmware files.
After reading the speaker state the watcher tries to hide the LG OSD if enabled. It rechecks every minute. This may not cover the separate prohibited symbol.
It recovers the prior value on Disable, loss of Sonos connection, or failed
overlay launch. If the key is unavailable it does not change it.
Disable the old version before upgrading. Configd changes are volatile
and are reapplied when the speaker is connected.
This feature affects LG's native bar and mute icon across inputs while enabled;
do not enable alongside another app managing the same OSD setting.
If necessary, restore manually as root:
    luna-send -n 1 luna://com.webos.service.config/setConfigs '{"configs":{"com.webos.surfacemanager.volumeOSD":true}}'
The actual behavior on LG C3 firmware remains to be verified.

## 1.2.1 performance
The first change after idle dispatches immediately. During bursts, launch requests
are spaced by at least 50 ms, keeping the latest value. The TV can add its own
delay. SOAP connections are reused if the speaker permits it. The configuration
is cached for one second. Status updates are batched over 250 ms in /tmp.
Run node tests/bench.js with Node 18+ to simulate 40 changes at 25 ms intervals
and count local connections on a keep-alive HTTP server. Optionally pass an
older app/runtime directory to compare. Simulation uses instantaneous launch
acknowledgements, not actual rendering. Validate on a TV before relying on it.

## Liquid Glass 1.3.0
Vertical indicator centred on the saved side, right by default. Numeric level
is retained during mute and the bar empties. Static translucent layers simulate
glass without capturing or filtering the HDMI video. Run python tests/ui.py
with Playwright and Chromium installed to simulate launches in a desktop browser.

## 2.0.0 direct delivery
A local HTTP long poll on 127.0.0.1 with a random URL carries read-only volume
updates to an already open overlay. Each next request acknowledges the last
UI update, not physical display. No acknowledgement within 220 ms triggers
a webOS launch fallback. The first launch still uses the webOS app manager.
Connection diagnostics since service start: Direct counts changes routed
to this channel (including coalesced updates), Launch counts webOS requests,
Timeout counts unacknowledged updates that required fallback.
A missed Sonos event can now take up to 1.25s plus request time to detect
during idle. Fast polling resumes when a discrepancy is detected.
Run python tests/integration.py with Playwright, Node and Chromium to exercise
the channel with simulated Sonos input and mocked webOS launch calls.
tests/bench.js intentionally measures the fallback path with the channel disabled.

## 2.1.0 overlay styles
Focus Overlay style, then use Left/Right or OK. Preview updates immediately.
Test overlay displays the selection at full size without saving. Save & enable
persists the selected style across service restarts. Earlier settings default
to Liquid Glass. Liquid Glass and Vertical Mint sit at the centre of either side.
Minimal Glass, Circular Amber and Sonos Classic use the bottom corners.
For the optional last argument of control.sh save use liquid, mint, minimal,
amber or classic. Run python tests/styles.py for UI and persistence checks.

## 2.1.1 selection fix
Style changes are saved immediately in app storage and take priority over
older service payloads. Press Save & enable to sync the file and restart
the service after an update. If browser storage is unavailable this step
is needed for persistence. Test with python tests/upgrade.py.

## Automated releases
The [GitHub Actions workflow](.github/workflows/release.yml) runs the Node and
Chromium tests, builds the IPK, verifies its package metadata and publishes the
IPK and `SHA256SUMS.txt` under [Releases](../../releases), with automatic release
notes. Failed tests prevent publication. Existing IPK assets are not overwritten.

To publish a new version, update the version in `app/appinfo.json`, run
`npm version X.Y.Z --no-git-tag-version` (updates both npm manifests), commit
and push the changes, then create and push the matching tag:

```sh
git tag vX.Y.Z
git push origin vX.Y.Z
```

Alternatively, in **Actions → Build and publish IPK → Run workflow**, select
`main` and enter a matching version tag (e.g. `v2.1.1`). The workflow uses the
existing tag's source if it exists, otherwise the selected commit. It creates
missing tags when publishing. For a release that already exists, it adds any
missing assets without replacing existing IPKs or changing the release notes.
Verify a downloaded IPK against `SHA256SUMS.txt` using `sha256sum -c SHA256SUMS.txt`
(or `shasum -a 256 -c SHA256SUMS.txt` on macOS).
