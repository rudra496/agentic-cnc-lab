import test from "node:test";
import assert from "node:assert/strict";

import { CncData, CncEngine } from "../cnc-engine.js";
import { registerActions as registerSiteActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";
import { AssistantMount } from "../site.js";

function collectActions(registrar) {
  const map = new Map();
  registrar({
    register(action) {
      map.set(action.name, action);
    },
  });
  return map;
}

test("CncEngine audits alu_pocket preset cleanly with zero critical errors", () => {
  const res = CncEngine.inspectGcode(CncData.PRESETS.alu_pocket.gcode);
  assert.equal(res.ok, true);
  assert.ok(res.moveCount > 0);
  assert.ok(res.cutDistanceMm > 0);
  assert.ok(res.estimatedCycleSeconds > 0);
  assert.ok(res.costEstimateUsd.totalUsd > 0);
  assert.notEqual(res.riskVerdict, "FAIL_CRASH_RISK");
});

test("CncEngine catches crash hazards in crash_demo preset", () => {
  const res = CncEngine.inspectGcode(CncData.PRESETS.crash_demo.gcode);
  assert.equal(res.ok, true);
  assert.equal(res.riskVerdict, "FAIL_CRASH_RISK");
  assert.ok(res.warningCount >= 1);
  assert.ok(res.warnings.some((w) => w.severity === "CRITICAL"));
});

test("CncEngine respects custom shopRateUsdHr and rejects empty input", () => {
  const low = CncEngine.inspectGcode(CncData.PRESETS.alu_pocket.gcode, { shopRateUsdHr: 40 });
  const high = CncEngine.inspectGcode(CncData.PRESETS.alu_pocket.gcode, { shopRateUsdHr: 120 });
  assert.ok(high.costEstimateUsd.totalUsd > low.costEstimateUsd.totalUsd);
  assert.equal(CncEngine.inspectGcode("").ok, false);
  assert.equal(CncEngine.inspectGcode("   \n  ").ok, false);
});

test("CncEngine calculates deterministic feeds & speeds and validates bad inputs", () => {
  const carbide = CncEngine.calculateFeedsSpeeds({
    material: "aluminum_6061",
    toolType: "carbide",
    toolDiameterMm: 6,
    flutes: 3,
    depthOfCutMm: 2,
  });
  const hss = CncEngine.calculateFeedsSpeeds({
    material: "aluminum_6061",
    toolType: "hss",
    toolDiameterMm: 6,
    flutes: 3,
    depthOfCutMm: 2,
  });
  assert.equal(carbide.ok, true);
  assert.ok(carbide.recommendedRpm > hss.recommendedRpm);
  assert.ok(carbide.recommendedFeedMmMin > 0);
  assert.ok(carbide.mrrCm3Min > 0);
  assert.ok(carbide.estimatedSpindlePowerKw > 0);

  const badMat = CncEngine.calculateFeedsSpeeds({
    material: "unobtanium",
    toolDiameterMm: 6,
    flutes: 3,
    depthOfCutMm: 2,
  });
  assert.equal(badMat.ok, false);
  assert.equal(CncEngine.calculateFeedsSpeeds({ material: "aluminum_6061", toolDiameterMm: 0, flutes: 3, depthOfCutMm: 2 }).ok, false);
});

test("SiteActions registers 5 expected tools and executes end-to-end", () => {
  const actions = collectActions(registerSiteActions);
  assert.deepEqual(
    [...actions.keys()].sort(),
    [
      "calculate_feeds_and_speeds",
      "get_cnc_state",
      "inspect_gcode_program",
      "load_gcode_program",
      "load_preset_program",
    ]
  );

  assert.equal(actions.get("get_cnc_state").effect, "read");
  assert.equal(actions.get("inspect_gcode_program").effect, "read");
  assert.equal(actions.get("calculate_feeds_and_speeds").effect, "read");
  assert.equal(actions.get("load_preset_program").effect, "write");
  assert.equal(actions.get("load_gcode_program").effect, "write");

  const state = actions.get("get_cnc_state").execute({});
  assert.ok(state.availablePresets.length >= 4);
  assert.ok(state.notSupported.length >= 3);

  const loaded = actions.get("load_preset_program").execute({ presetId: "crash_demo" });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.audit.riskVerdict, "FAIL_CRASH_RISK");

  const badPreset = actions.get("load_preset_program").execute({ presetId: "does_not_exist" });
  assert.equal(badPreset.ok, false);

  const badGcode = actions.get("load_gcode_program").execute({ gcode: "   " });
  assert.equal(badGcode.ok, false);

  const feeds = actions.get("calculate_feeds_and_speeds").execute({
    material: "mild_steel_1018",
    toolDiameterMm: 10,
    flutes: 4,
    depthOfCutMm: 1.5,
  });
  assert.equal(feeds.ok, true);

  // Reset to clean preset
  actions.get("load_preset_program").execute({ presetId: "alu_pocket" });
});

test("BridgeActions exposes only read-only tools open to every peer origin", () => {
  const actions = collectActions(registerBridgeActions);
  assert.deepEqual(
    [...actions.keys()].sort(),
    ["calculate_feeds_and_speeds", "get_cnc_state", "inspect_gcode_program"]
  );
  for (const action of actions.values()) {
    assert.equal(action.effect, "read");
    assert.equal(action.availability, "bridge");
    assert.deepEqual(action.callerOrigins, ["*"]);
  }
  const state = actions.get("get_cnc_state").execute({});
  assert.equal(state.machineEnvelopeMm.xMax - state.machineEnvelopeMm.xMin, 400);
  assert.equal(state.machineEnvelopeMm.yMax - state.machineEnvelopeMm.yMin, 300);
  assert.equal(state.machineEnvelopeMm.zMax - state.machineEnvelopeMm.zMin, 160);
  const audit = actions.get("inspect_gcode_program").execute({ gcode: CncData.PRESETS.crash_demo.gcode });
  assert.equal(audit.riskVerdict, "FAIL_CRASH_RISK");
});

test("AssistantMount exports clean greeting and empty DIALOGS (no irreversible actions)", () => {
  assert.ok(typeof AssistantMount.GREETING === "string" && AssistantMount.GREETING.length > 20);
  assert.deepEqual(AssistantMount.DIALOGS, {});
});
