import { createReadStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import type OpenAI from 'openai';

/** Imported and called from `index.ts` for `/mode agent` recordings. */
export async function askLlmToGenerateAgentVoiceReply(
  openai: OpenAI,
  inputAudioPath: string,
  outputAudioPath: string,
): Promise<{ transcriptionText: string; replyText: string }> {
  const transcription = await openai.audio.transcriptions.create({
    file: createReadStream(inputAudioPath),
    model: 'gpt-transcribe',
  });
  const transcriptionText = transcription.text.trim();
  if (transcriptionText === '') throw new Error('No se reconoció voz en la grabación.');

  const response = await openai.responses.create({
    model: 'gpt-5.4',
    instructions:
      'Responde al mensaje hablado en español de forma breve, cálida y natural, como en una conversación familiar. No uses formato Markdown.',
    input: transcriptionText,
  });
  const replyText = response.output_text.trim();
  if (replyText === '') throw new Error('OpenAI no generó una respuesta de texto.');

  const speech = await openai.audio.speech.create({
    model: 'gpt-4o-mini-tts',
    voice: 'alloy',
    input: replyText,
    response_format: 'wav',
  });
  await writeFile(outputAudioPath, Buffer.from(await speech.arrayBuffer()));

  return { transcriptionText, replyText };
}
