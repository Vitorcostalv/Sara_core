import type { PredationSnapshot } from "@sara/shared-types";
import type { InvasionPhase, SpeciesDefinition } from "../../services/api/ecology";

export function speciesForInvasionPhase(
  baseline: SpeciesDefinition[], snapshot: PredationSnapshot,
): SpeciesDefinition[] {
  return baseline.flatMap((species) => {
    const populationTarget = snapshot.populations[species.id];
    return populationTarget === undefined ? [] : [{ ...species, populationManaged: true, populationTarget }];
  });
}

export function speciesForOfflineInvasionPhase(
  baseline: SpeciesDefinition[], invaderId: string, phase: InvasionPhase,
): SpeciesDefinition[] {
  return baseline.map((species) => ({
    ...species,
    populationManaged: true,
    populationTarget: Math.max(0, Math.round(species.id === invaderId
      ? phase.invaderPop : species.populationTarget + (phase.nativeDeltas[species.id] ?? 0))),
  }));
}

export function differenceFromControl(population: number, control: number): string {
  const difference = population - control;
  const sign = difference < 0 ? "−" : difference > 0 ? "+" : "";
  return `${sign}${Math.abs(difference)} vs. controle`;
}
