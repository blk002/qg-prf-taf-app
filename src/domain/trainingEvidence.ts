/**
 * Base científica das fichas. Cada estudo foi conferido no PubMed em 26/12/2026.
 * `limit` diz até onde o resultado vale para quem treina para o TAF.
 */
export interface Study {
  pmid: string;
  ref: string;
  finding: string;
  limit?: string;
}

export interface TemplateEvidence {
  summary: string;
  choices: { what: string; studies: string[] }[];
  gaps: string;
}

export const STUDIES: Record<string, Study> = {
  antebraco: {
    pmid: '41441417',
    ref: 'Sepehri Rahnama e col., 2025 (ensaio randomizado)',
    finding:
      'Barra 2 vezes por semana por 8 semanas. Com treino de antebraço, a média foi de 4 para 12,9 repetições; com core, de 2,7 para 6,5; sem os dois, de 4,3 para 7.',
    limit: 'Só 30 homens sedentários. Quem já treina deve ganhar menos.',
  },
  puxada: {
    pmid: '39716392',
    ref: 'Li e col., 2025 (ensaio randomizado)',
    finding: 'Oito semanas de puxada frontal aumentaram as repetições na barra fixa.',
    limit: '34 universitários homens, sem grupo que não treinasse.',
  },
  militarBarra: {
    pmid: '32371120',
    ref: 'Kilen e col., 2020 (ensaio randomizado, 290 militares)',
    finding: 'Com o mesmo volume semanal, treinos curtos e frequentes ou longos e raros aumentaram a barra de forma parecida.',
    limit: 'O treino misturava força e resistência, e o salto horizontal não melhorou.',
  },
  frequencia: {
    pmid: '29470825',
    ref: 'Grgic e col., 2018 (meta-análise, 22 estudos)',
    finding: 'Treinar mais vezes por semana aumenta a força, principalmente na parte de cima do corpo, porque permite somar mais volume.',
  },
  volume: {
    pmid: '41343037',
    ref: 'Pelland e col., 2026 (meta-regressão, 67 estudos)',
    finding: 'Mais séries e mais dias por semana aumentam a força, com ganho cada vez menor a cada série extra.',
  },
  falha: {
    pmid: '33497853',
    ref: 'Grgic e col., 2022 (meta-análise, 15 estudos)',
    finding: 'Não é preciso treinar até a falha para ganhar força.',
  },
  reserva: {
    pmid: '38970765',
    ref: 'Robinson e col., 2024 (meta-regressão)',
    finding: 'O ganho de força foi parecido com muitas ou poucas repetições na reserva.',
    limit: 'Análise exploratória.',
  },
  descanso: {
    pmid: '28933024',
    ref: 'Grgic e col., 2018 (revisão sistemática, 23 estudos)',
    finding: 'Para força, 1 a 2 minutos bastam para iniciantes; quem já treina se beneficia de mais de 2 minutos.',
  },
  progressao: {
    pmid: '38286426',
    ref: 'Chaves e col., 2024 (ensaio com 39 pessoas)',
    finding: 'Subir a carga ou subir as repetições deu o mesmo ganho de força.',
    limit: 'Iniciantes, em cadeira extensora.',
  },
  isometria: {
    pmid: '30580468',
    ref: 'Oranchuk e col., 2019 (revisão sistemática, 26 estudos)',
    finding: 'A isometria aumenta a força, e a feita com o músculo alongado passa mais para o movimento completo.',
    limit: 'Nenhum dos estudos citados aqui testou a prova feminina da PRF.',
  },
  excentrico: {
    pmid: '18981046',
    ref: 'Roig e col., 2009 (meta-análise, 20 ensaios)',
    finding: 'A descida lenta e pesada aumenta a força, mas o ganho aparece mais na própria descida. Por isso ela complementa a barra assistida.',
  },
  abdominal: {
    pmid: '19812508',
    ref: 'Childs e col., 2009 (ensaio randomizado, 2.616 militares)',
    finding:
      'Doze semanas de abdominal tradicional ou de core melhoraram igualmente o teste de abdominal. A aprovação subiu 5,6% com core e 3,9% com o tradicional.',
    limit: 'Treinavam 4 vezes por semana e o teste do Exército americano dura 2 minutos.',
  },
  saltoHorizontal: {
    pmid: '32897526',
    ref: 'Moran e col., 2021 (meta-análise)',
    finding:
      'Saltar para a frente melhora mais o salto horizontal do que saltar para cima. O melhor resultado veio com mais de 7 semanas, mais de 12 sessões e saltos com uma e com duas pernas.',
  },
  direcaoSalto: {
    pmid: '36889323',
    ref: 'Aztarain-Cardiel e col., 2023 (ensaio randomizado, 40 atletas)',
    finding: 'Com o mesmo número de saltos, combinar vertical e horizontal melhorou mais capacidades do que treinar um só.',
    limit: 'Jogadores de basquete.',
  },
  focoExterno: {
    pmid: '20543731',
    ref: 'Porter e col., 2010 (experimento, 120 pessoas)',
    finding: 'Quem pensou em saltar o mais longe possível da linha saltou 187 cm; quem pensou em esticar os joelhos, 177 cm.',
  },
  aquecimento: {
    pmid: '26642915',
    ref: 'Behm e col., 2016 (revisão sistemática)',
    finding: 'Alongar parado por 60 segundos ou mais, logo antes, piorou o desempenho em 4,6%; o alongamento dinâmico melhorou em 1,3%.',
  },
  concorrente: {
    pmid: '34757594',
    ref: 'Schumann e col., 2022 (meta-análise, 43 estudos)',
    finding: 'Correr não atrapalha o ganho de força máxima, mas reduz um pouco o de explosão, sobretudo na mesma sessão. Separe por pelo menos 3 horas.',
  },
  jovensCombinado: {
    pmid: '37897637',
    ref: 'Oliver e col., 2024 (meta-análise, 34 estudos)',
    finding: 'Força, saltos ou os dois juntos melhoraram salto, aceleração e mudança de direção.',
    limit: 'Jogadores de futebol jovens e homens.',
  },
  codEspecifico: {
    pmid: '31858292',
    ref: 'Falch e col., 2019 (meta-análise, 74 estudos)',
    finding: 'Mudar de direção é uma habilidade específica: o treino deve repetir o número de giros e o ângulo da prova.',
    limit: 'Nenhuma forma de treino se mostrou a melhor para todos.',
  },
  codPliometria: {
    pmid: '27139591',
    ref: 'Asadi e col., 2016 (meta-análise, 24 estudos)',
    finding: 'Saltos variados, por cerca de 7 semanas e com 72 h de intervalo, melhoraram a mudança de direção.',
    limit: 'A dose sugerida é de 2 sessões semanais com 100 saltos. A ficha usa menos, porque você também corre 3 vezes por semana.',
  },
  frenagem: {
    pmid: '38762890',
    ref: 'Negra e col., 2024 (ensaio randomizado, 39 atletas)',
    finding: 'Oito semanas de treino de frenagem melhoraram a mudança de direção e o salto.',
    limit: 'Adolescentes jogadores de handebol.',
  },
  adutor: {
    pmid: '29891614',
    ref: 'Harøy e col., 2019 (ensaio randomizado, 35 times)',
    finding: 'O exercício Copenhagen reduziu em 41% o risco de problemas na virilha.',
    limit: 'Jogadores de futebol homens, 3 vezes por semana na pré-temporada.',
  },
  parada: {
    pmid: '38274324',
    ref: 'Coleman e col., 2024 (ensaio randomizado, 39 pessoas)',
    finding: 'Parar por uma semana no meio de 9 semanas de treino diminuiu o ganho de força. Por isso a semana leve corta séries, mas não o treino.',
    limit: 'Mediu força de pernas.',
  },
  semanaLeve: {
    pmid: '41730991',
    ref: 'Pancar e col., 2026 (ensaio com 19 homens)',
    finding: 'Reduzir séries e dias nas semanas 4 e 8 não prejudicou o ganho de músculo nem de resistência de força.',
    limit: 'Iniciantes, em exercícios isolados.',
  },
  corredorForca: {
    pmid: '38627351',
    ref: 'Llanos-Lagos e col., 2024 (meta-análise com corredores)',
    finding: 'Força com carga alta melhorou o desempenho na corrida. O efeito foi maior quando combinada com outro método, como saltos.',
    limit: 'Certeza da evidência de muito baixa a moderada. O VO2máx não mudou.',
  },
  soleo: {
    pmid: '33499791',
    ref: 'Bohm e col., 2021 (estudo controlado, 23 pessoas)',
    finding: 'Quatorze semanas de treino forte de panturrilha reduziram em 4% o gasto de energia ao correr.',
    limit: 'Poucas pessoas, e o protocolo não é igual ao da ficha.',
  },
  quadrilCore: {
    pmid: '38724071',
    ref: 'Leppänen e col., 2024 (ensaio randomizado, 325 corredores iniciantes)',
    finding: 'Exercícios de quadril e core reduziram em 34% o risco de lesão nas pernas em 24 semanas. O grupo de tornozelo e pé não teve esse ganho.',
    limit: 'Feito antes das corridas e com fisioterapeuta; a maioria eram mulheres.',
  },
  recuperacaoFalha: {
    pmid: '28965198',
    ref: 'Morán-Navarro e col., 2017 (10 homens treinados)',
    finding: 'Treinar até a falha atrasa a recuperação em 24 a 48 horas. Sem falhar, ela é mais rápida.',
    limit: 'Mediu supino e agachamento, não barra fixa.',
  },
  diasSeguidos: {
    pmid: '29967584',
    ref: 'Yang e col., 2018 (ensaio randomizado, 30 homens)',
    finding: 'Três treinos em dias seguidos ou com 48 a 72 horas de intervalo deram o mesmo ganho de força em 12 semanas, inclusive na puxada.',
    limit: 'Ou seja, separar os dias de barra é uma escolha de segurança e qualidade, não uma exigência provada.',
  },
  pernasCorrida: {
    pmid: '28702901',
    ref: 'Doma e col., 2017 (revisão)',
    finding: 'Um treino de força pode piorar a corrida por horas ou até dias, quando a recuperação é curta.',
  },
  forcaAlternada: {
    pmid: '26241612',
    ref: 'Doma e Deakin, 2015 (24 pessoas)',
    finding: 'Força em dias alternados com corrida todos os dias deixou as pernas mais fracas e piorou a corrida em esforço máximo ao longo de 6 dias.',
  },
  intervaloForcaCorrida: {
    pmid: '25546450',
    ref: 'Robineau e col., 2016 (ensaio randomizado, 58 jogadores de rúgbi)',
    finding: 'Separar força e corrida por 24 horas deu mais ganho de VO2 do que fazer juntas ou com 6 horas de intervalo.',
  },
  depoisDoTiro: {
    pmid: '35721873',
    ref: 'Riazati e col., 2022 (20 corredores)',
    finding: 'Vinte e quatro horas depois de 6 tiros de 800 m, a maioria já tinha se recuperado, mas uma parte ainda estava com a força reduzida.',
  },
  saltosSeguidos: {
    pmid: '24149761',
    ref: 'Ramírez-Campillo e col., 2015 (ensaio randomizado, 166 jovens)',
    finding: 'Duas sessões de saltos por semana, em dias seguidos ou não, melhoraram igual o salto e a agilidade.',
    limit: 'Jogadores de futebol de 10 a 17 anos.',
  },
  manutencao: {
    pmid: '33629972',
    ref: 'Spiering e col., 2021 (revisão narrativa)',
    finding: 'Dá para manter a força com muito menos treino, desde que a intensidade continue alta.',
  },
};

const CICLO = {
  what: 'Volume sobe por 3 semanas e cai na 4ª, sem parar de treinar',
  studies: ['volume', 'parada', 'semanaLeve', 'progressao'],
};

export const TEMPLATE_EVIDENCE: Record<string, TemplateEvidence> = {
  forca_barra_core: {
    summary:
      'Muitas séries de barra sem chegar à falha, puxada para somar volume e pegada, que pode ser o ponto fraco de quem ainda faz poucas barras.',
    choices: [
      { what: 'Barra 2 vezes por semana', studies: ['frequencia', 'militarBarra'] },
      { what: 'Séries com cerca de 70% do seu máximo, sem falhar', studies: ['falha', 'reserva'] },
      { what: 'Puxada frontal além da barra', studies: ['puxada'] },
      { what: 'Treino de antebraço e pegada', studies: ['antebraco'] },
      { what: 'Elástico e descida lenta para quem ainda não faz barra', studies: ['antebraco', 'excentrico'] },
      { what: 'Isometria e barra assistida para a prova feminina', studies: ['isometria'] },
      { what: 'Descanso de 2 min 30 s na barra', studies: ['descanso'] },
      { what: 'Menos séries para quem já passou do ponto máximo', studies: ['manutencao'] },
      CICLO,
    ],
    gaps: 'As porcentagens exatas da barra, a flexão de braço e os poucos saltos no início são escolhas de treinamento, sem estudo que as teste neste formato.',
  },
  forca_barra_volume: {
    summary: 'Segundo dia de barra, mais leve, com abdominal no ritmo da prova, core e antebraço.',
    choices: [
      { what: 'Segundo dia de barra para somar volume', studies: ['frequencia', 'volume'] },
      { what: 'Abdominal da prova junto com core', studies: ['abdominal'] },
      { what: 'Rosca de punho e caminhada com carga', studies: ['antebraco'] },
      { what: 'Séries longe da falha', studies: ['reserva'] },
    ],
    gaps: 'Os estudos consultados não comparam séries de 30 segundos com outras formas de treinar o abdominal de 1 minuto. O ritmo vem da lógica de treinar parecido com a prova.',
  },
  fort_corrida: {
    summary: 'Poucos exercícios, com carga alta e longe da falha, mais uma dose de saltos. Quadril e core entram para prevenir lesão.',
    choices: [
      { what: 'Agachamento e terra pesados, com saltos', studies: ['corredorForca'] },
      { what: 'Panturrilha com carga alta', studies: ['soleo'] },
      { what: 'Step-down e prancha lateral', studies: ['quadrilCore'] },
      { what: 'Parar com 2 repetições na reserva', studies: ['falha', 'recuperacaoFalha'] },
      { what: 'Longe da próxima corrida forte', studies: ['pernasCorrida'] },
    ],
    gaps: 'A elevação de tibial saiu porque uma revisão antiga não achou método que prevenisse canelite com segurança, e nenhum estudo consultado testou esse exercício. Se você sente dor na canela, procure um profissional.',
  },
  esp_impulsao: {
    summary: 'O próprio salto da prova vem primeiro, com você descansado, somado a saltos em uma perna, salto vertical e agachamento.',
    choices: [
      { what: 'Prioridade para saltos para a frente, com uma e duas pernas', studies: ['saltoHorizontal'] },
      { what: 'Uma dose de salto vertical', studies: ['direcaoSalto'] },
      { what: 'Mirar um ponto à frente em vez de pensar nas pernas', studies: ['focoExterno'] },
      { what: 'Agachamento junto com os saltos', studies: ['jovensCombinado'] },
      { what: 'Longe dos tiros de corrida', studies: ['concorrente'] },
      { what: 'Aquecimento em movimento, sem alongar parado', studies: ['aquecimento'] },
    ],
    gaps: 'Os estudos são quase todos com atletas. A dose de saltos aqui é menor que a deles, para caber com as 3 corridas da semana.',
  },
  esp_shuttle: {
    summary: 'Você treina o próprio shuttle com blocos e completa com arrancada, frenagem e saltos variados.',
    choices: [
      { what: 'Repetir o teste completo, com os giros da prova', studies: ['codEspecifico'] },
      { what: 'Treinar a frenagem', studies: ['frenagem'] },
      { what: 'Saltos em mais de uma direção', studies: ['codPliometria', 'jovensCombinado'] },
      { what: 'Copenhagen para proteger a virilha', studies: ['adutor'] },
      { what: 'Longe dos tiros de corrida', studies: ['concorrente'] },
    ],
    gaps: 'Nenhum estudo consultado usou o shuttle run de 9,14 m com blocos. A escolha vem de testes parecidos de mudança de direção.',
  },
};

export const SCHEDULE_EVIDENCE: TemplateEvidence = {
  summary:
    'A agenda nunca marca barra em dois dias seguidos, deixa pelo menos 48 h entre o treino de pernas e a próxima corrida forte e guarda um dia de folga. Ela usa o que você registrou: se treinar fora do dia, o resto da semana se ajusta.',
  choices: [
    { what: 'Um dia livre entre os treinos de barra', studies: ['recuperacaoFalha', 'diasSeguidos'] },
    { what: 'Barra 2 vezes por semana', studies: ['frequencia', 'militarBarra'] },
    { what: 'Pernas a 48 h ou mais da próxima corrida forte', studies: ['pernasCorrida', 'forcaAlternada'] },
    { what: 'Pernas longe do tiro do dia anterior, quando dá', studies: ['depoisDoTiro'] },
    { what: 'Força e corrida em dias diferentes', studies: ['intervaloForcaCorrida', 'concorrente'] },
    { what: 'Poucos saltos em mais de um dia da semana', studies: ['saltosSeguidos'] },
  ],
  gaps: 'Nenhum estudo consultado testou esta semana inteira, com 3 corridas e 3 treinos de força para o TAF. As 48 horas são uma margem prudente, não um número exato.',
};

export function studyUrl(study: Study): string {
  return `https://pubmed.ncbi.nlm.nih.gov/${study.pmid}/`;
}
