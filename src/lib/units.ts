import { formatUsd } from "./format";
import { STATUS_META, UNIT_TYPE_SHORT, type UnitStatus, type UnitType } from "./types";

export interface UnitOption {
  id: string;
  label: string;
}

export function isPublicResidenceId(id: string): boolean {
  return /^(?:[ABC][1-6]|PH [AB])$/.test(id);
}

export function publicResidenceUnits<T extends { id: string }>(units: T[]): T[] {
  return units.filter((unit) => isPublicResidenceId(unit.id));
}

interface UnitLike {
  id: string;
  type: UnitType;
  status: UnitStatus;
  priceUsd: number | null;
}

export function availableUnitOptions(units: UnitLike[]): UnitOption[] {
  return units
    .filter((u) => isPublicResidenceId(u.id) && u.status === "AVAILABLE")
    .map((u) => ({ id: u.id, label: `${u.id} · ${UNIT_TYPE_SHORT[u.type]} · ${formatUsd(u.priceUsd)}` }));
}

export function allUnitOptions(units: UnitLike[]): UnitOption[] {
  return units.filter((u) => isPublicResidenceId(u.id)).map((u) => ({
    id: u.id,
    label: `${u.id} · ${UNIT_TYPE_SHORT[u.type]} · ${STATUS_META[u.status].label}${
      u.priceUsd !== null ? ` · ${formatUsd(u.priceUsd)}` : ""
    }`,
  }));
}
