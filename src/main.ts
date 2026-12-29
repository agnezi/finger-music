import './style.css';
import { Player } from './audio/player';
import { config } from './config';
import { Instrument, type AirString, type InstrumentEvent } from './instrument/instrument';
import { drawCameraFrame, drawSkeletons } from './render/cameraView';
import { Panel } from './render/panel';
import { Sparks } from './render/sparks';
import { StringView } from './render/stringView';
import type { Frame, HandPoints } from './types';
import { closeCamera, openCamera, StartError } from './vision/camera';
import { HandTracker } from './vision/handTracker';
import { HandDetector } from './vision/handDetector';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const stage = $('#stage');
const cameraContext = $<HTMLCanvasElement>('#camera').getContext('2d')!;
const sceneContext = $<HTMLCanvasElement>('#scene').getContext('2d')!;
const intro = $('#intro');
const startButton = $<HTMLButtonElement>('#start');
const message = $('#message');
const controls = $('#controls');
const playOnlyButton = $<HTMLButtonElement>('#play-only');
const clearButton = $<HTMLButtonElement>('#clear');

const useMouse = new URLSearchParams(location.search).get('debug') === 'mouse';
const panel = new Panel($('#panel'));
const stringView = new StringView();
const sparks = new Sparks();

let frame: Frame = { width: config.camera.width, height: config.camera.height };
let strings: () => readonly AirString[] = introString;
let locked = () => false;

// ---------- desenho: cordas e faíscas, na taxa da tela ----------

function introString(): AirString[] {
  const { width, height } = frame;
  return [{
    id: 0,
    a: { x: width * 0.1, y: height * 0.27 },
    b: { x: width * 0.9, y: height * 0.21 },
    midi: 48, held: false, doomed: false,
  }];
}

function drawScene(now: number, before: number): void {
  const { canvas } = sceneContext;
  const width = Math.round(stage.clientWidth * devicePixelRatio);
  const height = Math.round(stage.clientHeight * devicePixelRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const scale = width / frame.width;
  sceneContext.setTransform(scale, 0, 0, scale, 0, 0);
  sceneContext.clearRect(0, 0, frame.width, frame.height);
  const unit = frame.width / 1280;
  stringView.draw(sceneContext, strings(), locked(), now, unit);
  sparks.draw(sceneContext, Math.min((now - before) / 1000, 0.05), unit);
  requestAnimationFrame((next) => drawScene(next, now));
}

// ---------- mãos → instrumento → som, imagem e painel ----------

function setFrame(size: Frame): void {
  frame = size;
  cameraContext.canvas.width = size.width;
  cameraContext.canvas.height = size.height;
  stage.style.setProperty('--aspect', String(size.width / size.height));
}

function play(player: Player) {
  const tracker = new HandTracker(frame);
  const instrument = new Instrument(frame);
  const recentFrames: number[] = [];
  let lastStats = 0;
  strings = () => instrument.strings;
  locked = () => instrument.playOnly;

  const showMode = () => playOnlyButton.setAttribute('aria-pressed', String(instrument.playOnly));
  const togglePlayOnly = () => {
    instrument.setPlayOnly(!instrument.playOnly);
    showMode();
  };
  const clear = () => {
    instrument.clear();
    player.dampAll();
    showMode();
  };
  playOnlyButton.addEventListener('click', togglePlayOnly);
  clearButton.addEventListener('click', clear);
  addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === 'c') clear();
    if (key === 't') togglePlayOnly();
  });

  const react = (event: InstrumentEvent) => {
    panel.add(event);
    if (event.type === 'delete') player.damp(event.string.id);
    if (event.type !== 'pluck') return;
    player.pluck(event.string.id, event.string.midi, event.velocity);
    stringView.pluck(event.string.id, event.along, event.velocity, performance.now());
    sparks.burst(event.point, event.velocity, frame.width / 1280);
  };

  return (hands: HandPoints[], time: number, timing: { imageMs: number | null; detectionMs: number | null }) => {
    const tracked = tracker.update(hands, time);
    instrument.update(tracked, time).forEach(react);
    const visible = tracked.filter((hand) => hand.visible).map((hand) => hand.points);
    drawSkeletons(cameraContext, visible);

    recentFrames.push(time);
    while (recentFrames[0]! < time - 1000) recentFrames.shift();
    if (time - lastStats < 250) return;
    lastStats = time;
    panel.setStats({
      fps: recentFrames.length,
      hands: visible.length,
      points: visible.length * 21,
      strings: instrument.strings.length,
      audioMs: player.latencyMs,
      ...timing,
    });
  };
}

function runCamera(video: HTMLVideoElement, detector: HandDetector, player: Player): void {
  const step = play(player);
  let newest: FrameTime | null = null;
  let busy = false;
  let lastTime = 0;

  const process = async ({ captured, now }: FrameTime) => {
    // O tempo da captura mede melhor a velocidade do dedo do que o tempo em que o quadro chegou.
    const time = Math.max(captured ?? now, lastTime + 1);
    lastTime = time;
    const { hands, image, detectionMs } = await detector.detect(video, time, frame);
    drawCameraFrame(cameraContext, image);
    image.close();
    step(hands, time, { imageMs: captured === null ? null : performance.now() - captured, detectionMs });
  };

  // Se chegarem quadros durante uma detecção, só o mais novo é usado: atraso acumulado seria pior.
  onVideoFrame(video, async (frameTime) => {
    newest = frameTime;
    if (busy) return;
    busy = true;
    try {
      while (newest) {
        const next: FrameTime = newest;
        newest = null;
        await process(next);
      }
      busy = false;
    } catch (error) {
      console.error(error); // `busy` continua ligado: nada mais é processado
      fail('O reconhecimento das mãos parou. Recarregue a página para continuar.', false);
    }
  });
}

interface FrameTime {
  /** Quando a câmera capturou a imagem, se o navegador informar. */
  captured: number | null;
  now: number;
}

/** Chama `handle` a cada quadro novo da câmera. */
function onVideoFrame(video: HTMLVideoElement, handle: (time: FrameTime) => void): void {
  if ('requestVideoFrameCallback' in video) {
    const next = () => video.requestVideoFrameCallback((now, metadata) => {
      handle({ captured: metadata.captureTime ?? null, now });
      next();
    });
    next();
    return;
  }
  const element = video as HTMLVideoElement;
  let shown = -1;
  const next = () => requestAnimationFrame((now) => {
    if (element.currentTime !== shown) handle({ captured: null, now });
    shown = element.currentTime;
    next();
  });
  next();
}

async function runMouse(player: Player): Promise<void> {
  const { MouseHands } = await import('./debug/mouseHands');
  const mouse = new MouseHands(stage, frame);
  const step = play(player);
  const next = (now: number) => {
    cameraContext.fillStyle = '#15171c';
    cameraContext.fillRect(0, 0, frame.width, frame.height);
    step(mouse.read(), now, { imageMs: null, detectionMs: null });
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}

// ---------- abertura ----------

let player: Player | null = null;

async function start(): Promise<void> {
  startButton.disabled = true;
  message.classList.remove('error');
  message.textContent = useMouse ? 'Afinando as cordas…' : 'Abrindo a câmera e afinando as cordas…';
  player ??= new Player();

  if (useMouse) {
    await player.prepare();
    setFrame(frame);
    await runMouse(player);
  } else {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    const camera = openCamera(video);
    try {
      const [stream, detector] = await Promise.all([camera, HandDetector.load(), player.prepare()]);
      stream.getVideoTracks()[0]!.addEventListener('ended', () => {
        fail('A câmera foi desconectada. Reconecte e recarregue a página.', false);
      });
      setFrame({ width: video.videoWidth, height: video.videoHeight });
      runCamera(video, detector, player);
    } catch (error) {
      camera.then(closeCamera, () => {});
      throw error;
    }
  }
  intro.hidden = true;
  controls.hidden = false;
  panel.show();
}

function fail(text: string, canRetry: boolean): void {
  message.textContent = text;
  message.classList.add('error');
  intro.hidden = false;
  startButton.hidden = !canRetry;
  startButton.disabled = false;
  startButton.textContent = 'Tentar de novo';
}

startButton.addEventListener('click', () => {
  start().catch((error: unknown) => {
    console.error(error);
    fail(error instanceof StartError ? error.message : 'Algo deu errado ao abrir. Recarregue a página.', true);
  });
});

requestAnimationFrame((now) => {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) stringView.pluck(0, 0.3, 1, now + 400);
  drawScene(now, now);
});
