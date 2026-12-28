import type { WorkoutTemplate } from './types';

export const ABDOMINAL_PRF_CUE =
  'Mãos nos ombros opostos, joelhos a 90° e pés presos; cotovelos tocam os joelhos e as escápulas voltam ao solo.';

export function defaultPrfTemplates(): WorkoutTemplate[] {
  return [
    {
      id: 'forca_barra_core',
      title: 'Barra Fixa: Força (Dia A)',
      category: 'Força TAF',
      targetTest: 'Barra Fixa',
      subtitle: 'Dia principal de barra, com puxada, pegada, abdominal da prova e poucos saltos para manter a técnica.',
      recommendedScheduleHint: 'Pare as séries com 2 repetições na reserva. Deixe pelo menos 48 h até o Dia B.',
      warmup: '6 min: polichinelos, círculos de ombro, 2×10 escápulas na barra, 1 série fácil de puxada e 3 saltos leves.',
      exercises: [
        {
          id: 'broad_jump_tecnico',
          name: 'Broad Jump (Salto Horizontal Parado)',
          sets: 3,
          targetRepsOrTime: '3 reps',
          restSeconds: 60,
          isTimed: false,
          cue: 'Mire um ponto além da sua marca e salte para passar dele. Caia firme, sem apoiar as mãos atrás.',
        },
        {
          id: 'barra_pronada',
          name: 'Barra Fixa Pronada',
          sets: 5,
          targetRepsOrTime: 'Pare com 2 reps na reserva',
          restSeconds: 150,
          isTimed: false,
          cue: 'Queixo ultrapassando a barra sem balanço; extensão total dos cotovelos embaixo.',
        },
        {
          id: 'puxada_alta_isometria',
          name: 'Puxada Frontal',
          sets: 3,
          targetRepsOrTime: '6–10 reps',
          restSeconds: 120,
          isTimed: false,
          cue: 'Escápulas para baixo antes de dobrar os cotovelos. Carga que deixe 2 reps na reserva.',
        },
        {
          id: 'remada_curvada',
          name: 'Remada Curvada / Australiana',
          sets: 2,
          targetRepsOrTime: '8–12 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'Tronco firme; puxe em direção ao umbigo sem usar impulso lombar.',
        },
        {
          id: 'flexao_bracos',
          name: 'Flexão de Braço',
          sets: 2,
          targetRepsOrTime: '8–15 reps',
          restSeconds: 75,
          isTimed: false,
          cue: 'Corpo reto da cabeça aos pés; peito perto do chão. Apoie os joelhos se precisar.',
        },
        {
          id: 'abdominal_prf',
          name: 'Abdominal da Prova PRF',
          sets: 3,
          targetRepsOrTime: '15–25 reps',
          restSeconds: 75,
          isTimed: false,
          cue: ABDOMINAL_PRF_CUE,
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
      ],
    },
    {
      id: 'forca_barra_volume',
      title: 'Barra: Volume & Ritmo (Dia B)',
      category: 'Força TAF',
      targetTest: 'Barra Fixa',
      subtitle: 'Segundo estímulo da semana: barra fácil e bem-feita, abdominal em ritmo de prova, antebraço e core.',
      recommendedScheduleHint: 'Treino mais leve. Termine com a sensação de que dava para fazer mais.',
      warmup: '5 min: círculos de ombro, 2×10 escápulas na barra, 10 abdominais lentos e 3 saltos leves.',
      exercises: [
        {
          id: 'broad_jump_tecnico',
          name: 'Broad Jump (Salto Horizontal Parado)',
          sets: 3,
          targetRepsOrTime: '2 reps',
          restSeconds: 60,
          isTimed: false,
          cue: 'Mire um ponto além da sua marca e salte para passar dele. Caia firme, sem apoiar as mãos atrás.',
        },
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
          id: 'abdominal_ritmo',
          name: 'Abdominal da Prova em Ritmo (30s)',
          sets: 4,
          targetRepsOrTime: 'Ritmo de prova por 30s',
          restSeconds: 75,
          isTimed: false,
          cue: 'Mesmo movimento da prova. Mantenha o ritmo que você quer sustentar por 1 minuto.',
        },
        {
          id: 'rosca_punho',
          name: 'Rosca de Punho e Inversa',
          sets: 2,
          targetRepsOrTime: '10–12 reps / lado',
          restSeconds: 60,
          isTimed: false,
          cue: 'Faça as reps com a palma para cima e repita com a palma para baixo. Isso é uma série.',
        },
        {
          id: 'caminhada_fazendeiro',
          name: 'Caminhada do Fazendeiro',
          sets: 2,
          targetRepsOrTime: '30–40s',
          restSeconds: 60,
          isTimed: true,
          cue: 'Halteres pesados ao lado do corpo, ombros baixos e passos curtos.',
        },
        {
          id: 'prancha_lateral',
          name: 'Prancha Lateral',
          sets: 2,
          targetRepsOrTime: '20–40s / lado',
          restSeconds: 45,
          isTimed: true,
          cue: 'Ombro, quadril e tornozelo em linha; não deixe o quadril cair.',
        },
        {
          id: 'pallof_press',
          name: 'Prancha Anti-Rotação / Pallof',
          sets: 2,
          targetRepsOrTime: '20–30s / lado',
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
      subtitle: 'Força pesada de pernas e panturrilha, poucos saltos e quadril e core para se machucar menos.',
      recommendedScheduleHint: 'Pelo menos 48 h antes da próxima corrida forte. Pare as séries com 2 repetições na reserva.',
      warmup: '8 min: 3 min de caminhada rápida ou trote, 10 agachamentos, 10 avanços, 3 saltos leves e 1 série leve de agachamento.',
      exercises: [
        {
          id: 'broad_jump_tecnico',
          name: 'Broad Jump (Salto Horizontal Parado)',
          sets: 3,
          targetRepsOrTime: '3 reps',
          restSeconds: 60,
          isTimed: false,
          cue: 'Mire um ponto além da sua marca e salte para passar dele. Caia firme, sem apoiar as mãos atrás.',
        },
        {
          id: 'agachamento_forca',
          name: 'Agachamento (Barra ou Halteres)',
          sets: 3,
          targetRepsOrTime: '4–6 reps',
          restSeconds: 150,
          isTimed: false,
          cue: 'Carga pesada para você, com 2 reps na reserva. Desça controlado e suba o mais rápido que conseguir.',
        },
        {
          id: 'terra_romeno',
          name: 'Terra Romeno (Posterior de Coxa)',
          sets: 3,
          targetRepsOrTime: '6–8 reps',
          restSeconds: 120,
          isTimed: false,
          cue: 'Quadril para trás, coluna reta e carga rente às pernas até sentir alongar atrás da coxa.',
        },
        {
          id: 'soleo_sentado',
          name: 'Elevação de Sóleo (Joelho Flexionado)',
          sets: 3,
          targetRepsOrTime: '8–10 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'Carga alta, descida em 3 segundos e pausa embaixo. Segure 2 segundos no alto.',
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
          id: 'prancha_lateral',
          name: 'Prancha Lateral',
          sets: 2,
          targetRepsOrTime: '20–40s / lado',
          restSeconds: 45,
          isTimed: true,
          cue: 'Ombro, quadril e tornozelo em linha; não deixe o quadril cair.',
        },
        {
          id: 'abdominal_prf',
          name: 'Abdominal da Prova PRF',
          sets: 2,
          targetRepsOrTime: '15–25 reps',
          restSeconds: 60,
          isTimed: false,
          cue: ABDOMINAL_PRF_CUE,
        },
      ],
    },
    {
      id: 'esp_impulsao',
      title: 'Específico Impulsão Horizontal',
      category: 'Potência & Pliometria',
      targetTest: 'Impulsão',
      subtitle: 'Saltos para a frente com uma e duas pernas, salto vertical, força de pernas e uma dose de shuttle.',
      recommendedScheduleHint: 'Faça descansado e com pelo menos 48 h até os tiros. Pare se a distância do salto cair.',
      warmup: '8 min: corrida leve, 10 agachamentos, balanço de pernas, 2×5 saltos baixos e 3 saltos horizontais a 60, 75 e 90%. Sem alongamento parado longo antes de saltar.',
      exercises: [
        {
          id: 'broad_jump_tecnico',
          name: 'Broad Jump (Salto Horizontal Parado)',
          sets: 5,
          targetRepsOrTime: '3 reps',
          restSeconds: 120,
          isTimed: false,
          cue: 'Mire um ponto além da sua marca e salte para passar dele. Caia firme, sem apoiar as mãos atrás.',
        },
        {
          id: 'salto_unilateral_estab',
          name: 'Salto Unilateral + Congelamento (2s)',
          sets: 3,
          targetRepsOrTime: '3 reps / perna',
          restSeconds: 90,
          isTimed: false,
          cue: 'Salte à frente com uma perna, caia na mesma e segure 2s sem torcer o joelho.',
        },
        {
          id: 'box_jump',
          name: 'Box Jump / Salto na Caixa',
          sets: 3,
          targetRepsOrTime: '3 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'Aterrissagem silenciosa em base atlética; desça caminhando (não salte de volta).',
        },
        {
          id: 'drill_troca_bloco',
          name: 'Shuttle Completo com Troca do Bloco',
          sets: 2,
          targetRepsOrTime: '1 passagem no menor tempo',
          restSeconds: 120,
          isTimed: true,
          lowerIsBetter: true,
          cue: 'Quadril baixo antes da linha; coloque o bloco no chão, nunca jogue.',
        },
        {
          id: 'agachamento_forca',
          name: 'Agachamento (Barra ou Halteres)',
          sets: 3,
          targetRepsOrTime: '5–6 reps',
          restSeconds: 120,
          isTimed: false,
          cue: 'Desça controlado e suba o mais rápido que conseguir. Deixe 2 reps na reserva.',
        },
        {
          id: 'abdominal_prf',
          name: 'Abdominal da Prova PRF',
          sets: 2,
          targetRepsOrTime: '15–25 reps',
          restSeconds: 60,
          isTimed: false,
          cue: ABDOMINAL_PRF_CUE,
        },
      ],
    },
    {
      id: 'esp_shuttle',
      title: 'Específico Shuttle Run (9,14 m)',
      category: 'Agilidade & Mudança de Direção',
      targetTest: 'Shuttle Run',
      subtitle: 'O próprio teste com blocos, arrancada, frenagem e saltos em mais de uma direção.',
      recommendedScheduleHint: 'Tênis aderente, chão seco e pelo menos 48 h até os tiros. Pare se o tempo piorar.',
      warmup: '8 min: corrida leve, deslocamento lateral, 10 avanços e 3 arrancadas progressivas (60, 70 e 80%) com frenagem suave.',
      exercises: [
        {
          id: 'drill_troca_bloco',
          name: 'Shuttle Completo com Troca do Bloco',
          sets: 4,
          targetRepsOrTime: '1 passagem no menor tempo',
          restSeconds: 150,
          isTimed: true,
          lowerIsBetter: true,
          cue: 'Pé paralelo à linha, sem pisar nela; coloque o bloco no chão, nunca jogue.',
        },
        {
          id: 'arrancada_10m',
          name: 'Arrancada Curta (10 m)',
          sets: 3,
          targetRepsOrTime: '10 m no menor tempo',
          restSeconds: 90,
          isTimed: true,
          lowerIsBetter: true,
          cue: 'Tronco inclinado nos 3 primeiros passos; empurre o chão para trás.',
        },
        {
          id: 'frenagem_corrida',
          name: 'Arrancada + Frenagem (9 m)',
          sets: 3,
          targetRepsOrTime: '2 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'Acelere por 9 m e pare em até 3 passos curtos, com o quadril baixo e o joelho alinhado.',
        },
        {
          id: 'broad_jump_tecnico',
          name: 'Broad Jump (Salto Horizontal Parado)',
          sets: 3,
          targetRepsOrTime: '3 reps',
          restSeconds: 90,
          isTimed: false,
          cue: 'Mire um ponto além da sua marca e salte para passar dele. Caia firme, sem apoiar as mãos atrás.',
        },
        {
          id: 'skater_jump_reativo',
          name: 'Skater Jump Lateral',
          sets: 2,
          targetRepsOrTime: '5 reps / lado',
          restSeconds: 60,
          isTimed: false,
          cue: 'Empurre com a borda interna do pé de apoio e amorteça com o quadril.',
        },
        {
          id: 'copenhagen_tornozelo',
          name: 'Adutor Copenhagen',
          sets: 2,
          targetRepsOrTime: '15–25s / lado',
          restSeconds: 45,
          isTimed: true,
          cue: 'Protege a virilha nas frenagens. Comece com o joelho apoiado no banco.',
        },
        {
          id: 'abdominal_prf',
          name: 'Abdominal da Prova PRF',
          sets: 2,
          targetRepsOrTime: '15–25 reps',
          restSeconds: 60,
          isTimed: false,
          cue: ABDOMINAL_PRF_CUE,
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

/** Fichas da revisão de 25/12/2026, anteriores à reforma baseada em estudos. */
const V2_SIGNATURES: Record<string, string> = {
  forca_barra_core:
    'barra_pronada:Barra Fixa Pronada:4:Deixe 2 reps na reserva:120|puxada_alta_isometria:Puxada Frontal:3:8–10 reps:90|remada_curvada:Remada Curvada / Australiana:2:8–10 reps:90|flexao_bracos:Flexão de Braço:3:8–15 reps:75|suspensao_pegada:Dead Hang (Resistência de Pegada):2:30–45s:60|abdominal_prf:Abdominal da Prova PRF:3:15–25 reps:60',
  forca_barra_volume:
    'barra_pronada:Barra Fixa Pronada:4:Metade do seu máximo:90|flexao_bracos:Flexão de Braço:2:8–15 reps:60|abdominal_ritmo:Abdominal da Prova em Ritmo (30s):4:Máx. em 30s:60|tibial_anterior:Tibialis Raise na Parede (Prevenção Canelite):2:15–20 reps:45|pallof_press:Prancha Anti-Rotação / Pallof:2:25–35s / lado:45',
  fort_corrida:
    'soleo_sentado:Elevação de Sóleo (Joelho Flexionado):3:12–15 reps:60|agachamento_bulgaro:Agachamento Búlgaro:3:8–10 reps / perna:90|terra_romeno:Terra Romeno (Posterior de Coxa):3:8–10 reps:90|gluteo_medio_stepdown:Step-Down Excêntrico / Ponte Unilateral:2:8–10 reps / lado:60|tibial_anterior:Tibialis Raise na Parede (Prevenção Canelite):2:15–20 reps:45',
  esp_impulsao:
    'broad_jump_tecnico:Broad Jump (Salto Horizontal Parado):4:3 reps:120|box_jump:Box Jump / Salto na Caixa:3:4 reps:90|salto_unilateral_estab:Salto Unilateral + Congelamento (2s):2:4–5 reps / perna:75|kettlebell_swing:Kettlebell Swing:3:10–12 reps:90',
  esp_shuttle:
    'arrancada_10m:Arrancada Curta (10 m):4:10 m no menor tempo:90|frenagem_excentrica:Afundo de Frenagem (Desaceleração):3:5–6 reps / perna:75|drill_troca_bloco:Shuttle Completo com Troca do Bloco:4:1 passagem no menor tempo:120|skater_jump_reativo:Skater Jump Lateral:2:6–8 reps / lado:60|copenhagen_tornozelo:Adutor Copenhagen:2:15–25s / lado:60',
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
        signature(mine) === V2_SIGNATURES[base.id] ||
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
