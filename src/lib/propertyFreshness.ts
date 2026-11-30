const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Convertit n'importe quel format de date Firestore / JSON / ISO / millisecondes en timestamp ms.
 */
export function resolveCreatedAtMs(value: unknown): number | null {
  if (value == null) return null;

  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    // Si stocké en secondes Unix (< 1e12), convertir en ms
    return value < 1e12 ? value * 1000 : value;
  }

  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? null : ms;
  }

  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? null : ms;
  }

  if (typeof value === "object") {
    const obj = value as {
      toMillis?: () => number;
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof obj.toMillis === "function") {
      const ms = obj.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof obj.toDate === "function") {
      const ms = obj.toDate().getTime();
      return Number.isNaN(ms) ? null : ms;
    }
    const secs = typeof obj.seconds === "number" ? obj.seconds : obj._seconds;
    if (typeof secs === "number" && Number.isFinite(secs)) {
      return secs * 1000;
    }
  }

  return null;
}

/**
 * Retourne `true` si un bien immobilier a été ajouté il y a moins de `maxDays` jours (15 jours par défaut).
 */
export function isNewProperty(
  createdAt: unknown,
  maxDays = 15,
  nowMs: number = Date.now()
): boolean {
  const createdMs = resolveCreatedAtMs(createdAt);
  if (!createdMs) return false;
  const ageMs = nowMs - createdMs;
  return ageMs >= -MS_PER_DAY && ageMs <= maxDays * MS_PER_DAY;
}
