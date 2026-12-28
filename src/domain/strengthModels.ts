import type { WorkoutTemplate } from './types';

export const ABDOMINAL_PRF_CUE =
  'Mãos nos ombros opostos, joelhos a 90° e pés presos; cotovelos tocam os joelhos e as escápulas voltam ao solo.';

export function defaultPrfTemplates(): WorkoutTemplate[] {
  return [
    {
      id: 'forca_barra_core',
      title: 'Barra Fixa & Core (Dia A)',
      category: 'Força TAF',
      targetTest: 'Barra Fixa',
      subtitle: 'Dia principal de barra: força de puxada, empurrar, pegada e abdominal da prova.',
      recommendedScheduleHint: 'Longe dos dias de tiro. Não faça até a falha em todas as séries.',
      warmup: '5 min: círculos de ombro, 2×10 escápulas na barra, 2×8 remadas leves e 1 série fácil de barra.',
      exercises: [
        {
          id: 'barra_pronada',
          name: 'Barra Fixa Pronada',
          sets: 4,
          targetRepsOrTime: 'Deixe 2 reps na reserva',
          restSeconds: 120,
          isTimed: false,
          cue: 'Queixo ultrapassando a barra sem balanço; extensão total dos cotovelos embaixo.',
        },
        {
          id: 'puxada_alta_isometria',
          name: 'Puxada Frontal',
          sets: 3,
          targetRepsOrTime: '8–10 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'Escápulas para baixo e para trás antes de dobrar os cotovelos.',
        },
        {
          id: 'remada_curvada',
          name: 'Remada Curvada / Australiana',
          sets: 2,
          targetRepsOrTime: '8–10 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'Tronco firme; puxe em direção ao umbigo sem usar impulso lombar.',
        },
        {
          id: 'flexao_bracos',
          name: 'Flexão de Braço',
          sets: 3,
          targetRepsOrTime: '8–15 reps',
          restSeconds: 75,
          isTimed: false,
          cue: 'Corpo reto da cabeça aos pés; peito perto do chão. Apoie os joelhos se precisar.',
        },
        {
          id: 'suspensao_pegada',
          name: 'Dead Hang (Resistência de Pegada)',
          sets: 2,
          targetRepsOrTime: '30–45s',
          restSeconds: 60,
          isTimed: true,
          cue: 'Pegada pronada fechada com polegares envolvendo a barra; ombros ativos.',
        },
        {
          id: 'abdominal_prf',
          name: 'Abdominal da Prova PRF',
          sets: 3,
          targetRepsOrTime: '15–25 reps',
          restSeconds: 60,
          isTimed: false,
          cue: ABDOMINAL_PRF_CUE,
        },
      ],
    },
    {
      id: 'forca_barra_volume',
      title: 'Barra Técnica & Abdominal (Dia B)',
      category: 'Força TAF',
      targetTest: 'Barra Fixa',
      subtitle: 'Segundo dia de barra, mais leve, com abdominal em ritmo de prova e prevenção de canelite.',
      recommendedScheduleHint: 'Treino curto: pode ficar na véspera de corrida sem pesar nas pernas.',
      warmup: '5 min: círculos de ombro, 2×10 escápulas na barra e 10 abdominais lentos.',
      exercises: [
        {
          id: 'barra_pronada',
          name: 'Barra Fixa Pronada',
          sets: 4,
          targetRepsOrTime: 'Metade do seu máximo',
          restSeconds: 90,
          isTimed: false,
          cue: 'Repetições perfeitas e rápidas na subida; pare antes de perder a técnica.',
        },
        {
          id: 'flexao_bracos',
          name: 'Flexão de Braço',
          sets: 2,
          targetRepsOrTime: '8–15 reps',
          restSeconds: 60,
          isTimed: false,
          cue: 'Corpo reto da cabeça aos pés; peito perto do chão. Apoie os joelhos se precisar.',
        },
        {
          id: 'abdominal_ritmo',
          name: 'Abdominal da Prova em Ritmo (30s)',
          sets: 4,
          targetRepsOrTime: 'Máx. em 30s',
          restSeconds: 60,
          isTimed: false,
          cue: 'Mesmo movimento da prova. Mantenha o ritmo que você quer sustentar por 1 minuto.',
        },
        {
          id: 'tibial_anterior',
          name: 'Tibialis Raise na Parede (Prevenção Canelite)',
          sets: 2,
          targetRepsOrTime: '15–20 reps',
          restSeconds: 45,
          isTimed: false,
          cue: 'Calcanhares a 30 cm da parede; eleve a ponta dos pés ao máximo sem dobrar os joelhos.',
        },
        {
          id: 'pallof_press',
          name: 'Prancha Anti-Rotação / Pallof',
          sets: 2,
          targetRepsOrTime: '25–35s / lado',
          restSeconds: 45,
          isTimed: true,
          cue: 'Costelas travadas e glúteos contraídos; não deixe o tronco girar.',
        },
      ],
    },
    {
      id: 'fort_corrida',
      title: 'Fortalecimento para Corrida',
      category: 'Economia & Prevenção',
      targetTest: 'Corrida',
      subtitle: 'Sóleo, posterior de coxa, glúteo médio e força unilateral.',
      recommendedScheduleHint: 'Com pelo menos 48h até o próximo treino de tiros.',
      warmup: '6 min: 3 min de caminhada rápida, 10 agachamentos, 10 avanços e 10 elevações de panturrilha.',
      exercises: [
        {
          id: 'soleo_sentado',
          name: 'Elevação de Sóleo (Joelho Flexionado)',
          sets: 3,
          targetRepsOrTime: '12–15 reps',
          restSeconds: 60,
          isTimed: false,
          cue: 'Desça em 3 segundos e pause embaixo. Com o joelho dobrado, o sóleo assume mais o trabalho.',
        },
        {
          id: 'agachamento_bulgaro',
          name: 'Agachamento Búlgaro',
          sets: 3,
          targetRepsOrTime: '8–10 reps / perna',
          restSeconds: 90,
          isTimed: false,
          cue: 'Joelho alinhado ao 2º dedo do pé, sem cair para dentro.',
        },
        {
          id: 'terra_romeno',
          name: 'Terra Romeno (Posterior de Coxa)',
          sets: 3,
          targetRepsOrTime: '8–10 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'Quadril para trás, coluna reta e carga rente às pernas até sentir alongar atrás da coxa.',
        },
        {
          id: 'gluteo_medio_stepdown',
          name: 'Step-Down Excêntrico / Ponte Unilateral',
          sets: 2,
          targetRepsOrTime: '8–10 reps / lado',
          restSeconds: 60,
          isTimed: false,
          cue: 'Mantenha a pelve nivelada sem deixar o quadril oposto cair.',
        },
        {
          id: 'tibial_anterior',
          name: 'Tibialis Raise na Parede (Prevenção Canelite)',
          sets: 2,
          targetRepsOrTime: '15–20 reps',
          restSeconds: 45,
          isTimed: false,
          cue: 'Calcanhares a 30 cm da parede; eleve a ponta dos pés ao máximo sem dobrar os joelhos.',
        },
      ],
    },
    {
      id: 'esp_impulsao',
      title: 'Específico Impulsão Horizontal',
      category: 'Potência & Pliometria',
      targetTest: 'Impulsão',
      subtitle: 'Salto parado técnico, potência de quadril e aterrissagem segura.',
      recommendedScheduleHint: 'Descansado, antes de cansar as pernas, e com 48h até os tiros.',
      warmup: '8 min: corrida leve, 10 agachamentos, 2×5 saltos baixos e 3 saltos horizontais a 60%.',
      exercises: [
        {
          id: 'broad_jump_tecnico',
          name: 'Broad Jump (Salto Horizontal Parado)',
          sets: 4,
          targetRepsOrTime: '3 reps',
          restSeconds: 120,
          isTimed: false,
          cue: 'Balance os braços e estenda quadril, joelhos e tornozelos; caia firme sem recuar os pés.',
        },
        {
          id: 'box_jump',
          name: 'Box Jump / Salto na Caixa',
          sets: 3,
          targetRepsOrTime: '4 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'Aterrissagem silenciosa em base atlética; desça caminhando (não salte de volta).',
        },
        {
          id: 'salto_unilateral_estab',
          name: 'Salto Unilateral + Congelamento (2s)',
          sets: 2,
          targetRepsOrTime: '4–5 reps / perna',
          restSeconds: 75,
          isTimed: false,
          cue: 'Salte à frente e estabilize 2s em uma perna sem torcer o joelho.',
        },
        {
          id: 'kettlebell_swing',
          name: 'Kettlebell Swing',
          sets: 3,
          targetRepsOrTime: '10–12 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'A potência vem do estalo rápido do quadril, não dos ombros.',
        },
      ],
    },
    {
      id: 'esp_shuttle',
      title: 'Específico Shuttle Run (9,14 m)',
      category: 'Agilidade & Mudança de Direção',
      targetTest: 'Shuttle Run',
      subtitle: 'Arrancada, frenagem, giro baixo e pega limpa do bloco.',
      recommendedScheduleHint: 'Tênis aderente e chão seco, com 48h até os tiros. Priorize a qualidade.',
      warmup: '8 min: corrida leve, deslocamento lateral, 10 avanços e 3 arrancadas progressivas (60, 70 e 80%).',
      exercises: [
        {
          id: 'arrancada_10m',
          name: 'Arrancada Curta (10 m)',
          sets: 4,
          targetRepsOrTime: '10 m no menor tempo',
          restSeconds: 90,
          isTimed: true,
          lowerIsBetter: true,
          cue: 'Tronco inclinado nos 3 primeiros passos; empurre o chão para trás.',
        },
        {
          id: 'frenagem_excentrica',
          name: 'Afundo de Frenagem (Desaceleração)',
          sets: 3,
          targetRepsOrTime: '5–6 reps / perna',
          restSeconds: 75,
          isTimed: false,
          cue: 'Baixe o centro de gravidade para frear sem derrapar.',
        },
        {
          id: 'drill_troca_bloco',
          name: 'Shuttle Completo com Troca do Bloco',
          sets: 4,
          targetRepsOrTime: '1 passagem no menor tempo',
          restSeconds: 120,
          isTimed: true,
          lowerIsBetter: true,
          cue: 'Pé paralelo à linha, sem pisar nela; coloque o bloco no chão, nunca jogue.',
        },
        {
          id: 'skater_jump_reativo',
          name: 'Skater Jump Lateral',
          sets: 2,
          targetRepsOrTime: '6–8 reps / lado',
          restSeconds: 60,
          isTimed: false,
          cue: 'Empurre com a borda interna do pé de apoio e amorteça com o quadril.',
        },
        {
          id: 'copenhagen_tornozelo',
          name: 'Adutor Copenhagen',
          sets: 2,
          targetRepsOrTime: '15–25s / lado',
          restSeconds: 60,
          isTimed: true,
          cue: 'Adutores fortes ajudam nas frenagens. Comece com o joelho apoiado no banco.',
        },
      ],
    },
  ];
}

/** Exercícios contra o relógio, também para históricos salvos por versões antigas. */
const LOWER_IS_BETTER_IDS = new Set(['arrancada_10m', 'drill_troca_bloco']);

export function isLowerBetter(exercise: { id?: string; exerciseId?: string; lowerIsBetter?: boolean }): boolean {
  return Boolean(exercise.lowerIsBetter) || LOWER_IS_BETTER_IDS.has(exercise.id ?? exercise.exerciseId ?? '');
}

/** Fichas da primeira versão do app (exercício, séries, alvo e descanso), para reconhecer as nunca editadas. */
const V1_SIGNATURES: Record<string, string> = {
  forca_barra_core:
    'barra_pronada:Barra Fixa Pronada (ou Negativa):4:Máx. estritas (ou 5×5s descida):120|puxada_alta_isometria:Puxada Frontal / Sustentação na Barra:3:8–10 reps ou 25s segurando:90|remada_curvada:Remada Curvada / Australiana:3:8–10 reps:90|suspensao_pegada:Dead Hang (Resistência de Pegada):3:35–45s:60|abdominal_remador:Abdominal Remador Padrão PRF:4:15–20 reps rápidas:60',
  fort_corrida:
    'soleo_sentado:Elevação de Sóleo (Joelho Flexionado):4:12–15 reps (3s descida):60|tibial_anterior:Tibialis Raise na Parede (Prevenção Canelite):3:20 reps:45|agachamento_bulgaro:Agachamento Búlgaro:3:8–10 reps / perna:90|gluteo_medio_stepdown:Step-Down Excêntrico / Ponte Unilateral:3:10 reps / lado:60|pallof_press:Pallof Press / Prancha Anti-Rotação:3:35s / lado:45',
  esp_impulsao:
    'broad_jump_tecnico:Broad Jump (Salto Horizontal Parado):5:3 saltos máximos:120|box_jump:Box Jump / Salto na Caixa:4:4 reps explosivas:90|drop_jump_baixo:Drop Jump Baixo + Salto Horizontal:3:4 reps:120|kettlebell_swing:Kettlebell Swing / Salto com Extensão de Quadril:4:10 reps explosivas:90|salto_unilateral_estab:Salto Unilateral + Congelamento (2s):3:5 reps / perna:75',
  esp_shuttle:
    'arrancada_10m:Arrancada Curta (Saída Baixa 0–10 m):5:10 m máximos:90|frenagem_excentrica:Afundo Pliométrico de Frenagem (Deceleração):4:6 reps / perna:75|drill_troca_bloco:Drill Técnico de Giro Baixo + Troca do Bloco:4:4 passagens completas:120|skater_jump_reativo:Skater Jump Lateral Reativo:3:8 saltos / lado:60|copenhagen_tornozelo:Adutor Copenhagen + Equilíbrio de Tornozelo:3:25s / lado:60',
};

function signature(template: WorkoutTemplate): string {
  return template.exercises.map((e) => `${e.id}:${e.name}:${e.sets}:${e.targetRepsOrTime}:${e.restSeconds}`).join('|');
}

/**
 * Traz as fichas padrão para a versão atual. Fichas criadas ou editadas pelo usuário
 * ficam como estão; nelas só o abdominal remador deixa de se chamar "Padrão PRF".
 */
export function refreshTemplates(saved: WorkoutTemplate[], deletedIds: string[] = []): WorkoutTemplate[] {
  const deleted = new Set(deletedIds);
  const defaults = defaultPrfTemplates();
  const defaultIds = new Set(defaults.map((t) => t.id));
  const savedById = new Map(saved.map((t) => [t.id, t]));

  const result: WorkoutTemplate[] = [];
  for (const base of defaults) {
    const mine = savedById.get(base.id);
    if (!mine) {
      if (!deleted.has(base.id)) result.push(base);
      continue;
    }
    const untouched =
      !mine.customized &&
      (mine.updatedAt !== undefined ||
        signature(mine) === V1_SIGNATURES[base.id] ||
        signature(mine) === signature(base));
    result.push(untouched ? { ...base, updatedAt: mine.updatedAt } : { ...relabel(mine), customized: true });
  }
  for (const mine of saved) {
    if (!defaultIds.has(mine.id)) result.push({ ...relabel(mine), customized: true });
  }
  return result;
}

function relabel(template: WorkoutTemplate): WorkoutTemplate {
  return {
    ...template,
    exercises: template.exercises.map((e) => ({
      ...e,
      name: e.name === 'Abdominal Remador Padrão PRF' ? 'Abdominal Remador (auxiliar)' : e.name,
      lowerIsBetter: isLowerBetter(e) || undefined,
    })),
  };
}
