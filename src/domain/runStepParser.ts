import type { RunStep, VdotPaces } from './types';

export const UNKNOWN_STEP_PREFIX = 'Bloco livre:';

function splitTopLevelPlus(input: string): string[] {
  const result: string[] = [];
  let buf = '';
  let depth = 0;
  for (const ch of input) {
    if (ch === '(') {
      depth++;
      buf += ch;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
      buf += ch;
    } else if (ch === '+' && depth === 0) {
      result.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) result.push(buf.trim());
  return result;
}

function parseTimeToSec(mmSs: string): number {
  const parts = mmSs.trim().split(':');
  if (parts.length !== 2) return 90;
  const m = Number(parts[0]) || 0;
  const s = Number(parts[1]) || 0;
  return Math.max(15, m * 60 + s);
}

function inferWorkSeconds(workPart: string, paces: VdotPaces): number {
  const explicitTime = workPart.match(/\((\d+:\d+)\)/)?.[1];
  if (explicitTime) return parseTimeToSec(explicitTime);

  const minMatch = workPart.match(/(\d+)\s*min/)?.[1];
  if (minMatch) return Number(minMatch) * 60;

  if (workPart.includes('200')) return parseTimeToSec(paces.rep200);
  if (workPart.includes('300')) return parseTimeToSec(paces.rep300);
  if (workPart.includes('400')) return parseTimeToSec(paces.rep400);
  if (workPart.includes('600')) return parseTimeToSec(paces.rep600);
  if (workPart.includes('800')) return parseTimeToSec(paces.interval800);
  if (/milha/i.test(workPart)) return parseTimeToSec(paces.thresholdMile);
  return 120;
}

function inferRecoverySeconds(recPart: string, paces: VdotPaces): number {
  const minMatch = recPart.match(/(\d+)\s*min/)?.[1];
  if (minMatch) return Number(minMatch) * 60;

  // Trote por distância: um pouco mais lento que o limite do ritmo leve.
  const km = /(\d+)\s*km/i.exec(recPart)?.[1];
  const meters = km ? Number(km) * 1000 : Number(/(\d+)\s*m\b/.exec(recPart)?.[1] ?? 0);
  return meters > 0 ? Math.round(((paces.easySlowSec + 20) * meters) / 1000) : 90;
}

function isDistance(part: string): boolean {
  return /\d+\s*(?:m|km)\b/.test(part.replace(/\d+\s*min/g, '')) || /milha/i.test(part);
}

function recoveryLabel(kind: string, paces: VdotPaces): string {
  return /^trote/i.test(kind) ? `Solto: ${paces.easyRange}` : 'Caminhe até o próximo bloco';
}

function capitalize(str: string): string {
  return str ? str[0].toUpperCase() + str.slice(1) : str;
}

function appendSegmentSteps(
  out: RunStep[],
  segment: string,
  paces: VdotPaces,
  isFirst: boolean,
  isLast: boolean,
  prefix: string
): void {
  const strideMatch = segment.match(/^(\d+)?\s*aceleraç(?:ão|ões)/i);
  if (strideMatch) {
    const count = Number(strideMatch[1]) || 6;
    out.push({
      index: out.length,
      title: `${prefix}${count} Acelerações Leves`,
      targetLabel: '15–20s rápidas com pausa completa',
      durationSeconds: count * 45,
      type: 'STRIDES',
    });
    return;
  }

  const contMilesMatch = segment.match(/(\d+)\s*milhas?\s+seguidas/i);
  if (contMilesMatch) {
    const miles = Number(contMilesMatch[1]) || 2;
    const approx = segment.match(/~(\d+):(\d+)/);
    const durationSeconds = approx
      ? (Number(approx[1]) || 28) * 60 + (Number(approx[2]) || 0)
      : miles * parseTimeToSec(paces.thresholdMile);
    out.push({
      index: out.length,
      title: `${prefix}${miles} Milhas Contínuas (Limiar)`,
      targetLabel: `Ritmo T: ${paces.thresholdKm}`,
      durationSeconds,
      type: 'WORK',
    });
    return;
  }

  const repWithRecovery = segment.match(/^(\d+)\s*×\s*([^,]+),\s*(trote|descanso|caminhada)\s+(.+)$/i);
  if (repWithRecovery) {
    const reps = Math.min(30, Math.max(1, Number(repWithRecovery[1]) || 1));
    const workPart = repWithRecovery[2].trim();
    const recKind = capitalize(repWithRecovery[3].trim());
    const recPart = repWithRecovery[4].trim();
    const workSec = inferWorkSeconds(workPart, paces);
    const recSec = inferRecoverySeconds(recPart, paces);
    const workName = workPart.replace(/\s*\([^)]*\)/g, '').trim();
    const isEasy = /leves/i.test(workPart);
    const target =
      workPart.match(/\(([^)]+)\)/)?.[1] ??
      (isEasy ? paces.easyRange : /moderados/i.test(workPart) ? paces.thresholdKm : 'forte e controlado');

    for (let r = 1; r <= reps; r++) {
      out.push({
        index: out.length,
        title: `${prefix}${isEasy ? 'Corrida' : 'Tiro'} ${r}/${reps} · ${workName}`,
        targetLabel: `Alvo: ${target}`,
        durationSeconds: workSec,
        type: 'WORK',
        byDistance: isDistance(workName),
      });
      out.push({
        index: out.length,
        title: `${prefix}${recKind} (${recPart})`,
        targetLabel: recoveryLabel(recKind, paces),
        durationSeconds: recSec,
        type: 'RECOVERY',
        byDistance: isDistance(recPart),
      });
    }
    return;
  }

  const singleWithRecovery = segment.match(
    /^(\d+\s*m\s*\([^)]+\)|1\s*milha\s*\([^)]+\)),\s*(trote|descanso)\s+(.+)$/i
  );
  if (singleWithRecovery) {
    const workPart = singleWithRecovery[1].trim();
    const recKind = capitalize(singleWithRecovery[2].trim());
    const recPart = singleWithRecovery[3].trim();
    const target = workPart.match(/\(([^)]+)\)/)?.[1] ?? paces.rep600;
    out.push({
      index: out.length,
      title: `${prefix}Tiro · ${workPart.replace(/\s*\([^)]*\)/g, '').trim()}`,
      targetLabel: `Alvo: ${target}`,
      durationSeconds: inferWorkSeconds(workPart, paces),
      type: 'WORK',
      byDistance: true,
    });
    out.push({
      index: out.length,
      title: `${prefix}${recKind} (${recPart})`,
      targetLabel: recoveryLabel(recKind, paces),
      durationSeconds: inferRecoverySeconds(recPart, paces),
      type: 'RECOVERY',
      byDistance: isDistance(recPart),
    });
    return;
  }

  const singleWork = segment.match(/^(\d+\s*m|1\s*milha)\s+em\s+(\d+:\d+)/i);
  if (singleWork) {
    out.push({
      index: out.length,
      title: `${prefix}Tiro · ${singleWork[1]}`,
      targetLabel: `Alvo: ${singleWork[2]}`,
      durationSeconds: parseTimeToSec(singleWork[2]),
      type: 'WORK',
      byDistance: true,
    });
    return;
  }

  if (/^(?:trote|descanso)/i.test(segment)) {
    out.push({
      index: out.length,
      title: `${prefix}${capitalize(segment)}`,
      targetLabel: recoveryLabel(segment, paces),
      durationSeconds: inferRecoverySeconds(segment, paces),
      type: 'RECOVERY',
      byDistance: isDistance(segment),
    });
    return;
  }

  const minMatch = segment.match(/^(\d+)(?:\s*[–-]\s*(\d+))?\s*min/);
  if (minMatch) {
    const mins = Math.min(120, Math.max(1, Math.round((Number(minMatch[1]) + Number(minMatch[2] ?? minMatch[1])) / 2) || 15));
    const type = isLast && !isFirst ? 'COOLDOWN' : 'WARMUP';
    const isMiddle = !isFirst && !isLast;
    const title =
      mins >= 45 || (isFirst && isLast) || / a \d+:\d\d/.test(segment)
        ? `${prefix}Corrida leve (${mins} min)`
        : isMiddle
          ? `${prefix}Trote leve (${mins} min)`
        : type === 'COOLDOWN'
          ? `${prefix}Desaquecimento (${mins} min)`
          : `${prefix}Aquecimento (${mins} min)`;
    out.push({
      index: out.length,
      title,
      targetLabel: `Leve: ${paces.easyRange}`,
      durationSeconds: mins * 60,
      type,
    });
    return;
  }

  if (/^1 milha leve/i.test(segment)) {
    out.push({
      index: out.length,
      title: `${prefix}1 milha leve`,
      targetLabel: `Leve: ${paces.easyRange}`,
      durationSeconds: Math.round(((paces.easyFastSec + paces.easySlowSec) / 2) * 1.609),
      type: isLast ? 'COOLDOWN' : 'RECOVERY',
      byDistance: true,
    });
    return;
  }

  // Nunca descartar um trecho em silêncio: mostra o texto original como bloco.
  out.push({
    index: out.length,
    title: `${prefix}${UNKNOWN_STEP_PREFIX} ${segment}`,
    targetLabel: 'Siga o texto do treino',
    durationSeconds: 5 * 60,
    type: 'WORK',
  });
}

export function parseRunWorkoutSteps(workout: { prescription: string }, paces: VdotPaces): RunStep[] {
  const raw = workout.prescription.trim();
  if (/dia da prova/i.test(raw)) {
    return [
      { index: 0, title: 'Aquecimento pré-prova', targetLabel: `Leve: ${paces.easyRange}`, durationSeconds: 20 * 60, type: 'WARMUP' },
      { index: 1, title: 'Acelerações de ativação', targetLabel: '4–6× 15–20s soltos', durationSeconds: 5 * 60, type: 'STRIDES' },
      { index: 2, title: 'Prova / Simulado Oficial', targetLabel: 'Ritmo máximo controlado', durationSeconds: 12 * 60, type: 'WORK' },
    ];
  }

  const steps: RunStep[] = [];
  const topParts = splitTopLevelPlus(raw);

  topParts.forEach((part, idx) => {
    const p = part.trim();
    if (!p) return;

    const seriesMatch = p.match(/^(\d+)\s*séries?\s+de\s*\((.+)\)$/i);
    if (seriesMatch) {
      const seriesCount = Math.min(10, Math.max(1, Number(seriesMatch[1]) || 1));
      const innerParts = seriesMatch[2]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        // "4×200 m em 0:58", "trote 200 m" formam um bloco só de repetições.
        .reduce<string[]>((acc, part) => {
          const previous = acc[acc.length - 1];
          if (previous && /^\d+\s*×/.test(previous) && /^(trote|descanso)/i.test(part)) {
            acc[acc.length - 1] = `${previous.replace(/ em (\d+:\d\d)$/, ' ($1)')}, ${part}`;
          } else {
            acc.push(part);
          }
          return acc;
        }, []);
      for (let s = 1; s <= seriesCount; s++) {
        innerParts.forEach((inner) => {
          appendSegmentSteps(steps, inner, paces, false, false, `Série ${s}/${seriesCount} · `);
        });
      }
      return;
    }

    appendSegmentSteps(steps, p, paces, idx === 0, idx === topParts.length - 1, '');
  });

  if (steps.length === 0) {
    steps.push({
      index: 0,
      title: 'Corrida Contínua',
      targetLabel: `Leve: ${paces.easyRange}`,
      durationSeconds: 45 * 60,
      type: 'WARMUP',
    });
  }

  return steps.map((s, i) => ({ ...s, index: i }));
}
