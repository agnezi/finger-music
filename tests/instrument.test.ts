import { beforeEach, describe, expect, test } from 'vitest';
import { syntheticHand } from '../src/debug/syntheticHand';
import { distance, lerp } from '../src/instrument/geometry';
import { Instrument, type InstrumentEvent } from '../src/instrument/instrument';
import type { HandPoints, Point } from '../src/types';
import { HandTracker } from '../src/vision/handTracker';

const FRAME = { width: 1280, height: 720 };
const FRAME_MS = 33;
const at = (x: number, y: number): Point => ({ x, y });

/** Mãos vindas de cada lado da tela, com o pulso para fora, como na câmera. */
const left = (tip: Point, gap: number) => syntheticHand({ tip, gap, mirrored: true });
const right = (tip: Point, gap: number) => syntheticHand({ tip, gap });
const PINCH = 0.05;
const OPEN = 0.9;

/** Passa quadros simulados pelo rastreador e pelo instrumento, como no app. */
class Session {
  readonly tracker = new HandTracker(FRAME);
  readonly instrument = new Instrument(FRAME);
  now = 0;

  frame(...hands: HandPoints[]): InstrumentEvent[] {
    this.now += FRAME_MS;
    return this.instrument.update(this.tracker.update(hands, this.now), this.now);
  }

  hold(frames: number, ...hands: HandPoints[]): InstrumentEvent[] {
    return Array.from({ length: frames }, () => this.frame(...hands)).flat();
  }

  noHands() {
    this.hold(7);
  }

  /** Fecha as duas pinças juntas e afasta as mãos até `a` e `b`, em meio segundo. */
  pullApart(a: Point, b: Point): InstrumentEvent[] {
    const middle = lerp(a, b, 0.5);
    const events: InstrumentEvent[] = [];
    for (let i = 1; i <= 15; i++) {
      events.push(...this.frame(left(lerp(middle, a, i / 15), PINCH), right(lerp(middle, b, i / 15), PINCH)));
    }
    return [...events, ...this.hold(10, left(a, PINCH), right(b, PINCH))];
  }

  /** Agarra em `from` com a mão direita e arrasta até `to`, em meio segundo. */
  drag(from: Point, to: Point) {
    for (let i = 0; i <= 15; i++) this.frame(right(lerp(from, to, i / 15), PINCH));
    this.hold(10, right(to, PINCH));
  }

  /** Cria uma corda com o gesto real e tira as mãos de cena. */
  createString(a: Point, b: Point) {
    this.pullApart(a, b);
    this.frame(left(a, OPEN), right(b, OPEN));
    this.noHands();
    return this.instrument.strings.at(-1)!;
  }
}

const plucks = (events: InstrumentEvent[]) => events.filter((e) => e.type === 'pluck');

let session: Session;
beforeEach(() => {
  session = new Session();
});

describe('criar', () => {
  test('pinça dupla no vazio, afastando as mãos, cria uma corda entre elas', () => {
    const events = session.pullApart(at(400, 300), at(900, 300));
    expect(events.filter((e) => e.type === 'create')).toHaveLength(1);
    const [string] = session.instrument.strings;
    expect(string!.a.x).toBeCloseTo(400, -1);
    expect(string!.b.x).toBeCloseTo(900, -1);
  });

  test('com as mãos ainda juntas não há corda', () => {
    session.hold(5, left(at(600, 300), PINCH), right(at(640, 300), PINCH));
    expect(session.instrument.strings).toHaveLength(0);
  });

  test('uma pinça sozinha não cria nada', () => {
    session.hold(5, left(at(400, 300), PINCH), right(at(900, 300), OPEN));
    expect(session.instrument.strings).toHaveLength(0);
  });

  test('a corda fica no ar depois de soltar e de as mãos saírem', () => {
    const string = session.createString(at(400, 300), at(900, 300));
    expect(session.instrument.strings).toEqual([string]);
    expect(string.a.x).toBeCloseTo(400, -1);
    expect(string.held).toBe(false);
  });

  test('dá para ter várias cordas', () => {
    session.createString(at(400, 200), at(900, 200));
    session.createString(at(400, 500), at(900, 500));
    expect(session.instrument.strings).toHaveLength(2);
  });
});

describe('mudar o comprimento', () => {
  test('pinça perto da ponta agarra e move só aquela ponta', () => {
    const string = session.createString(at(300, 300), at(1000, 300));
    const before = { a: { ...string.a }, midi: string.midi };
    const events = session.frame(right(at(990, 310), PINCH));
    expect(events.some((e) => e.type === 'grab')).toBe(true);
    session.hold(15, right(at(700, 300), PINCH));
    expect(string.b.x).toBeCloseTo(700, -1);
    expect(string.a).toEqual(before.a);
    expect(string.midi).toBeGreaterThan(before.midi);
  });

  test('agarrar uma ponta tem prioridade sobre criar', () => {
    session.createString(at(300, 300), at(800, 300));
    session.hold(5, left(at(300, 600), PINCH), right(at(800, 300), PINCH));
    expect(session.instrument.strings).toHaveLength(1);
  });

  test('ordem das mãos trocada e perda de 100 ms não soltam a corda', () => {
    const string = session.createString(at(300, 300), at(900, 300));
    session.frame(left(at(300, 300), PINCH), right(at(900, 300), PINCH));
    session.frame(right(at(900, 300), PINCH), left(at(300, 300), PINCH));
    session.hold(3, left(at(300, 300), PINCH));
    session.hold(15, right(at(850, 300), PINCH), left(at(350, 300), PINCH));
    expect(string.a.x).toBeCloseTo(350, -1);
    expect(string.b.x).toBeCloseTo(850, -1);
  });

  test('sumir por mais de 150 ms solta a ponta e a corda continua lá', () => {
    const string = session.createString(at(300, 300), at(900, 300));
    session.frame(right(at(900, 300), PINCH));
    expect(string.held).toBe(true);
    session.noHands();
    expect(string.held).toBe(false);
    expect(session.instrument.strings).toHaveLength(1);
  });
});

describe('soltar', () => {
  /** Uma mão de verdade leva alguns quadros para abrir. */
  const OPENING = [0.05, 0.15, 0.25, 0.35, 0.6];

  test('abrir os dedos aos poucos não arrasta a ponta', () => {
    const string = session.createString(at(300, 300), at(1000, 300));
    session.drag(at(1000, 300), at(800, 300));
    const before = { ...string.b };
    for (const gap of OPENING) session.frame(right(at(800, 300), gap));
    expect(string.held).toBe(false);
    expect(distance(string.b, before)).toBeLessThan(4);
  });

  test('a nota que estava na tela ao soltar é a que fica, em qualquer comprimento', () => {
    const changed: number[] = [];
    for (let x = 640; x < 700; x += 4) {
      session = new Session();
      const string = session.createString(at(300, 300), at(1000, 300));
      session.drag(at(1000, 300), at(x, 300));
      const before = string.midi;
      for (const gap of OPENING) session.frame(right(at(x, 300), gap));
      if (string.midi !== before) changed.push(x);
    }
    expect(changed).toEqual([]);
  });

  test('segurar com a pinça frouxa por um tempo não volta a ponta para trás', () => {
    const string = session.createString(at(300, 300), at(1000, 300));
    session.frame(right(at(1000, 300), PINCH));
    for (let x = 990; x >= 800; x -= 10) session.frame(right(at(x, 300), 0.33));
    session.hold(10, right(at(800, 300), 0.33));
    session.frame(right(at(800, 300), OPEN));
    expect(distance(string.b, at(800, 300))).toBeLessThan(30);
  });

  test('soltar e abaixar a mão atravessando a corda não gera toque falso', () => {
    session.createString(at(300, 300), at(900, 300));
    session.hold(3, right(at(900, 300), PINCH));
    const events = [
      ...session.frame(right(at(860, 265), 0.3)),
      ...session.frame(right(at(830, 235), 0.6)),
      ...session.frame(right(at(825, 290), OPEN)),
      ...session.frame(right(at(820, 360), OPEN)),
      ...session.frame(right(at(815, 430), OPEN)),
    ];
    expect(plucks(events)).toHaveLength(0);
  });
});

describe('tocar', () => {
  test('um toque rápido, que pula a corda entre dois quadros, é detectado', () => {
    const string = session.createString(at(300, 300), at(900, 300));
    session.frame(left(at(600, 255), OPEN));
    const [pluck] = plucks(session.frame(left(at(600, 338), OPEN)));
    expect(pluck).toMatchObject({ string });
    expect(pluck!.speed).toBeCloseTo(83 / 0.033, -2);
    expect(pluck!.along).toBeCloseTo(0.5, 1);
  });

  test('quanto mais rápido, mais forte', () => {
    session.createString(at(300, 300), at(900, 300));
    const strike = (travel: number) => {
      session.noHands();
      session.frame(left(at(600, 300 - travel / 2), OPEN));
      return plucks(session.frame(left(at(600, 300 + travel / 2), OPEN)))[0]!.velocity;
    };
    const [soft, medium, hard] = [strike(16), strike(60), strike(200)];
    expect(soft).toBeGreaterThanOrEqual(0.25);
    expect(medium).toBeGreaterThan(soft);
    expect(hard).toBe(1);
  });

  test('atravessar devagar demais não toca', () => {
    session.createString(at(300, 300), at(900, 300));
    const events: InstrumentEvent[] = [];
    for (let y = 270; y < 330; y += 5) events.push(...session.frame(left(at(600, y), OPEN)));
    expect(plucks(events)).toHaveLength(0);
  });

  test('passar ao lado da corda não toca', () => {
    session.createString(at(300, 300), at(900, 300));
    session.frame(left(at(1000, 250), OPEN));
    expect(plucks(session.frame(left(at(1000, 350), OPEN)))).toHaveLength(0);
  });

  test('a mão em pinça não toca', () => {
    session.createString(at(300, 300), at(900, 300));
    session.frame(left(at(600, 250), PINCH));
    expect(plucks(session.frame(left(at(600, 350), PINCH)))).toHaveLength(0);
  });

  test('soltar a ponta e tirar a mão não gera toque falso', () => {
    session.createString(at(300, 300), at(900, 300));
    const events = [
      ...session.hold(3, right(at(900, 300), PINCH)),
      ...session.frame(right(at(870, 290), OPEN)),
      ...session.frame(right(at(840, 330), OPEN)),
      ...session.frame(right(at(840, 400), OPEN)),
    ];
    expect(plucks(events)).toHaveLength(0);
  });

  test('depois de se afastar, o mesmo dedo volta a tocar', () => {
    session.createString(at(300, 300), at(900, 300));
    session.hold(3, right(at(900, 300), PINCH));
    session.frame(right(at(870, 290), OPEN));
    session.hold(10, right(at(700, 400), OPEN));
    expect(plucks(session.frame(right(at(700, 250), OPEN)))).toHaveLength(1);
  });

  test('dá para segurar uma ponta com uma mão e tocar com a outra', () => {
    session.createString(at(300, 300), at(900, 300));
    const holding = right(at(900, 300), PINCH);
    session.frame(holding, left(at(500, 250), OPEN));
    expect(plucks(session.frame(holding, left(at(500, 350), OPEN)))).toHaveLength(1);
  });

  test('o toque conta mesmo se a câmera perder a mão no meio do movimento', () => {
    session.createString(at(300, 300), at(900, 300));
    session.frame(left(at(600, 230), OPEN));
    session.hold(2);
    expect(plucks(session.frame(left(at(600, 380), OPEN)))).toHaveLength(1);
  });

  test('um movimento só pode tocar duas cordas', () => {
    session.createString(at(300, 280), at(900, 280));
    session.createString(at(300, 420), at(900, 420));
    session.frame(left(at(600, 250), OPEN));
    expect(plucks(session.frame(left(at(600, 450), OPEN)))).toHaveLength(2);
  });

  test('tremer em cima da corda não dispara uma rajada', () => {
    session.createString(at(300, 300), at(900, 300));
    session.frame(left(at(600, 290), OPEN));
    const events = [310, 290].flatMap((y) => session.frame(left(at(600, y), OPEN)));
    expect(plucks(events)).toHaveLength(1);
  });
});

describe('apagar', () => {
  test('encolher quase até zero avisa, e soltar apaga', () => {
    const string = session.createString(at(400, 300), at(900, 300));
    session.drag(at(900, 300), at(440, 300));
    expect(string.doomed).toBe(true);
    expect(session.instrument.strings).toHaveLength(1);
    const events = session.frame(right(at(440, 300), OPEN));
    expect(events.some((e) => e.type === 'delete')).toBe(true);
    expect(session.instrument.strings).toHaveLength(0);
  });

  test('esticar de novo antes de soltar cancela', () => {
    const string = session.createString(at(400, 300), at(900, 300));
    session.drag(at(900, 300), at(440, 300));
    session.drag(at(440, 300), at(800, 300));
    session.frame(right(at(800, 300), OPEN));
    expect(session.instrument.strings).toEqual([string]);
  });

  test('limpar com as mãos ainda em pinça não cria outra corda na hora', () => {
    session.pullApart(at(400, 300), at(900, 300));
    expect(session.instrument.strings).toHaveLength(1);
    session.instrument.clear();
    session.hold(5, left(at(400, 300), PINCH), right(at(900, 300), PINCH));
    expect(session.instrument.strings).toHaveLength(0);
  });
});

describe('só tocar', () => {
  test('duas pinças que se afastam não criam corda', () => {
    session.instrument.setPlayOnly(true);
    const events = session.pullApart(at(400, 300), at(900, 300));
    expect(session.instrument.strings).toHaveLength(0);
    expect(events).toEqual([]);
  });

  test('pinça na ponta não move a corda', () => {
    const string = session.createString(at(300, 300), at(900, 300));
    const before = { ...string.b };
    session.instrument.setPlayOnly(true);
    session.drag(at(900, 300), at(600, 300));
    expect(string.b).toEqual(before);
    expect(string.held).toBe(false);
  });

  test('a mão com os dedos juntos também toca', () => {
    session.createString(at(300, 300), at(900, 300));
    session.instrument.setPlayOnly(true);
    session.frame(left(at(600, 250), PINCH));
    expect(plucks(session.frame(left(at(600, 350), PINCH)))).toHaveLength(1);
  });

  test('fechar os dedos no meio do toque não perde o toque', () => {
    session.createString(at(300, 300), at(900, 300));
    session.instrument.setPlayOnly(true);
    session.frame(left(at(600, 250), OPEN));
    expect(plucks(session.frame(left(at(600, 350), PINCH)))).toHaveLength(1);
  });

  test('ligar o modo segurando uma corda deixa a corda onde está, sem tocar', () => {
    const string = session.createString(at(300, 300), at(900, 300));
    session.drag(at(900, 300), at(800, 300));
    session.instrument.setPlayOnly(true);
    const events = [
      ...session.frame(right(at(780, 290), PINCH)),
      ...session.frame(right(at(750, 330), OPEN)),
    ];
    expect(plucks(events)).toHaveLength(0);
    expect(string.held).toBe(false);
    expect(distance(string.b, at(800, 300))).toBeLessThan(8);
  });

  test('desligar com as mãos em pinça só volta a criar depois de abrir os dedos', () => {
    session.instrument.setPlayOnly(true);
    session.pullApart(at(400, 300), at(900, 300));
    session.instrument.setPlayOnly(false);
    session.hold(5, left(at(400, 300), PINCH), right(at(900, 300), PINCH));
    expect(session.instrument.strings).toHaveLength(0);
    session.frame(left(at(400, 300), OPEN), right(at(900, 300), OPEN));
    session.pullApart(at(400, 300), at(900, 300));
    expect(session.instrument.strings).toHaveLength(1);
  });

  test('limpar desliga o modo, senão não daria para criar a próxima corda', () => {
    session.createString(at(300, 300), at(900, 300));
    session.instrument.setPlayOnly(true);
    session.instrument.clear();
    expect(session.instrument.playOnly).toBe(false);
  });
});
