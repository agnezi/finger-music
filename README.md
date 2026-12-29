# Finger Music

Cordas no ar, tocadas com os dedos, pela câmera do computador. A imagem é processada aqui mesmo e não é enviada a lugar nenhum.

## Rodar

```sh
pnpm install
pnpm dev
```

Abra o endereço que aparecer (normalmente http://localhost:5173) no Chrome, clique em **Começar** e permita a câmera.

Use o alto-falante ou fone com fio. Bluetooth atrasa o som.

## Gestos

| O quê | Como |
|---|---|
| Criar uma corda | Junte polegar e indicador nas duas mãos, longe de outras cordas, e afaste uma da outra |
| Tocar | Passe o indicador pela corda, com a mão aberta. Mais rápido soa mais forte |
| Mudar a nota | Faça a pinça em uma ponta e puxe. Longa é grave (C3), curta é aguda (C6) |
| Só tocar | Botão "Só tocar" ou tecla `T`. As cordas ficam travadas: nenhum gesto cria, move ou apaga, e a mão toca com os dedos em qualquer posição. `T` de novo volta ao normal |
| Apagar uma corda | Encolha até ficar vermelha e solte |
| Apagar todas | Botão "Limpar cordas" ou tecla `C`. Também desliga o "Só tocar" |

## Ajustar a sensibilidade

Tudo está em `src/config.ts`. A página recarrega ao salvar.

| Se acontecer isto | Mexa aqui |
|---|---|
| A pinça não pega | aumente `pinch.enter` |
| A corda solta sozinha | aumente `pinch.exit` ou `tracking.lostAfterMs` |
| Difícil agarrar a ponta | aumente `strings.grabRadius` |
| Toques leves não soam | diminua `pluck.minSpeed` |
| Soa sem querer | aumente `pluck.minSpeed` |
| Soa sem querer logo depois de soltar uma corda | aumente `pluck.releaseGraceMs` ou `pluck.clearDistance` |
| A nota muda quando você solta | aumente `pinch.releaseRewindMs` |
| Difícil acertar a nota | aproxime `notes.lowestMidi` de `notes.highestMidi` (menos notas, mais espaço para cada uma) |
| A ponta treme | diminua `smoothing.minCutoff` |
| A ponta segue a mão com atraso | aumente `smoothing.beta` |

## Sem câmera

Em `/?debug=mouse` o mouse faz o papel das mãos: mover toca, arrastar uma ponta estica, Shift + arrastar cria uma corda.

## Por dentro

```
câmera → worker com MediaPipe (21 pontos por mão) → HandTracker (qual mão é qual)
       → Instrument (pinças, cordas, toques) → Player (som) + telas
```

- `src/instrument`, `src/music`, `src/vision/handTracker.ts` e `src/audio/karplus.ts` não dependem do navegador e têm testes em `tests/`.
- O som é síntese Karplus-Strong, sem gravações nem biblioteca.
- `pnpm test` roda os testes e `pnpm build` confere os tipos e gera `dist/`.

O modelo `public/models/hand_landmarker.task` (Apache 2.0) vem de
[litert-community/MediaPipe-HandLandmarker-Full](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full).
SHA-256: `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`.

## Licença

O código é [MIT](LICENSE). O modelo em `public/models` é do Google, sob [Apache 2.0](public/models/LICENSE).
