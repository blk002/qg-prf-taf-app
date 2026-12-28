import type { ExerciseTemplate } from './types';

export interface ExerciseAlternative {
  id: string;
  name: string;
  /** O que é preciso ter para fazer. */
  needs: string;
  target: string;
  cue: string;
  isTimed?: boolean;
  lowerIsBetter?: boolean;
}

const alt = (
  id: string,
  name: string,
  needs: string,
  target: string,
  cue: string,
  extra: Pick<ExerciseAlternative, 'isTimed' | 'lowerIsBetter'> = {}
): ExerciseAlternative => ({ id, name, needs, target, cue, ...extra });

const TIMED = { isTimed: true };

const PUXADA_ELASTICO = alt('puxada_alta_elastico', 'Puxada Alta com Elástico', 'Elástico preso no alto', '10–15 reps', 'Prenda bem o elástico no alto. Puxe até o peito e volte devagar.');
const REMADA_UNILATERAL = alt('remada_unilateral', 'Remada Unilateral', 'Halter ou mochila pesada', '8–12 reps / lado', 'Apoie uma mão no banco, puxe o peso até o quadril e desça devagar.');
const REMADA_INVERTIDA = alt('remada_invertida', 'Remada Invertida', 'Barra baixa e firme', '6–12 reps', 'Corpo reto, peito até a barra. Dobre os joelhos para facilitar.');
const PUXADA_MAQUINA = alt('puxada_alta_isometria', 'Puxada Frontal', 'Polia na academia', '6–10 reps', 'Escápulas para baixo antes de dobrar os cotovelos. Deixe 2 reps na reserva.');
const TOQUE_OMBRO = alt('prancha_toque_ombro', 'Prancha com Toque no Ombro', 'Nada', '20–30s', 'Em posição de flexão, toque um ombro de cada vez sem girar o quadril.', TIMED);

/** Trocas com o mesmo objetivo. Exercício sem opção boa não aparece aqui. */
export const EXERCISE_ALTERNATIVES: Record<string, ExerciseAlternative[]> = {
  barra_pronada: [PUXADA_MAQUINA, PUXADA_ELASTICO, REMADA_INVERTIDA],
  barra_isometria: [PUXADA_MAQUINA, PUXADA_ELASTICO, REMADA_INVERTIDA],
  barra_assistida: [
    alt('barra_negativa', 'Barra Negativa', 'Barra e um banco', '3–5 reps', 'Suba com apoio de um banco e desça em 5 segundos, até esticar os braços.'),
    PUXADA_MAQUINA,
    PUXADA_ELASTICO,
    REMADA_INVERTIDA,
  ],
  barra_negativa: [PUXADA_MAQUINA, PUXADA_ELASTICO, REMADA_INVERTIDA],
  puxada_alta_isometria: [PUXADA_ELASTICO, REMADA_INVERTIDA, REMADA_UNILATERAL],
  remada_curvada: [REMADA_UNILATERAL, REMADA_INVERTIDA],
  flexao_bracos: [
    alt('flexao_inclinada', 'Flexão com Mãos no Banco', 'Banco ou mesa firme', '8–15 reps', 'Mãos no banco, corpo reto. É mais fácil que no chão.'),
    alt('supino_halteres', 'Supino com Halteres', 'Halteres e banco', '8–12 reps', 'Desça os halteres ao lado do peito e empurre sem bater um no outro.'),
  ],
  suspensao_pegada: [
    alt('caminhada_fazendeiro', 'Caminhada do Fazendeiro', 'Dois pesos iguais', '30–40s', 'Pesos ao lado do corpo, ombros baixos e passos curtos.', TIMED),
  ],
  rosca_punho: [
    alt('torcer_toalha', 'Torcer Toalha', 'Uma toalha', '20–30s / lado', 'Torça a toalha com força, para um lado e depois para o outro.', TIMED),
  ],
  caminhada_fazendeiro: [
    alt('suspensao_pegada', 'Dead Hang (Resistência de Pegada)', 'Barra', '30–45s', 'Pegada pronada fechada, polegares em volta da barra e ombros ativos.', TIMED),
  ],
  pallof_press: [TOQUE_OMBRO],
  prancha_lateral: [TOQUE_OMBRO],
  agachamento_forca: [
    alt('agachamento_bulgaro', 'Agachamento Búlgaro', 'Banco; mochila ou halteres para pesar', '6–8 reps / perna', 'Pé de trás no banco. Desça controlado e deixe 2 reps na reserva.'),
    alt('leg_press', 'Leg Press', 'Máquina na academia', '6–8 reps', 'Desça até onde a lombar continua apoiada e empurre com o pé inteiro.'),
  ],
  terra_romeno: [
    alt('ponte_unilateral', 'Ponte de Glúteo Unilateral', 'Nada', '8–12 reps / perna', 'Suba o quadril com uma perna só, segure 2 segundos e desça devagar.'),
    alt('flexora_deslizante', 'Flexora Deslizante', 'Toalha em piso liso', '6–10 reps', 'Quadril alto; estique as pernas devagar deslizando os calcanhares e volte.'),
  ],
  soleo_sentado: [
    alt('panturrilha_unilateral', 'Panturrilha Unilateral no Degrau', 'Degrau; mochila para pesar', '8–12 reps / perna', 'Joelho um pouco dobrado, desça em 3 segundos e segure 2 no alto.'),
  ],
  gluteo_medio_stepdown: [
    alt('elevacao_lateral_perna', 'Elevação Lateral de Perna', 'Nada', '12–15 reps / lado', 'Deitado de lado, suba a perna de cima com a ponta do pé para a frente.'),
  ],
  box_jump: [
    alt('salto_vertical', 'Salto Vertical', 'Nada', '3 reps', 'Salte o mais alto que puder, caia macio e recomece parado.'),
  ],
  drill_troca_bloco: [
    alt('vai_vem_sem_bloco', 'Vai e Vem com Toque na Linha', 'Espaço de 9,14 m', '1 passagem no menor tempo', 'Quatro percursos de 9,14 m, tocando a linha com a mão no lugar do bloco.', { isTimed: true, lowerIsBetter: true }),
  ],
  copenhagen_tornozelo: [
    alt('aperto_adutor', 'Aperto de Adutor com Bola', 'Bola ou travesseiro', '20–30s', 'Deitado, joelhos dobrados; aperte a bola entre os joelhos sem prender o ar.', TIMED),
  ],
};

export function applyAlternative(base: ExerciseTemplate, choice: ExerciseAlternative): ExerciseTemplate {
  return {
    ...base,
    id: choice.id,
    name: choice.name,
    targetRepsOrTime: choice.target,
    isTimed: Boolean(choice.isTimed),
    lowerIsBetter: choice.lowerIsBetter,
    cue: choice.cue,
    swappedFrom: base,
  };
}

/** Opções que ainda não estão no treino (o registro é por exercício, sem repetir). */
export function alternativesFor(baseId: string, usedIds: string[]): ExerciseAlternative[] {
  return (EXERCISE_ALTERNATIVES[baseId] ?? []).filter((a) => !usedIds.includes(a.id));
}

/** Aplica as trocas que a pessoa pediu para lembrar. */
export function applySavedSwaps(exercises: ExerciseTemplate[], swaps: Record<string, string>): ExerciseTemplate[] {
  const used = exercises.map((e) => e.id);
  return exercises.map((ex) => {
    const choice = alternativesFor(ex.id, used).find((a) => a.id === swaps[ex.id]);
    if (!choice) return ex;
    used.push(choice.id);
    return applyAlternative(ex, choice);
  });
}

const JUMPS = new Set(['broad_jump_tecnico', 'box_jump', 'salto_vertical', 'salto_unilateral_estab', 'skater_jump_reativo', 'drop_jump_baixo', 'frenagem_corrida']);
const BODYWEIGHT = new Set(['abdominal_prf', 'abdominal_ritmo', 'flexao_inclinada']);

type Loggable = { exerciseId: string; isTimed: boolean; lowerIsBetter?: boolean };

/** Repetições na reserva só fazem sentido em séries de força contadas em repetições. */
export function asksEffort(ex: Loggable): boolean {
  return !ex.isTimed && !ex.lowerIsBetter && !JUMPS.has(ex.exerciseId) && ex.exerciseId !== 'abdominal_ritmo';
}

export function usesLoad(ex: Loggable): boolean {
  if (ex.exerciseId === 'caminhada_fazendeiro') return true;
  return !ex.isTimed && !ex.lowerIsBetter && !JUMPS.has(ex.exerciseId) && !BODYWEIGHT.has(ex.exerciseId);
}
