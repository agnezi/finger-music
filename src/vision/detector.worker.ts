import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { config } from '../config';

/** O reconhecimento leva mais ou menos um quadro inteiro; aqui ele não trava a tela nem o som. */

export interface LoadRequest {
  type: 'load';
  wasmPath: string;
  modelPath: string;
  options: typeof config.vision;
}

export interface DetectRequest {
  type: 'detect';
  image: ImageBitmap;
  timestamp: number;
}

export type WorkerReply =
  | { type: 'ready' }
  | { type: 'result'; landmarks: NormalizedLandmark[][]; image: ImageBitmap; detectionMs: number }
  | { type: 'error'; message: string };

const reply = (message: WorkerReply, transfer: Transferable[] = []) => postMessage(message, { transfer });

let landmarker: HandLandmarker;

onmessage = async ({ data }: MessageEvent<LoadRequest | DetectRequest>) => {
  try {
    if (data.type === 'load') {
      landmarker = await load(data);
      reply({ type: 'ready' });
      return;
    }
    const started = performance.now();
    const { landmarks } = landmarker.detectForVideo(data.image, data.timestamp);
    const detectionMs = performance.now() - started;
    // O quadro volta junto com o resultado, para imagem e esqueleto aparecerem sempre casados.
    reply({ type: 'result', landmarks, image: data.image, detectionMs }, [data.image]);
  } catch (error) {
    reply({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};

async function load(request: LoadRequest): Promise<HandLandmarker> {
  try {
    return await create(request, 'GPU');
  } catch (error) {
    console.warn('Sem GPU para o reconhecimento das mãos; usando a CPU.', error);
    return create(request, 'CPU');
  }
}

async function create({ wasmPath, modelPath, options }: LoadRequest, delegate: 'GPU' | 'CPU'): Promise<HandLandmarker> {
  const created = await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(wasmPath, true), {
    baseOptions: { modelAssetPath: modelPath, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: options.detectionConfidence,
    minHandPresenceConfidence: options.presenceConfidence,
    minTrackingConfidence: options.trackingConfidence,
  });
  // Um quadro vazio força a preparação da GPU agora, e revela aqui se ela não funciona.
  const blank = new OffscreenCanvas(256, 256);
  blank.getContext('2d')!.fillRect(0, 0, 256, 256);
  created.detectForVideo(blank, 1);
  return created;
}
