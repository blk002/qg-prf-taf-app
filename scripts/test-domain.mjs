import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const tmpDir = resolve('.tmp-test-out');
mkdirSync(tmpDir, { recursive: true });

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (err) {
    failures.push(name);
    console.error(`FALHOU: ${name}\n  ${err.message}\n`);
  }
}

const modules = [
  'domain/prfTafScoring',
  'domain/vdotCalculator',
  'domain/jackDanielsPlan',
  'domain/runStepParser',
  'domain/weeklyPlannerEngine',
  'domain/exerciseGuides',
  'domain/strengthModels',
  'domain/strengthCoach',
  'domain/tafCoachEngine',
  'domain/trainingEvidence',
  'domain/liveTimers',
  'data/stateModel',
  'domain/exerciseSwaps',
  'domain/examForecast',
  'domain/appVersion',
];

try {
  await build({
    entryPoints: modules.map((m) => `src/${m}.ts`),
    outdir: tmpDir,
    outbase: 'src',
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'error',
  });
  const [scoring, vdot, jd, parser, planner, guides, strength, coach, taf, evidence, live, model, swaps, forecast, appVersion] = await Promise.all(
    modules.map((m) => import(pathToFileURL(resolve(tmpDir, `${m}.js`)).href))
  );

  const { buildSimulado } = scoring;
  const sim = (id, data, over = {}) => {
    const v = { genero: 'masculino', barra: 9, abdominal: 45, impulsao: 2.4, corrida: 2800, shuttle: 11, ...over };
    return { ...buildSimulado(id, data, v.genero, v.barra, v.abdominal, v.impulsao, v.corrida, v.shuttle), ...over.extra };
  };
  const templates = strength.defaultPrfTemplates();
  const plan = jd.defaultJackDanielsWorkouts(34);
  const D = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d, 10);
  };
  const byDay = (week) => Object.fromEntries(week.map((s) => [s.dayKey, s]));
  const done = (runs, id, date, status = 'FEITO') =>
    runs.map((r) => (r.id === id ? { ...r, status, completedDate: date } : r));

  // ---------------------------------------------------------------- TAF
  await test('tabelas de pontuação', () => {
    assert.equal(scoring.calcBarra(2, true), 0);
    assert.equal(scoring.calcBarra(3, true), 2);
    assert.equal(scoring.calcBarra(9, true), 5);
    assert.equal(sim(1, '23/11/2026', { genero: 'feminino', barra: 16, abdominal: 33, impulsao: 1.6, corrida: 2350, shuttle: 14 }).totalPts, 12.5);
  });

  await test('12 pontos não aprovam; é preciso 15 e 2,00 em cada prova', () => {
    const base = { ptsBarra: 3, ptsAbdominal: 3, ptsImpulsao: 3, ptsCorrida: 3, ptsShuttle: 3, totalPts: 15 };
    assert.equal(scoring.avaliarTaf(base).apto, true);
    assert.equal(scoring.avaliarTaf({ ...base, ptsBarra: 0, totalPts: 12 }).apto, false);
    const strongButOut = { ...base, ptsBarra: 0, ptsAbdominal: 5, ptsCorrida: 5, ptsShuttle: 5, totalPts: 18 };
    assert.equal(scoring.avaliarTaf(strongButOut).apto, false);
    assert.deepEqual(scoring.avaliarTaf(strongButOut).abaixoDoMinimo, ['Barra Fixa']);
    assert.equal(scoring.avaliarTaf({ ...base, ptsBarra: 2, totalPts: 14 }).faltamPts, 1);
    assert.match(scoring.resumoAvaliacao(base), /APTO · média 3,00 \(mínimo 3,00\)/);
  });

  await test('valores inválidos não viram NaN', () => {
    assert.equal(Number.isFinite(sim(1, '01/01/2026', { barra: NaN, corrida: NaN }).totalPts), true);
  });

  await test('impulsão descarta fração de centímetro', () => {
    assert.equal(scoring.calcImpulsao(2.1199, true), scoring.calcImpulsao(2.11, true));
    for (let cm = 100; cm <= 320; cm++) {
      assert.equal(scoring.calcImpulsao(cm / 100, true), scoring.calcImpulsao(cm / 100 + 0.004, true), `${cm} cm`);
    }
  });

  await test('simulados ordenados pela data da prova', () => {
    const list = [sim(9, '01/02/2026'), sim(10, '2025-12-31'), sim(11, '15/01/2026')];
    assert.deepEqual(scoring.sortSimulados(list).map((s) => s.id), [10, 11, 9]);
  });

  await test('prova mais fraca vem do último simulado', () => {
    const old = sim(1, '01/01/2026', { barra: 0 });
    const latest = sim(2, '01/06/2026', { shuttle: 14.5 });
    assert.equal(scoring.findWeakestTest([latest, old]).name, 'Shuttle Run');
    assert.equal(scoring.findWeakestTest([]), null);
  });

  await test('validação do simulado', () => {
    const ok = { data: '01/12/2026', genero: 'masculino', barra: 8, abdominal: 40, impulsao: 2.2, corrida: 2500, shuttle: 11.8 };
    const v = (over) => scoring.validateSimulado({ ...ok, ...over }, '2026-12-25');
    assert.equal(v({}), null);
    assert.match(v({ data: '31/02/2026' }), /Data inválida/);
    assert.match(v({ data: '26/12/2026' }), /futuro/);
    assert.match(v({ impulsao: 220 }), /2,20/);
    assert.match(v({ corrida: 25 }), /Corrida/);
    assert.match(v({ barra: 7.5 }), /inteiro/);
    assert.match(v({ shuttle: NaN }), /Shuttle/);
    assert.equal(v({ barra: 0 }), null);
    assert.match(v({ barra: null, abdominal: null, impulsao: null, corrida: null, shuttle: null }), /pelo menos/);
    assert.equal(scoring.parseMark('11,85'), 11.85);
    assert.equal(scoring.parseMark(''), null);
  });

  await test('dica do shuttle leva mesmo ao próximo ponto', () => {
    for (let t = 1099; t < 1450; t += 3) {
      const s = sim(1, '01/01/2026', { shuttle: t / 100 });
      const tip = taf.analyzeNextPointGain([s]);
      if (tip?.testName !== 'Shuttle Run') continue;
      const target = Number(/(\d+[.,]\d+) s/.exec(tip.actionTip)?.[1].replace(',', '.'));
      assert.ok(scoring.calcShuttle(target, true) > s.ptsShuttle, `${t / 100} → ${tip.actionTip}`);
    }
  });

  // ------------------------------------------------------------- Corrida
  const sec = (label) => {
    const [m, s] = label.split(':').map(Number);
    return m * 60 + s;
  };

  await test('ritmos perto da calculadora oficial', () => {
    assert.equal(Math.round(vdot.calculateVdot(3050, 16 * 60 + 22)), 34);
    // Tabela de Daniels para VDOT 50: limiar 4:15/km, tiro de 400 m em ~1:27, 800 m em ~3:07.
    const p = vdot.pacesForVdot(50);
    assert.ok(Math.abs(sec(p.thresholdKm.replace('/km', '')) - 255) <= 3, p.thresholdKm);
    assert.ok(Math.abs(sec(p.rep400) - 87) <= 2, p.rep400);
    assert.ok(Math.abs(sec(p.interval800) - 187) <= 4, p.interval800);
  });

  await test('ritmos sempre aceleram com o VDOT e respeitam a ordem das zonas', () => {
    for (let v = 21; v <= 65; v++) {
      const a = vdot.pacesForVdot(v - 1);
      const b = vdot.pacesForVdot(v);
      assert.ok(b.easyFastSec <= a.easyFastSec && sec(b.rep400) <= sec(a.rep400), `VDOT ${v}`);
      const t = sec(b.thresholdKm.replace('/km', ''));
      assert.ok(b.easySlowSec > b.easyFastSec && b.easyFastSec > t, `VDOT ${v}`);
      assert.ok(t > sec(b.interval800) / 0.8 && sec(b.interval800) / 0.8 > sec(b.rep400) / 0.4, `VDOT ${v}`);
    }
  });

  await test('teste de corrida impossível é recusado', () => {
    assert.equal(vdot.validateRunTest(2400, 720), null);
    for (const [d, t] of [[2.4, 720], [2400, 12], [NaN, 720], [2400, 0], [5000, 600]]) {
      assert.equal(typeof vdot.validateRunTest(d, t), 'string', `${d} m em ${t} s`);
    }
  });

  await test('plano tem 54 treinos pendentes, sem marcador sobrando', () => {
    for (const v of [20, 25, 30, 34, 45, 65]) {
      const runs = jd.defaultJackDanielsWorkouts(v);
      assert.equal(runs.length, 54);
      assert.ok(runs.every((r) => r.status === 'PENDENTE' && !r.prescription.includes('@')), `VDOT ${v}`);
    }
  });

  await test('todo treino é entendido por inteiro em qualquer VDOT', () => {
    for (const v of [20, 25, 30, 34, 45, 65]) {
      for (const run of jd.defaultJackDanielsWorkouts(v)) {
        const steps = parser.parseRunWorkoutSteps(run, vdot.pacesForVdot(v));
        assert.ok(steps.length > 0 && steps.every((s) => s.durationSeconds > 0), run.id);
        assert.ok(!steps.some((s) => s.title.includes(parser.UNKNOWN_STEP_PREFIX)), `${run.id}: ${run.prescription}`);
      }
    }
  });

  await test('número de tiros do guiado bate com o texto', () => {
    const q2 = plan.find((w) => w.id === 'II-7-Q2');
    const steps = parser.parseRunWorkoutSteps(q2, vdot.pacesForVdot(34));
    assert.equal(steps.filter((s) => s.type === 'WORK').length, 8);
    const series = plan.find((w) => w.id === 'IV-23-Q2');
    const work = parser.parseRunWorkoutSteps(series, vdot.pacesForVdot(34)).filter((s) => s.type === 'WORK');
    assert.equal(work.length, 10); // 2 × (1 milha + 4 tiros)
  });

  await test('mudar o VDOT muda os treinos pendentes e preserva os feitos', () => {
    const runs = done(plan, 'II-7-Q2', '2026-10-14');
    const next = jd.refreshPlan(runs, 45);
    assert.equal(next.find((r) => r.id === 'II-7-Q2').prescription, plan.find((r) => r.id === 'II-7-Q2').prescription);
    assert.notEqual(next.find((r) => r.id === 'II-8-Q2').prescription, plan.find((r) => r.id === 'II-8-Q2').prescription);
  });

  await test('treino desconhecido aparece no guiado em vez de sumir', () => {
    const steps = parser.parseRunWorkoutSteps({ prescription: '10 min + subir escada + 10 min' }, vdot.pacesForVdot(40));
    assert.equal(steps.length, 3);
    assert.ok(steps[1].title.includes('subir escada'));
  });

  await test('perda por parada segue a tabela de Daniels', () => {
    assert.equal(jd.detrainingFactor(5), 1);
    assert.ok(Math.abs(jd.detrainingFactor(28) - 0.931) < 0.001);
    assert.equal(jd.detrainingFactor(200), 0.8);
    assert.deepEqual([5, 10, 14, 28].map(jd.comebackRunCount), [0, 1, 3, 6]);
  });

  // -------------------------------------------------------------- Agenda
  await test('segunda distribui os três treinos da semana', () => {
    const w = byDay(planner.buildWeeklyPlan('SEG_QUA_SEX', plan, [], templates, D('2026-11-23')));
    assert.deepEqual([w.seg.linkedRunId, w.qua.linkedRunId, w.sex.linkedRunId], ['II-7-Q1', 'II-7-Q2', 'II-7-Q3']);
    const blocks = planner.buildPlannedRoutineBlocks('SEG_QUA_SEX', plan, [], templates, 390, [], D('2026-11-23'));
    assert.equal(blocks.length, 6);
    assert.ok(blocks.every((b) => b.isPlanned && b.id.endsWith('_390')));
  });

  await test('treino perdido é reagendado, treino feito avança', () => {
    const missed = byDay(planner.buildWeeklyPlan('SEG_QUA_SEX', plan, [], templates, D('2026-11-25')));
    assert.equal(missed.seg.type, 'CORRIDA_REAGENDADA');
    assert.equal(missed.qua.linkedRunId, 'II-7-Q1');
    const ok = byDay(
      planner.buildWeeklyPlan('SEG_QUA_SEX', done(plan, 'II-7-Q1', '2026-11-23'), [], templates, D('2026-11-25'))
    );
    assert.equal(ok.qua.linkedRunId, 'II-7-Q2');
    const today = byDay(
      planner.buildWeeklyPlan('SEG_QUA_SEX', done(plan, 'II-7-Q1', '2026-11-25'), [], templates, D('2026-11-25'))
    );
    assert.equal(today.qua.runStatus, 'FEITO');
    assert.equal(today.sex.linkedRunId, 'II-7-Q2');
  });

  await test('treino pulado ocupa o dia e não puxa outro para hoje', () => {
    const skipped = plan.map((r) =>
      r.id === 'II-7-Q1' ? { ...r, status: 'PULADO', skippedDate: '2026-11-25' } : r
    );
    const w = byDay(planner.buildWeeklyPlan('SEG_QUA_SEX', skipped, [], templates, D('2026-11-25')));
    assert.equal(w.qua.linkedRunId, 'II-7-Q1');
    assert.equal(w.qua.runStatus, 'PULADO');
    assert.equal(w.sex.linkedRunId, 'II-7-Q2');
  });

  await test('nunca há treino forte em menos de 48 horas do anterior', () => {
    const runs = done(done(plan, 'II-7-Q1', '2026-11-23'), 'II-7-Q2', '2026-11-26');
    const w = byDay(planner.buildWeeklyPlan('SEG_QUA_SEX', runs, [], templates, D('2026-11-27')));
    assert.equal(w.sex.type, 'DESCANSO');
  });

  await test('pernas nunca caem na véspera de corrida forte', () => {
    for (const split of ['SEG_QUA_SEX', 'TER_QUI_SAB', 'TER_QUI_DOM']) {
      for (let week = 0; week < 18; week++) {
        const ref = new Date(2026, 10, 23 + week * 7, 10);
        const runs = plan.map((r, i) =>
          i < week * 3 ? { ...r, status: 'FEITO', completedDate: '2026-01-01' } : r
        );
        const w = planner.buildWeeklyPlan(split, runs, [], templates, ref);
        w.forEach((slot, i) => {
          if (!['FORT_CORRIDA', 'ESPECIFICO_TAF'].includes(slot.type)) return;
          const next = w[i + 1];
          const run = next?.linkedRunId && runs.find((r) => r.id === next.linkedRunId);
          assert.ok(!run || !jd.isHardRun(run.prescription), `${split} semana ${week}: ${slot.dayKey}`);
        });
        assert.ok(w.filter((s) => s.type === 'FORCA_BARRA' || s.type === 'SIMULADO').length >= 2, `${split} semana ${week}: barra`);
      }
    }
  });

  // Agenda x recuperação
  const DAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
  const session = (dateIso, templateId, id = 1) => ({
    id, templateId, title: templateId, dateIso,
    exercises: (templates.find((t) => t.id === templateId)?.exercises ?? []).map((e) => ({ exerciseId: e.id, sets: [{ setNumber: 1, weightKg: 0, repsOrSeconds: 5 }] })),
  });
  const kinds = (w) => w.map((s) => (s.type === 'FORCA_BARRA' ? 'B' : ['FORT_CORRIDA', 'ESPECIFICO_TAF'].includes(s.type) ? 'P' : s.linkedRunId ? 'c' : '-')).join('');

  await test('semana padrão: barra separada, pernas longe dos tiros e uma folga', () => {
    const at = (split, iso) => kinds(planner.buildWeeklyPlan(split, plan, [], templates, D(iso)));
    assert.equal(at('SEG_QUA_SEX', '2026-11-23'), 'cBcBc-P');
    assert.equal(at('TER_QUI_SAB', '2026-11-23'), 'PcBcBc-');
    assert.equal(at('TER_QUI_DOM', '2026-11-23'), 'PcBcB-c');
  });

  // Q1 e Q2 feitas: sexta tem tiro.
  const twoRuns = done(done(plan, 'II-7-Q1', '2026-11-23'), 'II-7-Q2', '2026-11-25');
  await test('barra feita fora do dia empurra a próxima', () => {
    // Quarta é dia de corrida; barra feita nela impede barra na quinta.
    const w = byDay(planner.buildWeeklyPlan('SEG_QUA_SEX', twoRuns, [], templates, D('2026-11-26'), null, { sessions: [session('2026-11-25', 'forca_barra_core')] }));
    assert.equal(w.qui.type, 'DESCANSO');
    assert.match(w.qui.coachReason, /48 horas/);
    assert.equal(w.sab.linkedTemplateId, 'forca_barra_volume');
    assert.equal(w.dom.type, 'FORT_CORRIDA');
    // Simulado com barra no domingo também conta.
    const s = byDay(planner.buildWeeklyPlan('TER_QUI_SAB', plan, [sim(1, '22/11/2026')], templates, D('2026-11-23')));
    assert.notEqual(s.seg.type, 'FORCA_BARRA');
  });

  await test('treino de força perdido é remarcado e o feito aparece no dia', () => {
    const lost = byDay(planner.buildWeeklyPlan('SEG_QUA_SEX', twoRuns, [], templates, D('2026-11-26')));
    assert.equal(lost.ter.title, 'Força não registrada');
    assert.equal(lost.qui.linkedTemplateId, 'forca_barra_core');
    assert.equal(lost.sab.linkedTemplateId, 'forca_barra_volume');
    const ok = byDay(planner.buildWeeklyPlan('SEG_QUA_SEX', twoRuns, [], templates, D('2026-11-26'), null, { sessions: [session('2026-11-24', 'forca_barra_core')] }));
    assert.equal(ok.ter.linkedTemplateId, 'forca_barra_core');
    assert.equal(ok.qui.linkedTemplateId, 'forca_barra_volume');
    const marked = byDay(planner.buildWeeklyPlan('SEG_QUA_SEX', done(plan, 'II-7-Q1', '2026-11-23'), [], templates, D('2026-11-24'), null, { markedDone: '2026-11-24' }));
    assert.equal(marked.ter.linkedTemplateId, 'forca_barra_core');
    assert.equal(marked.qui.linkedTemplateId, 'forca_barra_volume');
  });

  await test('18 semanas simuladas dia a dia: nunca barra seguida nem pernas perto de tiro', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let full = 0;
    let total = 0;
    for (const split of ['SEG_QUA_SEX', 'TER_QUI_SAB', 'TER_QUI_DOM'])
      for (const chance of [1, 0.8, 0.5]) {
        let runs = plan;
        const sessions = [];
        for (let day = 0; day < 18 * 7; day++) {
          const date = new Date(2026, 10, 23 + day, 10);
          const iso = planner.formatLocalIsoDate(date);
          const w = planner.buildWeeklyPlan(split, runs, [], templates, date, null, { sessions });
          const label = `${split} ${chance} ${iso} ${kinds(w)}`;
          const monday = planner.addDaysIso(iso, -(day % 7));
          const bars = new Set(sessions.filter((s) => s.exercises.some((e) => e.exerciseId.startsWith('barra_'))).map((s) => s.dateIso));
          w.forEach((slot, i) => {
            const slotIso = planner.addDaysIso(monday, i);
            if (slotIso < iso) return;
            if (slot.type === 'FORCA_BARRA' && !bars.has(slotIso)) {
              for (const b of bars) assert.ok(Math.abs(planner.daysBetween(b, slotIso)) >= 2, `${label}: barra em ${slotIso} depois de ${b}`);
              assert.notEqual(w[i + 1]?.type, 'FORCA_BARRA', label);
            }
            if (['FORT_CORRIDA', 'ESPECIFICO_TAF'].includes(slot.type)) {
              const run = w[i + 1]?.linkedRunId && runs.find((r) => r.id === w[i + 1].linkedRunId);
              assert.ok(!run || run.status !== 'PENDENTE' || !jd.isHardRun(run.prescription), label);
            }
          });
          if (day % 7 === 0 && !w.some((s) => s.type === 'SIMULADO')) {
            total += 1;
            if (kinds(w).replace(/[^BP]/g, '').length === 3) full += 1;
            assert.ok(kinds(w).includes('-'), `sem folga: ${label}`);
          }
          const today = w[day % 7];
          if (rnd() < chance) {
            if (today.linkedRunId) runs = done(runs, today.linkedRunId, iso);
            else if (today.linkedTemplateId) sessions.push(session(iso, today.linkedTemplateId, day + 1));
          } else if (rnd() < 0.3) sessions.push(session(iso, 'forca_barra_core', day + 1));
        }
      }
    assert.ok(full / total > 0.85, `semanas com os 3 treinos de força: ${full}/${total}`);
  });

  await test('avisa ao abrir barra um dia depois de barra', () => {
    const [barA, , run] = templates;
    const log = [session('2026-11-24', 'forca_barra_volume')];
    assert.equal(planner.recentBarDate(barA, log, [], '2026-11-25'), '2026-11-24');
    assert.equal(planner.recentBarDate(barA, log, [], '2026-11-26'), null);
    assert.equal(planner.recentBarDate(run, log, [], '2026-11-25'), null);
  });

  await test('prova na segunda ou terça protege o fim da semana anterior', () => {
    for (const exam of ['2027-02-15', '2027-02-16'])
      for (const split of ['SEG_QUA_SEX', 'TER_QUI_SAB', 'TER_QUI_DOM']) {
        const w = planner.buildWeeklyPlan(split, plan, [], templates, D('2027-02-08'), exam);
        w.forEach((slot, i) => {
          const left = planner.daysBetween(planner.addDaysIso('2027-02-08', i), exam);
          if (left < 3) assert.equal(slot.type, 'DESCANSO', `${split} ${exam} ${DAYS[i]}`);
          if (left < 4) assert.ok(!slot.linkedTemplateId, `${split} ${exam} ${DAYS[i]}`);
        });
      }
  });

  await test('ficha excluída não quebra a agenda', () => {
    const only = templates.filter((t) => t.id === 'forca_barra_core');
    const w = planner.buildWeeklyPlan('SEG_QUA_SEX', plan, [], only, D('2026-11-23'));
    assert.equal(w.length, 7);
    assert.ok(w.every((s) => typeof s.title === 'string'));
  });

  await test('prova marcada: plano encaixa e a última semana é a da prova', () => {
    const p = planner.planForExam(plan, '2027-02-14', '2026-12-25');
    assert.equal(p.weeksLeft, 8);
    assert.equal(p.weeks.length, 8);
    assert.equal(p.weeks[0], 7);
    assert.equal(p.weeks.at(-1), 24);
    assert.equal(p.dropped.length, 10);
    assert.equal(planner.planForExam(plan, '2026-12-01', '2026-12-25'), null);
    assert.equal(planner.planForExam(plan, '2027-12-01', '2026-12-25').dropped.length, 0);
  });

  await test('semana da prova: dia marcado, sem pernas e véspera livre', () => {
    for (const exam of ['2027-02-09', '2027-02-12', '2027-02-13', '2027-02-14']) {
      const w = planner.buildWeeklyPlan('SEG_QUA_SEX', plan, [], templates, D('2027-02-08'), exam);
      const i = w.findIndex((s) => s.type === 'PROVA');
      assert.ok(i >= 0, exam);
      for (const before of w.slice(Math.max(0, i - 2), i)) assert.equal(before.type, 'DESCANSO', `${exam} ${before.dayKey}`);
      assert.ok(!w.some((s) => ['FORT_CORRIDA', 'ESPECIFICO_TAF'].includes(s.type)), exam);
    }
  });

  // --------------------------------------------------------------- Força
  const ctx = (over = {}) => ({
    genero: 'masculino', tafHistory: [], strengthHistory: [], readiness: 'NORMAL', date: D('2026-12-21'), ...over,
  });
  const cycleDate = (week) => {
    for (let i = 0; i < 4; i++) {
      const d = new Date(2026, 11, 21 + i * 7, 10);
      if (coach.strengthCycleWeek(d) === week) return d;
    }
    throw new Error('ciclo');
  };
  const barA = templates.find((t) => t.id === 'forca_barra_core');

  await test('todo exercício tem guia próprio', () => {
    const known = new Set(guides.ExerciseGuides.all().map((g) => g.exerciseId));
    const used = templates.flatMap((t) => t.exercises.map((e) => e.id));
    for (const id of [...used, 'barra_negativa', 'barra_assistida', 'barra_isometria', 'abdominal_ritmo']) assert.ok(known.has(id), id);
    assert.ok(used.includes('abdominal_prf') && !used.includes('abdominal_remador'));
  });

  await test('barra se adapta ao nível e ao sexo', () => {
    const ids = (c) => coach.adaptTemplate(barA, c).exercises.map((e) => e.id);
    assert.ok(ids(ctx({ tafHistory: [sim(1, '01/12/2026', { barra: 0 })] })).includes('barra_negativa'));
    const target = coach.adaptTemplate(barA, ctx({ tafHistory: [sim(1, '01/12/2026', { barra: 10 })] })).exercises.find((e) => e.id === 'barra_pronada');
    assert.equal(target.targetRepsOrTime, '7–8 reps');
    assert.ok(ids(ctx({ genero: 'feminino' })).includes('barra_isometria'));
    const custom = { ...barA, customized: true };
    assert.deepEqual(ids(ctx({ tafHistory: [sim(1, '01/12/2026', { barra: 0 })] })).length > barA.exercises.length, true);
    assert.deepEqual(coach.adaptTemplate(custom, ctx()).exercises, custom.exercises);
  });

  const volume = templates.find((t) => t.id === 'forca_barra_volume');
  const setsLog = (exerciseId, n, value) => ({
    id: 1, exercises: [{ exerciseId, isTimed: false, sets: Array.from({ length: n }, (_, i) => ({ setNumber: i + 1, weightKg: 0, repsOrSeconds: value })) }],
  });
  const pick = (template, c, id) => coach.adaptTemplate(template, c).exercises.find((e) => e.id === id);
  const week1 = cycleDate(0);

  await test('fortalecimento para corrida: carga alta, quadril e core, sem barra', () => {
    const run = templates.find((t) => t.id === 'fort_corrida');
    const ids = run.exercises.map((e) => e.id);
    for (const id of ['agachamento_forca', 'terra_romeno', 'soleo_sentado', 'gluteo_medio_stepdown', 'prancha_lateral']) assert.ok(ids.includes(id), id);
    assert.ok(!ids.some((id) => id.startsWith('barra_')));
    const sets = (week) => pick(run, ctx({ date: cycleDate(week) }), 'agachamento_forca').sets;
    assert.deepEqual([sets(0), sets(2), sets(3)], [3, 4, 2]);
  });

  await test('ficha não repete exercício em nenhum nível, sexo ou semana', () => {
    for (const template of templates)
      for (const genero of ['masculino', 'feminino'])
        for (const barra of [0, 1, 2, 3, 4, 5, 8, 11, 20, 40])
          for (const week of [0, 1, 2, 3])
            for (const readiness of ['NORMAL', 'CANSADO']) {
              const c = ctx({ genero, readiness, date: cycleDate(week), tafHistory: [sim(1, '01/12/2026', { genero, barra })] });
              const list = coach.adaptTemplate(template, c).exercises;
              assert.equal(new Set(list.map((e) => e.id)).size, list.length, `${template.id} ${genero} ${barra}`);
              assert.ok(list.every((e) => e.sets >= 1 && e.sets <= 7 && !/NaN|undefined/.test(e.targetRepsOrTime)));
            }
  });

  await test('completar a faixa da barra faz a meta subir em qualquer nível', () => {
    for (let max = 1; max <= 10; max++) {
      const hist = [sim(1, '01/12/2026', { barra: max })];
      const now = pick(barA, ctx({ date: week1, tafHistory: hist }), 'barra_pronada');
      const top = coach.parseTargetRange(now.targetRepsOrTime).high;
      const after = coach.trainingBarMax(ctx({ tafHistory: hist, strengthHistory: [setsLog('barra_pronada', now.sets, top)] }));
      assert.ok(after > max, `máximo ${max}: ${now.targetRepsOrTime} → ${after}`);
      assert.ok(top <= max + 1, `faixa acima do possível em ${max}`);
    }
  });

  await test('abdominal usa o simulado e quem já tem folga só mantém', () => {
    const c = (abdominal) => ctx({ date: week1, tafHistory: [sim(1, '01/12/2026', { abdominal })] });
    assert.equal(pick(barA, c(40), 'abdominal_prf').targetRepsOrTime, '24–27 reps');
    assert.equal(pick(volume, c(40), 'abdominal_ritmo').targetRepsOrTime, '21–23 reps em 30s');
    assert.equal(pick(barA, c(70), 'abdominal_prf').sets, 2);
    assert.equal(pick(barA, ctx({ date: week1 }), 'abdominal_prf').targetRepsOrTime, '15–25 reps');
    assert.equal(pick(barA, ctx({ date: week1, tafHistory: [sim(1, '01/12/2026', { barra: 12 })] }), 'barra_pronada').sets, 3);
  });

  await test('meta automática não manda pôr carga na barra', () => {
    const ex = pick(volume, ctx({ date: week1, tafHistory: [sim(1, '01/12/2026', { barra: 10 })] }), 'barra_pronada');
    const tip = coach.strengthProgressionTip(ex, setsLog('barra_pronada', 5, 8).exercises);
    assert.match(tip, /5–6 reps em todas as séries/);
  });

  await test('estudos: toda escolha tem fonte e nenhum fica sobrando', () => {
    const used = new Set();
    for (const [id, info] of Object.entries(evidence.TEMPLATE_EVIDENCE)) {
      assert.ok(templates.some((t) => t.id === id), id);
      for (const c of info.choices) {
        assert.ok(c.studies.length > 0, c.what);
        for (const key of c.studies) { assert.ok(evidence.STUDIES[key], key); used.add(key); }
      }
    }
    for (const c of evidence.SCHEDULE_EVIDENCE.choices) for (const key of c.studies) { assert.ok(evidence.STUDIES[key], key); used.add(key); }
    assert.deepEqual(Object.keys(evidence.STUDIES).filter((k) => !used.has(k)), []);
    assert.ok(Object.values(evidence.STUDIES).every((s) => /^\d{8}$/.test(s.pmid)));
    assert.equal(Object.keys(evidence.TEMPLATE_EVIDENCE).length, templates.length);
  });

  await test('fichas da versão anterior são atualizadas; editadas ficam', () => {
    const old = JSON.parse(readFileSync('scripts/fixtures/fichas-v2.json', 'utf8'));
    const fresh = strength.refreshTemplates(old);
    assert.deepEqual(fresh.map((t) => t.title), templates.map((t) => t.title));
    assert.ok(fresh.every((t) => !t.customized));
    const mine = strength.refreshTemplates([{ ...old[0], customized: true, title: 'Minha' }, ...old.slice(1)]);
    assert.equal(mine[0].title, 'Minha');
    assert.equal(mine[0].exercises.length, old[0].exercises.length);
  });

  await test('treino cabe em cerca de uma hora', () => {
    for (const t of templates)
      for (const barra of [0, 3, 8]) {
        const min = planner.estimateStrengthMinutes(coach.adaptTemplate(t, ctx({ date: week1, tafHistory: [sim(1, '01/12/2026', { barra })] })));
        assert.ok(min <= 65, `${t.id} com barra ${barra}: ${min} min`);
      }
  });

  await test('semana leve e dia cansado reduzem séries', () => {
    const total = (c) => coach.adaptTemplate(barA, c).exercises.reduce((a, e) => a + e.sets, 0);
    const base = total(ctx({ date: cycleDate(0) }));
    assert.ok(total(ctx({ date: cycleDate(3) })) < base);
    assert.ok(total(ctx({ date: cycleDate(2) })) > base);
    assert.ok(total(ctx({ date: cycleDate(0), readiness: 'CANSADO' })) < base);
  });

  await test('progressão de carga', () => {
    const ex = { id: 'x', sets: 3, targetRepsOrTime: '8–10 reps', isTimed: false };
    const log = (...sets) => ({ exerciseId: 'x', isTimed: false, sets: sets.map(([weightKg, repsOrSeconds], i) => ({ setNumber: i + 1, weightKg, repsOrSeconds })) });
    assert.match(coach.strengthProgressionTip(ex, [log([40, 10], [40, 10], [40, 10])]), /41 kg × 8/);
    assert.match(coach.strengthProgressionTip(ex, [log([20, 15], [40, 8], [40, 8])]), /40 kg × 9/);
    assert.match(coach.strengthProgressionTip(ex, [log([40, 5]), log([40, 6])]), /baixe para 36 kg/);
    assert.match(coach.strengthProgressionTip({ ...ex, id: 'arrancada_10m' }, [log([0, 2.1], [0, 1.95])]), /baixar de 1,95/);
    assert.match(coach.strengthProgressionTip(ex, []), /base/);
  });

  await test('volume ignora exercícios por tempo', () => {
    const ex = (isTimed) => ({ isTimed, sets: [{ weightKg: 10, repsOrSeconds: 30 }] });
    assert.equal(coach.sessionVolumeKg([ex(true), ex(false)]), 300);
  });

  // --------------------------------------------------------- Cronômetros
  const runOf = (...durations) =>
    live.createGuidedRun(
      { id: 'x', code: 'Q1', notes: '' },
      durations.map((durationSeconds, index) => ({ index, title: `B${index}`, targetLabel: '', durationSeconds, type: 'WORK' })),
      0
    );

  await test('guiado avisa troca de bloco, 10 segundos e fim', () => {
    let s = runOf(30, 20);
    const events = [];
    for (let t = 0; t <= 52000; t += 250) {
      const r = live.tickGuidedRun(s, t);
      s = r.next;
      events.push(...r.events.map((e) => e.type));
    }
    assert.deepEqual(events, ['TEN', 'STEP', 'DONE']);
    assert.equal(s.finished, true);
    assert.equal(s.totalElapsedSeconds, 50);
    assert.deepEqual(s.completedSteps, [0, 1]);
  });

  await test('app congelado por minutos volta no bloco certo', () => {
    const { next, events } = live.tickGuidedRun(runOf(60, 60, 60, 600), 200000);
    assert.equal(next.currentStepIndex, 3);
    assert.equal(next.stepRemainingSeconds, 580);
    assert.equal(next.totalElapsedSeconds, 200);
    assert.equal(events.length, 1);
  });

  await test('pausa não conta tempo e retomada continua do ponto', () => {
    let s = live.tickGuidedRun(runOf(60, 60), 20000).next;
    s = live.pauseGuidedRun(s, 20000);
    s = live.resumeGuidedRun(s, 500000);
    s = live.tickGuidedRun(s, 510000).next;
    assert.equal(s.stepRemainingSeconds, 30);
    assert.equal(s.totalElapsedSeconds, 30);
  });

  await test('pular blocos não conta como feito', () => {
    let s = runOf(600, 600, 600);
    s = live.moveGuidedStep(live.moveGuidedStep(s, 1, 1000), 1, 2000);
    assert.deepEqual(s.completedSteps, []);
    const saved = live.restoreGuidedRun(JSON.parse(JSON.stringify(s)));
    assert.equal(saved.isRunning, false);
    assert.equal(live.restoreGuidedRun({ steps: [] }), null);
  });

  // ------------------------------------------------ Dados e sincronização
  const remoteOf = (state, over = {}) => ({
    tafHistory: state.tafHistory,
    tafTrainingStatus: state.tafTrainingStatus,
    tafAppData: JSON.parse(JSON.stringify(model.toRemoteAppData(state, state.routineBlocks))),
    updatedAt: null,
    ...over,
  });
  const synced = (state) => ({
    ...state,
    lastSyncedAt: '2026-12-20T10:00:00Z',
    pendingSync: false,
    syncedSimIds: state.tafHistory.map((s) => s.id),
    syncedDoneDate: state.tafTrainingStatus.lastDoneDate,
  });
  const base = model.defaultState();
  const edit = (state, id, over) => ({ ...state, runWorkouts: state.runWorkouts.map((r) => (r.id === id ? { ...r, ...over } : r)) });

  await test('estado estragado não derruba o app', () => {
    for (const bad of [null, 3, 'x', [], {}, { runWorkouts: [null, 1, { id: 5 }], tafHistory: [{ id: 1 }, null], strengthTemplates: [{ id: 'a' }], strengthHistory: [{ id: 1 }], vdot: 'abc', routineBlocks: [{}] }]) {
      const s = model.normalizeState(bad);
      assert.equal(s.runWorkouts.length, 54);
      assert.ok(s.strengthTemplates.length >= 5);
      assert.ok(Number.isFinite(s.vdot));
    }
  });

  await test('migração corrige datas trocadas e mantém o histórico', () => {
    const v1 = {
      vdot: 34,
      runWorkouts: [
        { id: 'II-7-Q1', phase: 'II', week: 7, code: 'Q1', prescription: 'texto antigo', status: 'FEITO', notes: '2026-12-10', completedDate: '2026-12-10', durationMin: 60, startMin: 390 },
        { id: 'II-8-Q2', phase: 'II', week: 8, code: 'Q2', prescription: 'x', status: 'FEITO', notes: 'boa', completedDate: '2026-03-11', durationMin: 50, startMin: 390 },
      ],
    };
    const s = model.normalizeState(v1);
    const q1 = s.runWorkouts.find((r) => r.id === 'II-7-Q1');
    assert.equal(q1.completedDate, '2026-10-12');
    assert.equal(q1.notes, '');
    assert.equal(q1.prescription, 'texto antigo');
    const q2 = s.runWorkouts.find((r) => r.id === 'II-8-Q2');
    assert.equal(q2.completedDate, '2026-11-03');
    assert.equal(q2.notes, 'boa');
    const reload = (x) => model.normalizeState(JSON.parse(JSON.stringify(x)));
    const second = reload(s);
    assert.equal(second.runWorkouts.find((r) => r.id === 'II-7-Q1').completedDate, '2026-10-12');
    assert.equal(JSON.stringify(reload(second)) === JSON.stringify(second), true, 'migrar duas vezes não muda nada');
  });

  await test('desfazer um treino aqui não é revertido pela nuvem', () => {
    const cloud = edit(base, 'II-7-Q1', { status: 'FEITO', completedDate: '2026-12-20', updatedAt: 100 });
    const local = edit(synced(cloud), 'II-7-Q1', { status: 'PENDENTE', completedDate: null, updatedAt: 200 });
    const m = model.mergeRemoteAndLocal(local, remoteOf(cloud));
    assert.equal(m.runWorkouts.find((r) => r.id === 'II-7-Q1').status, 'PENDENTE');
  });

  await test('treino feito em outro aparelho não é apagado por aparelho desatualizado', () => {
    const cloud = edit(base, 'II-7-Q1', { status: 'FEITO', completedDate: '2026-12-20', updatedAt: 100 });
    const stale = model.applyComeback(
      edit(synced(base), 'II-7-Q2', { status: 'FEITO', completedDate: '2026-11-01', updatedAt: 50 }), '2026-12-25'
    );
    const m = model.mergeRemoteAndLocal(stale, remoteOf(cloud));
    assert.equal(m.runWorkouts.find((r) => r.id === 'II-7-Q1').status, 'FEITO');
    assert.equal(m.runWorkouts.find((r) => r.id === 'II-7-Q2').status, 'FEITO');
  });

  await test('aparelho novo recebe tudo da nuvem', () => {
    const cloud = {
      ...base, vdot: 41, weeklySplitPreset: 'TER_QUI_DOM', preferredTrainingStartMin: 1080,
      examDate: '2027-05-01', settingsAt: { vdot: 5, split: 5, startMin: 5, exam: 5 },
      vdotHistory: [{ id: 1, dateStr: '01/12/2026', vdot: 41, source: 'teste' }],
      strengthTemplates: [{ ...templates[0], title: 'Minha ficha', customized: true, updatedAt: 9 }, ...templates.slice(1)],
    };
    const m = model.mergeRemoteAndLocal(base, remoteOf(cloud));
    assert.deepEqual([m.vdot, m.weeklySplitPreset, m.preferredTrainingStartMin, m.examDate], [41, 'TER_QUI_DOM', 1080, '2027-05-01']);
    assert.equal(m.vdotHistory.length, 1);
    assert.equal(m.strengthTemplates.find((t) => t.id === templates[0].id).title, 'Minha ficha');
  });

  await test('configuração mais nova vence, nos dois sentidos', () => {
    const cloud = { ...base, vdot: 40, settingsAt: { vdot: 100 } };
    const newer = { ...synced(base), vdot: 34, settingsAt: { vdot: 200 } };
    assert.equal(model.mergeRemoteAndLocal(newer, remoteOf(cloud)).vdot, 34);
    const older = { ...synced(base), vdot: 34, settingsAt: { vdot: 50 } };
    assert.equal(model.mergeRemoteAndLocal(older, remoteOf(cloud)).vdot, 40);
    const cleared = { ...base, examDate: null, settingsAt: { exam: 300 } };
    assert.equal(model.mergeRemoteAndLocal({ ...synced(base), examDate: '2027-01-01', settingsAt: { exam: 200 } }, remoteOf(cleared)).examDate, null);
  });

  await test('simulado: edição e exclusão no site são respeitadas', () => {
    const local = synced({ ...base, tafHistory: [sim(1, '01/11/2026'), sim(2, '01/12/2026')] });
    const edited = remoteOf(local, { tafHistory: [sim(1, '01/11/2026', { barra: 5 }), sim(2, '01/12/2026')] });
    assert.equal(model.mergeRemoteAndLocal(local, edited).tafHistory[0].barra, 5);
    const removed = remoteOf(local, { tafHistory: [sim(2, '01/12/2026')] });
    const m = model.mergeRemoteAndLocal(local, removed);
    assert.deepEqual(m.tafHistory.map((s) => s.id), [2]);
    assert.ok(m.deletedTafIds.includes(1));
  });

  await test('simulado criado aqui sem internet sobe na próxima sincronização', () => {
    const before = synced({ ...base, tafHistory: [sim(1, '01/11/2026')] });
    const local = { ...before, tafHistory: [...before.tafHistory, { ...sim(2, '01/12/2026'), updatedAt: 5 }] };
    assert.deepEqual(model.mergeRemoteAndLocal(local, remoteOf(before)).tafHistory.map((s) => s.id), [1, 2]);
  });

  await test('nuvem vazia não apaga os dados do aparelho', () => {
    const local = synced({ ...base, tafHistory: [sim(1, '01/11/2026')], strengthHistory: [{ id: 1, exercises: [], title: 't' }] });
    const m = model.mergeRemoteAndLocal(local, { tafHistory: [], tafTrainingStatus: {}, tafAppData: {}, updatedAt: null });
    assert.equal(m.tafHistory.length, 1);
    assert.equal(m.strengthHistory.length, 1);
  });

  await test('campos extras do site no simulado sobrevivem', () => {
    const local = synced({ ...base, tafHistory: [sim(1, '01/11/2026', { extra: { xpAwarded: 50 } })] });
    assert.equal(model.mergeRemoteAndLocal(local, remoteOf(local)).tafHistory[0].xpAwarded, 50);
  });

  await test('dia concluído: desfazer no site ou no app vale', () => {
    const local = synced({ ...base, tafTrainingStatus: { lastDoneDate: '2026-12-25' } });
    const undone = remoteOf(local, { tafTrainingStatus: { lastDoneDate: null } });
    assert.equal(model.mergeRemoteAndLocal(local, undone).tafTrainingStatus.lastDoneDate, null);
    const here = { ...local, tafTrainingStatus: { lastDoneDate: '2026-12-20' } };
    assert.equal(model.mergeRemoteAndLocal(here, remoteOf(local)).tafTrainingStatus.lastDoneDate, '2026-12-20');
  });

  await test('ficha e sessão excluídas não voltam', () => {
    const s = synced({ ...base, strengthHistory: [{ id: 7, title: 't', exercises: [] }] });
    const local = { ...s, strengthTemplates: s.strengthTemplates.slice(1), deletedTemplateIds: [s.strengthTemplates[0].id], strengthHistory: [], deletedStrengthIds: [7] };
    const m = model.mergeRemoteAndLocal(local, remoteOf(s));
    assert.ok(!m.strengthTemplates.some((t) => t.id === s.strengthTemplates[0].id));
    assert.equal(m.strengthHistory.length, 0);
    const other = model.mergeRemoteAndLocal(s, remoteOf(m));
    assert.ok(!other.strengthTemplates.some((t) => t.id === s.strengthTemplates[0].id));
    assert.equal(other.strengthHistory.length, 0);
  });

  await test('mesclar o próprio envio não muda nada', () => {
    const s = synced(model.normalizeState({ ...base, tafHistory: [sim(1, '01/11/2026')] }));
    const m = model.mergeRemoteAndLocal(s, remoteOf(s));
    assert.deepEqual(JSON.parse(JSON.stringify(m)), JSON.parse(JSON.stringify(s)));
  });

  await test('parada longa vira corrida leve e pode ser cancelada', () => {
    const s = edit(base, 'II-7-Q1', { status: 'FEITO', completedDate: '2026-11-20' });
    const back = model.applyComeback(s, '2026-12-25');
    const easy = back.runWorkouts.filter((r) => r.adaptation === 'RETORNO');
    assert.equal(easy.length, 6);
    assert.ok(easy.every((r) => !jd.isHardRun(r.prescription)));
    assert.equal(model.applyComeback(back, '2026-12-26'), back);
    const cancelled = model.cancelComeback(back, 1);
    assert.ok(cancelled.runWorkouts.every((r) => !r.adaptation));
    assert.equal(model.applyComeback(cancelled, '2026-12-26'), cancelled);
    assert.equal(model.applyComeback(base, '2026-12-25'), base);
  });

  await test('backup: arquivo ruim é recusado e seção ausente é mantida', () => {
    const cur = { ...base, tafHistory: [sim(1, '01/11/2026')], vdot: 40 };
    for (const bad of ['', '{', '[]', '{}', '{"runWorkouts":[]}', '{"tafHistory":[{"x":1}]}']) {
      assert.equal(model.readBackup(bad, cur, 5).ok, false, bad);
    }
    const r = model.readBackup(JSON.stringify({ runWorkouts: base.runWorkouts }), cur, 5);
    assert.equal(r.ok, true);
    assert.equal(r.next.tafHistory.length, 1);
    assert.equal(r.next.vdot, 40);
    assert.ok(r.next.runWorkouts.every((x) => x.updatedAt === 5));
  });

  await test('backup restaurado prevalece sobre a nuvem', () => {
    const cloud = edit(base, 'II-7-Q1', { status: 'PULADO', updatedAt: 100 });
    const backup = JSON.stringify({ state: edit(base, 'II-7-Q1', { status: 'FEITO', completedDate: '2026-12-01' }) });
    const { next } = model.readBackup(backup, synced(cloud), 500);
    assert.equal(model.mergeRemoteAndLocal(next, remoteOf(cloud)).runWorkouts.find((r) => r.id === 'II-7-Q1').status, 'FEITO');
  });

  // Simulado na agenda
  const lightWeek = (from) => {
    for (let i = 0; i < 28; i++) { const iso = planner.addDaysIso(from, i); if (D(iso).getDay() === 1 && coach.strengthCycleWeek(D(iso)) === 3) return iso; }
  };
  const simWeek = lightWeek('2026-11-30');
  const trained = ['II-7-Q1', 'II-7-Q2', 'II-7-Q3'].reduce((r, id, i) => done(r, id, planner.addDaysIso(simWeek, -14 + i * 2)), plan);

  await test('simulado entra na semana leve, sem perder corrida nem apertar a barra', () => {
    for (const split of ['SEG_QUA_SEX', 'TER_QUI_SAB', 'TER_QUI_DOM']) {
      const w = planner.buildWeeklyPlan(split, trained, [], templates, D(simWeek));
      const i = w.findIndex((s) => s.type === 'SIMULADO');
      assert.ok(i >= 4, split);
      w.forEach((s, d) => { if (s.type === 'FORCA_BARRA') assert.ok(Math.abs(d - i) >= 2, `${split} barra perto do simulado`); });
      assert.ok(!['FORT_CORRIDA', 'ESPECIFICO_TAF'].includes(w[i - 1].type), split);
      if (w[i + 1]) assert.equal(w[i + 1].type, 'DESCANSO', split);
      assert.deepEqual(w.filter((s) => s.linkedRunId).map((s) => s.linkedRunId), ['II-8-Q1', 'II-8-Q2'], split);
      const skipped = planner.buildWeeklyPlan(split, trained, [], templates, D(simWeek), null, { simuladoSkippedWeek: simWeek });
      assert.equal(skipped[i].linkedRunId, 'II-8-Q3', split);
    }
  });

  await test('simulado não é sugerido cedo, repetido ou perto da prova', () => {
    const has = (...a) => planner.buildWeeklyPlan(...a).some((s) => s.type === 'SIMULADO' && s.runStatus !== 'FEITO');
    const br = (iso) => iso.split('-').reverse().join('/');
    assert.equal(has('SEG_QUA_SEX', plan, [], templates, D(simWeek)), false);
    assert.equal(has('SEG_QUA_SEX', trained, [sim(1, br(planner.addDaysIso(simWeek, -7)))], templates, D(simWeek)), false);
    assert.equal(has('SEG_QUA_SEX', trained, [], templates, D(simWeek), planner.addDaysIso(simWeek, 14)), false);
    assert.equal(has('SEG_QUA_SEX', trained, [], templates, D(planner.addDaysIso(simWeek, 7))), false);
    const friday = planner.addDaysIso(simWeek, 4);
    const w = planner.buildWeeklyPlan('SEG_QUA_SEX', trained, [sim(1, br(friday))], templates, D(friday));
    assert.equal(w[4].type, 'SIMULADO');
    assert.equal(w[4].runStatus, 'FEITO');
    assert.equal(w[5].type, 'DESCANSO');
  });

  await test('trocas: ids únicos, guia próprio e registro separado', () => {
    const known = new Set(guides.ExerciseGuides.all().map((g) => g.exerciseId));
    for (const [base, options] of Object.entries(swaps.EXERCISE_ALTERNATIVES)) {
      assert.ok(options.length, base);
      for (const o of options) { assert.ok(known.has(o.id), o.id); assert.notEqual(o.id, base); }
    }
    for (const tpl of templates) {
      const all = Object.fromEntries(Object.entries(swaps.EXERCISE_ALTERNATIVES).map(([k, v]) => [k, v[0].id]));
      const adapted = coach.adaptTemplate(tpl, ctx({ swaps: all }));
      const list = adapted.exercises.map((e) => e.id);
      assert.equal(new Set(list).size, list.length, tpl.id);
      assert.equal(list.length, coach.adaptTemplate(tpl, ctx()).exercises.length, tpl.id);
    }
    const legs = templates.find((t) => t.id === 'fort_corrida');
    const swapped = coach.adaptTemplate(legs, ctx({ swaps: { agachamento_forca: 'leg_press', terra_romeno: 'nao_existe' } })).exercises;
    assert.equal(swapped.find((e) => e.id === 'leg_press').swappedFrom.id, 'agachamento_forca');
    assert.ok(swapped.some((e) => e.id === 'terra_romeno'));
  });

  await test('esforço segura ou sobe a meta', () => {
    const squat = templates.find((t) => t.id === 'fort_corrida').exercises.find((e) => e.id === 'agachamento_forca');
    const log = (reps, repsLeft) => [{ exerciseId: squat.id, repsLeft, sets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 60, repsOrSeconds: reps, completed: true })) }];
    assert.match(coach.strengthProgressionTip(squat, log(6)), /suba para 61,5 kg/);
    assert.match(coach.strengthProgressionTip(squat, log(6, 0)), /repita 60 kg/);
    assert.match(coach.strengthProgressionTip(squat, log(6, 1)), /Repita 60 kg/);
    assert.match(coach.strengthProgressionTip(squat, log(5, 3)), /suba para 61,5 kg/);
    assert.match(coach.strengthProgressionTip(squat, log(5, 2)), /60 kg × 6 reps/);
  });

  await test('dor gera aviso, some quando passa e não sai do aparelho', () => {
    const day = (iso, id, pain) => ({ ...session(iso, 'fort_corrida', id), painIds: pain ? ['agachamento_forca'] : undefined });
    const warn = (list, iso = '2026-12-10') => coach.painWarning(list, 'agachamento_forca', D(iso));
    assert.match(warn([day('2026-12-01', 1, true)]), /01\/12/);
    assert.match(warn([day('2026-12-01', 1, true), day('2026-12-08', 2, true)]), /médico ou fisioterapeuta/);
    assert.equal(warn([day('2026-12-01', 1, true), day('2026-12-08', 2, false)]), null);
    assert.equal(warn([day('2026-12-01', 1, true)], '2027-01-20'), null);
    const s = day('2026-12-01', 1, true);
    s.exercises[0].repsLeft = 1;
    const st = model.normalizeState({ ...model.defaultState(), strengthHistory: [s], exerciseSwaps: { a: 'b' }, goalPts: 20 });
    assert.deepEqual(st.strengthHistory[0].painIds, ['agachamento_forca']);
    assert.equal(st.strengthHistory[0].exercises[0].repsLeft, 1);
    assert.equal(st.goalPts, 20);
    const sent = JSON.stringify(model.toRemoteAppData(st, []));
    assert.ok(!/painIds|repsLeft|exerciseSwaps|goalPts/.test(sent));
    const merged = model.mergeRemoteAndLocal({ ...st, lastSyncedAt: 'x' }, { tafHistory: [], tafTrainingStatus: { lastDoneDate: null }, tafAppData: JSON.parse(sent), updatedAt: null });
    assert.deepEqual(merged.strengthHistory[0].painIds, ['agachamento_forca']);
    assert.equal(merged.strengthHistory[0].exercises[0].repsLeft, 1);
    assert.deepEqual(merged.exerciseSwaps, { a: 'b' });
  });

  await test('previsão exige histórico e não projeta além do observado', () => {
    const m = (id, data, k) => sim(id, data, { barra: 4 + k, abdominal: 40 + 3 * k, impulsao: 2.05 + 0.04 * k, corrida: 2350 + 80 * k, shuttle: 13.4 - 0.2 * k });
    const three = [m(1, '01/09/2026', 0), m(2, '01/10/2026', 1), m(3, '31/10/2026', 2)];
    const f = (h, exam = '2026-12-30', goal = 15) => forecast.forecastExam(h, 'masculino', exam, goal);
    assert.deepEqual(f([]), { kind: 'FALTAM_SIMULADOS', missing: 3 });
    assert.deepEqual(f(three.slice(0, 2)), { kind: 'FALTAM_SIMULADOS', missing: 1 });
    assert.equal(f([m(1, '01/09/2026', 0), m(2, '05/09/2026', 1), m(3, '10/09/2026', 2)]).kind, 'POUCO_TEMPO');
    const r = f(three);
    assert.equal(r.kind, 'PREVISAO');
    assert.ok(r.total.low <= r.total.mid && r.total.mid <= r.total.high);
    const bar = r.tests.find((x) => x.key === 'barra');
    assert.ok(bar.expected > 7.9 && bar.expected <= 8.01, String(bar.expected));
    // Prova daqui a 2 anos: a projeção para no período já observado (60 dias).
    const far = f(three, '2028-10-31').tests.find((x) => x.key === 'barra');
    assert.ok(Math.abs(far.expected - 8) < 0.05, String(far.expected));
    assert.equal(r.status, 'NO_CAMINHO');
    assert.equal(f(three, '2026-12-30', 25).status === 'NO_CAMINHO', false);
    const flat = [1, 2, 3].map((n) => sim(n, `01/${8 + n < 10 ? '0' : ''}${8 + n}/2026`, { barra: 2, abdominal: 40, impulsao: 2.05, corrida: 2350, shuttle: 13.4 }));
    assert.equal(f(flat).status, 'ABAIXO');
    assert.equal(f(flat).focus, 'Barra Fixa');
    assert.equal(forecast.forecastExam(three, 'feminino', '2026-12-30', 15).kind, 'FALTAM_SIMULADOS');
  });

  await test('atualização: só versão mais nova e do endereço oficial', () => {
    const base = 'https://github.com/blk002/qg-prf-taf-app/releases/download/';
    const rel = (tag, url) => ({ tag_name: tag, assets: [{ browser_download_url: url }] });
    const ok = rel('v1.1.10', `${base}v1.1.10/qg-prf-taf.apk`);
    assert.deepEqual(appVersion.readRelease(ok, 9), { version: '1.1.10', build: 10, url: `${base}v1.1.10/qg-prf-taf.apk` });
    assert.equal(appVersion.readRelease(ok, 10), null);
    assert.equal(appVersion.readRelease(ok, 11), null);
    assert.equal(appVersion.readRelease(rel('v1.1.10', 'https://exemplo.com/x.apk'), 9), null);
    assert.equal(appVersion.readRelease(rel('teste', `${base}x.apk`), 9), null);
    for (const bad of [null, {}, { tag_name: 'v1.1.10' }, { tag_name: 'v1.1.10', assets: [null, {}] }]) {
      assert.equal(appVersion.readRelease(bad, 1), null);
    }
  });

  await test('SQL de sincronização: só usuário autenticado', () => {
    const sql = readFileSync('supabase/taf_sync_rpc.sql', 'utf8');
    assert.ok(sql.includes('sync_taf_payload') && /from public, anon/.test(sql));
  });

  console.log(`${passed} testes passaram, ${failures.length} falharam.`);
  if (failures.length) process.exitCode = 1;
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
