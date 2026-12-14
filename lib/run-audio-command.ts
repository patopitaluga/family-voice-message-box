import { spawn, type ChildProcess } from 'node:child_process';

type StartAudioProcessOptions = {
  /** When true, stdin is a pipe so callers can send ffmpeg's `q` to stop cleanly. */
  stdin?: boolean;
};

/**
 * Used in `raspberry-audio.ts` and `mac-audio.ts`.
 */
export function startAudioProcess(
  command: string,
  args: string[],
  options?: StartAudioProcessOptions,
): ChildProcess {
  return spawn(command, args, {
    stdio: [options?.stdin ? 'pipe' : 'ignore', 'ignore', 'pipe'],
  });
}

/**
 * Used in `raspberry-audio.ts` and `mac-audio.ts` when ending a recording.
 * Sends `q` when stdin is available (ffmpeg), otherwise SIGINT.
 */
export async function stopAudioProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;

  await new Promise<void>((resolve, reject) => {
    const forceKill = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');

    }, 3000);

    child.once('error', (error) => {
      clearTimeout(forceKill);
      reject(error);
    });
    child.once('exit', () => {
      clearTimeout(forceKill);
      resolve();
    });

    if (child.stdin && !child.stdin.destroyed) {
      child.stdin.write('q');
      child.stdin.end();

      setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGINT');

      }, 800);
      return;
    }

    child.kill('SIGINT');
  });
}

/**
 * Used in `raspberry-audio.ts`, `mac-audio.ts`, `wav-to-ogg-opus.ts`, and `ogg-opus-to-wav.ts`.
 */
export async function runAudioCommand(
  command: string,
  args: string[],
  signal?: AbortSignal,
): Promise<void> {
  const child = startAudioProcess(command, args);
  let stderr = '';
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', (chunk: string) => {
    stderr += chunk;
  });

  await new Promise<void>((resolve, reject) => {
    let settled = false;

    const finish = (error?: Error): void => {
      if (settled) return;
      settled = true;
      child.off('error', onError);
      child.off('exit', onExit);
      signal?.removeEventListener('abort', onAbort);
      if (error === undefined) resolve();
      else reject(error);
    };

    const onError = (error: Error): void => {
      finish(signal?.aborted ? undefined : error);
    };
    const onExit = (code: number | null, exitSignal: NodeJS.Signals | null): void => {
      if (signal?.aborted || code === 0) {
        finish();
        return;
      }

      const details = stderr.trim();
      finish(
        new Error(
          details.length > 0
            ? `${command} failed (code=${String(code)}, signal=${String(exitSignal)}): ${details}`
            : `${command} failed (code=${String(code)}, signal=${String(exitSignal)})`,
        ),
      );
    };
    const onAbort = (): void => {
      void stopAudioProcess(child).then(
        () => finish(),
        (error: unknown) => finish(
          error instanceof Error ? error : new Error(String(error)),
        ),
      );
    };

    child.once('error', onError);
    child.once('exit', onExit);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
  });
}
