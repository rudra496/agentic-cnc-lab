# Agentic CNC Lab

A static, browser-only **3-axis CNC G-code crash auditor, deterministic milling feeds & speeds calculator, shop-rate cycle quote estimator, and interactive 3D toolpath simulator** built on the **Open Agentic Web** (`nsdeploy`) protocol.

- **Live Demo:** https://rudrasarker.is-a.dev/agentic-cnc-lab/
- **License:** MIT (`LICENSE`)
- **Author:** Rudra Sarker (Department of Industrial & Production Engineering, SUST)

## What It Does

1. **Interactive 3D Simulator:** Renders `ISO`, `TOP`, and `SIDE` projections of `G00` rapid moves (amber) and `G01` cutting moves (blue) over a stock block with live X/Y/Z/F/S digital readout (DRO).
2. **Deterministic G-Code Safety Auditor:** Parses 3-axis G-code and flags rapid plunges into stock, spindle-off cuts, missing feeds, and machine envelope breaches (`400 x 300 x 160 mm`: `X -200..200, Y -150..150, Z -60..100`). Computes total cut/rapid distance, cycle time, and a configurable USD shop-rate cost estimate (`$65/hr` default, `$12` setup fee).
3. **Feeds & Speeds Engine:** Computes recommended RPM, feedrate (`mm/min`), plunge rate, chip load (`mm/tooth`), material removal rate (`cm³/min`), and estimated spindle power (`kW`) across 7 engineering materials (`aluminum_6061`, `mild_steel_1018`, `stainless_304`, `brass_360`, `delrin_pom`, `acrylic_pmma`, `hardwood_oak`).
4. **Embedded AI Copilot (`cnc_copilot`):** Grounded exclusively in deterministic tool outputs via `site-actions.js`:
   - `get_cnc_state` (`read`)
   - `inspect_gcode_program` (`read`)
   - `calculate_feeds_and_speeds` (`read`)
   - `load_preset_program` (`write`, reversible)
   - `load_gcode_program` (`write`, reversible)
5. **Cross-Site Peer Action Bridge:** Exposes 3 pure read-only actions (`get_cnc_state`, `inspect_gcode_program`, `calculate_feeds_and_speeds`) to peer agentic websites through `bridge/action-bridge.html` and `bridge/bridge-actions.js`.

## Sample Queries

- *"Audit the currently loaded CNC program for crashes and estimate its cycle time and cost."*
- *"Calculate feeds and speeds for 6061 aluminum with a 6 mm 3-flute carbide endmill at 2 mm depth of cut."*
- *"Load the crash audit demo program and explain every safety violation."*
- *"Can you stream this G-code directly to my physical GRBL machine over USB?"*

## Honest Limitations

- No direct serial/USB streaming to physical GRBL/LinuxCNC hardware controllers.
- No automated CAD/STEP/STL CAM toolpath generation.
- No 5-axis simultaneous kinematics or 3D fixture mesh collision checks.
- No payment processing or live machine-shop booking.
- Visitors supply their own LLM provider key (e.g., Mozilla Otari / OpenRouter BYOK) in the assistant's settings panel.

## Local Tests

```bash
node --test tests/*.test.mjs
```

Generated artifacts (`cnc_copilot.network.json`, `agent-mcp.json`, `.well-known/nsdeploy*.json`, `bridge/action-bridge.html`, `bridge/agent-manifest.json`) are built cleanly from `cnc_copilot.hocon` and `agent-manifest.json` using Cognizant's `build_network.mjs` script.
