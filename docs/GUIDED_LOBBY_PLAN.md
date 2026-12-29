# TTOP Party guided setup — review draft

## Scope and design decisions

The old two-tab page mixed connection, names, QR invite, placement, game cards, and configurable match parameters. This draft makes the sequence explicit without taking away the host's ability to configure a match while guests arrive. It does not change the simulation, AR algorithms, room protocol or hosting workflow.

- [x] Landing: Host a game, Join a game, Play solo; do not silently join the shared network room on first visit.
- [x] Players: name, invite QR/link, optional reported Wi-Fi label, connected/placement roster. Invite URL and raw table code both supported.
- [x] Game: four playable titles, host-only game options, read-only guest overview, compact expandable basketball lineup selectors.
- [x] Table: choose AR or 3D independently; print/scan physical QR, confirm placement and scale. Keep camera permission on demand. Shared play should use one physical QR; solo can tap-place. If camera unavailable, retain existing 3D fallback.
- [x] Play: match configuration, human/bot/AI counts, each connected player's current placement status and host-only start. Guest waits and enters when host starts. Existing deliberate launch-before-placement behavior remains, with warning.
- [x] Sticky numbered navigation and next action on long mobile panels; users may go back without losing choices. Session actions grouped into an expandable menu. Fullscreen, existing in-game HUD/menu and rematch remain.
- [x] Remove Panda Ramen Rumble client, engine, catalog entry, graphic, CSS and retired tests; remove both unimplemented placeholders. Git history retains prior source.
- [ ] Jared reviews draft (layout, words and step order).
- [ ] Physical iPhone/Android camera, actual shared Wi-Fi and opposite-side tabletop alignment review.

## Entry and recovery paths
| Entry | Path | Expected outcome |
| --- | --- | --- |
| Plain site URL | Host → Players → Game → Table → Play | Creates a separate random room and host config. |
| Plain site URL | Join → paste invite link / table code | Join the specified room; no silent IP grouping. |
| Scan host invite with phone camera | Open invite URL → Players | Direct join with preselected room; guests see host controls read-only. A new invite must have a connected host that publishes game metadata, otherwise the guest returns to the Join form with a retry message. Intentional hosting is separate. Confirmed sessions in the same tab can still reconnect and be promoted. |
| Same-network legacy lobby | Join → expand shared-network lobby | Deliberate fallback; relay identifies public-IP group, not Wi-Fi SSID. May be empty and assign host. |
| Solo | Play solo → Players → Game → Table → Play | Runs locally without WebSocket, optional bots or automatic AI. |
| Camera declined/unavailable | Table → AR camera permission failure | Existing camera fallback reports 3D ready; 3D is always available explicitly. |
| Live invite or reconnect | Open room URL / reload | Existing cached game start, guest reconnect, AR placement if needed; name remains editable through game menu. |
| Host disconnect | Relay host recovery/promotion | Existing host election and return to lobby when host simulation is lost. |
| Relay down | Session options → Play solo, or advanced relay setting | No forced shared session; retry/new host/solo remain available. |
| Return from match | Games/players menu or end round | Resume, rematch, edit game selection, move board, or leave. |
| Crashout standalone | Existing no-print URL / Quick Look | Preserved as separate mode and link; not part of shared-room wizard. |

## Option matrix
| Game | Host options | How the group plays |
| --- | --- | --- |
| Stickman Showdown | Add/clear bots (up to room limit), table scale | Arena battle |
| Crashout | Add/clear bots, Classic Voxel or Realistic, table scale | Turn-based crash competition; course and car selection still in game |
| Pixel Hoops | Add/clear bots, easy/medium/hard, table scale | 1v1, winner stays on, remaining players rotate |
| Full-court basketball | 2v2/5v5, rules (arcade/simulation), visuals (arcade/realistic), head size, home/away, match time, score limit, lineups, difficulty, host-controlled shared table scale | Automatic AI fill; extra humans beyond team slots observe; local effects volume stays local |

Network details: Network Information API may expose *connection type* on supporting browsers (not SSID). Safari commonly provides neither. The advisory host-entered name is shared as ordinary ephemeral host metadata, not stored in an invite URL or collected automatically. A WebSocket connection is not proof devices share Wi-Fi. Same-Wi-Fi is necessary for the local LAN host route; cloud relay invites may work between networks. No Worker deploy or added service is needed. The existing relay may briefly create an empty room when a code is wrong; the new client never starts a host engine in that case and disconnects, returning to the Join form. It checks the connected host and host metadata before accepting a fresh guest. See [Network Information API spec](https://wicg.github.io/netinfo/).

## Verification
- 107 existing active relay/game/AR tests passed (6 relay, 77 games, 24 AR), plus 2 new catalog/network metadata tests passed separately. The six removed Panda tests are retired deliberately.
- `CHROMIUM_PATH=/path/to/chromium GUIDED_SHOTS=/tmp/review node test/browser/guidedLobby.mjs` exercises the actual static app with two isolated browser contexts and a local relay.
- Guided browser test passed: actual host and guest invite, malformed/incorrect code and expired invite retry, confirmed guest promotion, role controls, selected Crashout and 5v5 options, 3D readiness, Pixel Hoops launch and guest reconnect; standalone solo launch and bot controls.
- All four game constructors and UI launch paths passed using software Chromium with continuous rendering disabled (`node test/browser/gameLaunches.mjs --launch-only`). The full continuously rendered sequential smoke timed out on basketball in this software renderer; isolated basketball launch and the synthetic printed QR test (`test/browser/basketballAnchor.mjs`) passed. This is not a real-phone performance measurement.
- Existing browser scripts now access board placement and launch through corresponding steps; game logic stays intact.
- Actual captures in `docs/guided-lobby-review/` are browser screenshots, with synthetic test names, rooms and optional Wi-Fi label; no physical network/camera inference.

No merge or deployment until the draft has been reviewed.
