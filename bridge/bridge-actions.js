// Public read-only CNC tools shared with peer agentic websites via the action bridge.
// Imports ONLY pure cnc-engine.js (no DOM references at load time).
import { CncData, CncEngine } from "../cnc-engine.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_cnc_state",
      description: "Read the public Agentic CNC Lab machine envelope, built-in presets, supported materials, and default shop-rate assumptions.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        machineEnvelopeMm: CncData.ENVELOPE,
        defaultStock: CncData.DEFAULT_STOCK,
        availablePresets: Object.values(CncData.PRESETS).map((p) => ({ id: p.id, name: p.name, material: p.material })),
        availableMaterials: Object.entries(CncData.MATERIALS).map(([id, m]) => ({ id, label: m.label })),
        notSupported: [
          "Direct USB/serial machine control",
          "5-axis kinematics or STL CAM generation",
        ],
      }),
    });

    actions.register({
      name: "inspect_gcode_program",
      description: "Audit a 3-axis G-code program for rapid plunges, spindle-off cuts, envelope breaches, cycle time, and machining cost estimate.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["gcode"],
        properties: {
          gcode: { type: "string", minLength: 5, description: "Raw 3-axis G-code text." },
          shopRateUsdHr: { type: "number", minimum: 10, maximum: 500, description: "Optional USD/hr rate." },
        },
      },
      execute: (args) => {
        const res = CncEngine.inspectGcode(args.gcode, { shopRateUsdHr: args.shopRateUsdHr });
        if (!res.ok) return res;
        const { moves, ...summary } = res;
        return summary;
      },
    });

    actions.register({
      name: "calculate_feeds_and_speeds",
      description: "Calculate deterministic milling RPM, feedrate (mm/min), chip load, MRR, and spindle power (kW) for a material and endmill.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["material", "toolDiameterMm", "flutes", "depthOfCutMm"],
        properties: {
          material: { type: "string", enum: CncEngine.materialIds() },
          toolType: { type: "string", enum: ["carbide", "hss"] },
          toolDiameterMm: { type: "number", minimum: 0.1, maximum: 50 },
          flutes: { type: "integer", minimum: 1, maximum: 12 },
          depthOfCutMm: { type: "number", minimum: 0.1, maximum: 100 },
        },
      },
      execute: (args) => CncEngine.calculateFeedsSpeeds(args),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
