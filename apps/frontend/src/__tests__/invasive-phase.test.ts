import type { PredationSnapshot } from "@sara/shared-types";
import { expect, it } from "vitest";
import { getOfflineInvasiveSnapshot } from "../demo/offline";
import {
  differenceFromControl,
  speciesForInvasionPhase,
  speciesForOfflineInvasionPhase,
} from "../features/ecology/invasivePhase";

const offline = getOfflineInvasiveSnapshot().result;
const native = { ...offline.nativeSpecies![0]!, populationTarget: 2 };
const invader = { ...offline.invader, populationTarget: 2 };
const initial: PredationSnapshot = {
  tSeconds: 0,
  populations: { [native.id]: 2, [invader.id]: 2 },
  controlPopulations: { [native.id]: 2 },
  resources: {},
  controlResources: {},
};
const final: PredationSnapshot = {
  ...initial,
  tSeconds: 180,
  populations: { [native.id]: 0, [invader.id]: 5 },
  controlPopulations: { [native.id]: 1 },
};

it("uses absolute projected populations, including zero, and compares with the same phase's control", () => {
  const species = speciesForInvasionPhase([native, invader], final);
  expect(species.map((entry) => entry.populationTarget)).toEqual([0, 5]);
  expect(differenceFromControl(final.populations[native.id]!, final.controlPopulations[native.id]!)).toBe("−1 vs. controle");
  expect(species.every((entry) => entry.populationManaged)).toBe(true);
  expect(native.populationTarget).toBe(2);
});

it("can restore initial populations and excludes species missing from the selected snapshot", () => {
  expect(speciesForInvasionPhase([native, invader], final)[0]?.populationTarget).toBe(0);
  expect(speciesForInvasionPhase([native, invader], initial).map((entry) => entry.populationTarget)).toEqual([2, 2]);
  expect(speciesForInvasionPhase([native, invader], { ...initial, populations: { [invader.id]: 2 } })
    .map((entry) => entry.id)).toEqual([invader.id]);
});

it("keeps the demonstration's phase targets when a saved offline scenario has no projection snapshots", () => {
  expect(offline.predationDynamics).toBeUndefined();
  const phase = offline.phases.at(-1)!;
  const savedNative = offline.nativeSpecies!.find((entry) => entry.id === "veado-campeiro")!;
  const [nativeInPhase, introducedInPhase] = speciesForOfflineInvasionPhase([savedNative, offline.invader], offline.invader.id, phase);
  expect(nativeInPhase?.populationTarget).toBe(savedNative.populationTarget + phase.nativeDeltas[savedNative.id]!);
  expect(introducedInPhase?.populationTarget).toBe(phase.invaderPop);
  expect(nativeInPhase?.populationManaged).toBe(true);
});
