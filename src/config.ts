/**
 * Todos os ajustes de sensibilidade ficam aqui.
 * Distâncias são frações da largura do quadro, salvo quando o comentário diz outra coisa.
 */
export const config = {
  camera: { width: 1280, height: 720, frameRate: 60 },

  vision: {
    detectionConfidence: 0.5,
    presenceConfidence: 0.5,
    trackingConfidence: 0.5,
  },

  tracking: {
    /** Quanto o pulso pode andar entre dois quadros e ainda ser a mesma mão. */
    maxJump: 0.3,
    /** Por quanto tempo uma mão pode sumir sem soltar a corda. */
    lostAfterMs: 150,
    /** Duas detecções mais próximas que isto são a mesma mão (fração do tamanho da mão). */
    duplicateDistance: 0.25,
  },

  /** Distância polegar-indicador dividida pelo tamanho da mão. */
  pinch: {
    enter: 0.25,
    exit: 0.4,
    /** Os dedos estão se abrindo se a distância cresce mais que isto de um quadro para o outro. */
    openingStep: 0.02,
    /** Ao soltar, a ponta volta para onde estava antes de os dedos se abrirem, se foi há menos que isto. */
    releaseRewindMs: 300,
  },

  strings: {
    /** Distância máxima entre a pinça e a ponta da corda para agarrar. */
    grabRadius: 0.06,
    /** As mãos precisam se afastar isto para a corda nascer. */
    createLength: 0.1,
    /** Corda solta com menos que isto é apagada. */
    deleteLength: 0.06,
  },

  notes: {
    lowestMidi: 48, // C3
    highestMidi: 84, // C6
    longest: 0.8,
    shortest: 0.1,
    /** Folga além da fronteira para a nota mudar, em semitons. */
    hysteresis: 0.2,
  },

  pluck: {
    /** Velocidades em larguras de quadro por segundo. */
    minSpeed: 0.3,
    maxSpeed: 3,
    /** Volume do toque mais leve (o mais forte é 1). */
    minVelocity: 0.25,
    /** Pausa entre dois toques do mesmo dedo na mesma corda. */
    cooldownMs: 90,
    /** Depois de soltar a corda, o dedo precisa se afastar isto para poder tocar. */
    clearDistance: 0.03,
    /** E também precisa passar este tempo, para dar para soltar e abaixar a mão. */
    releaseGraceMs: 300,
    /** Trecho junto às pontas que não toca. */
    endDeadZone: 0.025,
    /** Limite do trecho acima em cordas curtas, em fração do comprimento. */
    endDeadZoneMaxShare: 0.15,
  },

  /** One Euro: minCutoff menor = mais estável parado; beta maior = menos atraso em movimento. */
  smoothing: { minCutoff: 1.5, beta: 0.02, derivativeCutoff: 1 },

  audio: {
    noteSeconds: 4,
    /** Tempo para o som cair 60 dB. */
    decaySeconds: 3.5,
    volume: 0.8,
  },
};
