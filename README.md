# QG da PRF • TAF (App Android + Google AI Studio)

Aplicativo de preparação física para o **TAF da Polícia Rodoviária Federal (PRF)**, construído em **React + Vite + TypeScript + Tailwind CSS + Capacitor Android** para permitir edição visual ao vivo no **Google AI Studio**, geração automática de **APK Android** no GitHub Actions e sincronização em tempo real com o site **QG da PRF** (`blk002/qgdaPRFWILSON`) via **Supabase**.

---

## Como editar o visual no Google AI Studio
1. Conecte este repositório no **Google AI Studio Build** (via GitHub).
2. Edite livremente qualquer tela em `src/screens/` ou componente em `src/components/`.
3. Faça o commit/push das alterações para a branch **`main`**.

---

## Como gerar o APK automaticamente no GitHub
A cada push na branch `main`, o workflow `.github/workflows/build-apk.yml` compila o frontend e gera o arquivo `app-debug.apk`:

1. No repositório do GitHub, vá em **Settings → Secrets and variables → Actions → New repository secret** e adicione:
   - `VITE_SUPABASE_URL` — mesma URL do Supabase usada no site do QG da PRF
   - `VITE_SUPABASE_ANON_KEY` — mesma Anon Key usada no site do QG da PRF
2. Após qualquer alteração enviada para `main`, abra a aba **Actions** → último workflow **Build Android APK** → baixe o artifact **`qg-prf-taf-apk`**.

O workflow roda `npm test` antes de gerar o APK.

### Assinatura fixa (opcional, recomendada)
Sem uma chave fixa, cada APK sai com uma assinatura diferente e o Android exige desinstalar o anterior. Para evitar isso, crie uma keystore e cadastre os secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`. Guarde uma cópia da keystore fora do GitHub.

---

## Regras do TAF usadas no app
Edital PRF nº 1/2021: mínimo de 2,0 em cada prova e 15 pontos no total (média 3,0). Se sair um edital novo, ajuste `src/domain/prfTafScoring.ts`.

---

## Fichas de força
As fichas de barra, abdominal, impulsão e shuttle seguem os estudos listados em `src/domain/trainingEvidence.ts`, com link do PubMed e limites de cada um. Na aba **Treinos**, abra **Por que esta ficha é assim** para ler. O ajuste por nível fica em `src/domain/strengthCoach.ts`.

- **Esforço e dor:** ao fim de cada exercício o app pergunta quantas repetições sobraram e usa a resposta na próxima meta. Dor e esforço ficam só no aparelho (e no backup exportado); não vão para o Supabase.
- **Trocas:** equivalentes por falta de equipamento em `src/domain/exerciseSwaps.ts`.
- **Simulado na agenda:** entra na semana leve do ciclo, no último dia de corrida, com folga no dia seguinte. A corrida desse dia passa para a próxima data.
- **Previsão para a prova:** `src/domain/examForecast.ts`. Precisa de 3 simulados em pelo menos 28 dias e nunca projeta além do período observado.

---

## Sincronização com o QG da PRF (Supabase)
- O app usa as mesmas RPCs seguras (`get_taf_sync_payload` e `sync_taf_payload` em `supabase/taf_sync_rpc.sql`) já instaladas no Supabase do QG.
- Os treinos planejados e concluídos (corrida Jack Daniels + força estilo Lyfta) são sincronizados automaticamente na aba **Rotina de Vida** do site e os simulados aparecem na aba **Treino TAF**.
