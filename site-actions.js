// Registers Agentic CNC Lab operations with the Open Agentic Web browser runtime.
import { App } from "./script.js";
import { CncEngine } from "./cnc-engine.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getCncStateAction());
    actions.register(SiteActions.inspectGcodeAction());
    actions.register(SiteActions.calcFeedsAction());
    actions.register(SiteActions.loadGcodeAction());
    actions.register(SiteActions.loadPresetAction());
  }

  static getCncStateAction() {
    return {
      name: "get_cnc_state",
      description: "Read the active CNC program preset, material, tool diameter, machine envelope, available presets and materials, latest audit summary, and unsupported features. Call this before answering questions about what is currently loaded.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static inspectGcodeAction() {
    return {
      name: "inspect_gcode_program",
      description: "Deterministically parse and safety-audit any 3-axis G-code program (or the currently loaded program if gcode is omitted). Returns bounding box, rapid plunges, spindle-off cuts, envelope breaches, cycle time, and machining cost quote.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          gcode: { type: "string", description: "Optional raw G-code text. Omit to audit the currently loaded program." },
          shopRateUsdHr: { type: "number", minimum: 10, maximum: 500, description: "Optional hourly shop rate in USD (default 65)." },
        },
      },
      execute: (args) => App.page.inspectProgram(args.gcode, args.shopRateUsdHr),
    };
  }

  static calcFeedsAction() {
    return {
      name: "calculate_feeds_and_speeds",
      description: "Calculate deterministic CNC milling RPM, feedrate (mm/min), plunge rate, chip load, MRR (cm3/min), and estimated spindle power (kW) for a material and endmill.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["material", "toolDiameterMm", "flutes", "depthOfCutMm"],
        properties: {
          material: { type: "string", enum: CncEngine.materialIds(), description: "Material ID from website_get_cnc_state." },
          toolType: { type: "string", enum: ["carbide", "hss"], description: "Tool material (default carbide)." },
          toolDiameterMm: { type: "number", minimum: 0.1, maximum: 50, description: "Endmill diameter in mm." },
          flutes: { type: "integer", minimum: 1, maximum: 12, description: "Number of flutes." },
          depthOfCutMm: { type: "number", minimum: 0.1, maximum: 100, description: "Axial depth of cut in mm." },
        },
      },
      execute: (args) => App.page.calcFeeds(args),
    };
  }

  static loadPresetAction() {
    return {
      name: "load_preset_program",
      description: "Load one of the built-in CNC preset programs into the live 3D simulator and immediately re-run the safety audit.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["presetId"],
        properties: {
          presetId: { type: "string", enum: CncEngine.presetIds(), description: "Preset ID from website_get_cnc_state." },
        },
      },
      execute: (args) => App.page.loadPreset(args.presetId),
    };
  }

  static loadGcodeAction() {
    return {
      name: "load_gcode_program",
      description: "Load custom 3-axis G-code into the live 3D CNC simulator canvas and audit it. Reversible: visitor can switch back to any preset on the page.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["gcode"],
        properties: {
          gcode: { type: "string", minLength: 5, description: "3-axis G-code program text using G00/G01/M03/M05/M30." },
          material: { type: "string", enum: CncEngine.materialIds(), description: "Optional material ID." },
        },
      },
      execute: (args) => App.page.loadGcode(args.gcode, { material: args.material }),
    };
  }
}

export const registerActions = SiteActions.registerActions;
