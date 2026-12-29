import { config } from '../config';

/** Erro cuja mensagem já está pronta para aparecer na tela. */
export class StartError extends Error {}

export async function openCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new StartError('O navegador só libera a câmera em http://localhost ou em https. Abra o endereço que o comando pnpm dev mostra.');
  }
  const { width, height, frameRate } = config.camera;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: frameRate },
      },
    });
  } catch (error) {
    throw new StartError(cameraMessage(error));
  }
  video.srcObject = stream;
  await video.play();
  return stream;
}

export function closeCamera(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

export function cameraMessage(error: unknown): string {
  switch (error instanceof Error ? error.name : '') {
    case 'NotAllowedError':
      return 'A câmera está bloqueada. Clique no ícone de câmera na barra de endereço e permita. Se não aparecer, libere o navegador em Ajustes do Sistema, Privacidade e Segurança, Câmera.';
    case 'NotFoundError':
      return 'Nenhuma câmera encontrada. Conecte uma e tente de novo.';
    case 'NotReadableError':
    case 'AbortError':
      return 'A câmera não abriu, provavelmente porque outro app está usando. Feche o outro app e tente de novo.';
    default:
      return `A câmera não abriu (${error instanceof Error ? error.message || error.name : String(error)}).`;
  }
}
