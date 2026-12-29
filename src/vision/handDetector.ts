import { config } from '../config';
import type { Frame, HandPoints } from '../types';
import { StartError } from './camera';
import type { DetectRequest, LoadRequest, WorkerReply } from './detector.worker';

export interface Detection {
  hands: HandPoints[];
  /** O quadro em que as mãos foram achadas. Quem recebe deve fechá-lo. */
  image: ImageBitmap;
  detectionMs: number;
}

/** Reconhece as mãos em cada quadro, em um worker. Tudo roda no computador, com arquivos locais. */
export class HandDetector {
  private readonly worker = new Worker(new URL('./detector.worker.ts', import.meta.url), { type: 'module' });

  private constructor() {}

  static async load(): Promise<HandDetector> {
    const detector = new HandDetector();
    const base = new URL(import.meta.env.BASE_URL, location.href);
    const request: LoadRequest = {
      type: 'load',
      wasmPath: new URL('wasm', base).href,
      modelPath: new URL('models/hand_landmarker.task', base).href,
      options: config.vision,
    };
    try {
      await detector.ask(request);
      return detector;
    } catch (error) {
      detector.worker.terminate();
      console.error(error);
      throw new StartError('O reconhecimento das mãos não carregou. Confira se public/models/hand_landmarker.task existe e reinicie com pnpm dev.');
    }
  }

  /**
   * Uma chamada por vez, com `timestamp` sempre crescente.
   * Aqui é o único lugar em que o x é espelhado: daqui em diante tudo está em pixels da tela.
   */
  async detect(video: HTMLVideoElement, timestamp: number, frame: Frame): Promise<Detection> {
    const image = await createImageBitmap(video);
    const reply = await this.ask({ type: 'detect', image, timestamp }, [image]);
    if (reply.type !== 'result') throw new Error(`Resposta inesperada: ${reply.type}`);
    return {
      hands: reply.landmarks.map((points) =>
        points.map(({ x, y }) => ({ x: (1 - x) * frame.width, y: y * frame.height })),
      ),
      image: reply.image,
      detectionMs: reply.detectionMs,
    };
  }

  private ask(request: LoadRequest | DetectRequest, transfer: Transferable[] = []): Promise<WorkerReply> {
    return new Promise((resolve, reject) => {
      this.worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.type === 'error') reject(new Error(data.message));
        else resolve(data);
      };
      this.worker.onerror = (event) => reject(new Error(event.message || 'O worker não carregou.'));
      this.worker.postMessage(request, transfer);
    });
  }
}
