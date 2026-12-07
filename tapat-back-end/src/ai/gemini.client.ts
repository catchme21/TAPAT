import { HttpException, HttpStatus, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// A small client for the Gemini REST API. The key stays on the server.
@Injectable()
export class GeminiClient {
  private readonly logger = new Logger(GeminiClient.name);
  private readonly key: string | undefined;
  readonly model: string;
  readonly embedModel: string;
  private readonly dims: number;

  constructor(config: ConfigService) {
    this.key = config.get<string>('GEMINI_API_KEY')?.trim() || undefined;
    this.model = (config.get<string>('AI_MODEL') ?? '').trim().replace(/^models\//, '');
    this.embedModel = (config.get<string>('AI_EMBED_MODEL') ?? 'gemini-embedding-001').trim().replace(/^models\//, '');
    this.dims = Number(config.get('AI_EMBED_DIMS') ?? 768);
  }

  get enabled() {
    return !!this.key && !!this.model;
  }

  private async call(path: string, body: unknown): Promise<any> {
    if (!this.key) throw new ServiceUnavailableException('The AI assistant is not configured yet');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.key },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (res.status === 429) {
        throw new HttpException('The AI assistant is busy. Please try again in a minute.', HttpStatus.TOO_MANY_REQUESTS);
      }
      if (!res.ok) {
        this.logger.error(`Gemini returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
        throw new ServiceUnavailableException('The AI assistant is unavailable right now.');
      }
      return await res.json();
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.logger.error(`Gemini request failed: ${(e as Error).message}`);
      throw new ServiceUnavailableException('The AI assistant is unavailable right now.');
    } finally {
      clearTimeout(timer);
    }
  }

  async embed(texts: string[], task: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY'): Promise<number[][]> {
    const data = await this.call(`models/${this.embedModel}:batchEmbedContents`, {
      requests: texts.map((t) => ({
        model: `models/${this.embedModel}`,
        content: { parts: [{ text: t.slice(0, 8000) }] },
        taskType: task,
        outputDimensionality: this.dims,
      })),
    });
    const out: number[][] = (data.embeddings ?? []).map((e: { values: number[] }) => e.values);
    if (out.length !== texts.length) throw new ServiceUnavailableException('The AI assistant returned an unexpected answer.');
    return out;
  }

  async generate(system: string, prompt: string): Promise<string> {
    const data = await this.call(`models/${this.model}:generateContent`, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 1200 },
    });
    const text = ((data.candidates?.[0]?.content?.parts ?? []) as { text?: string }[])
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!text) throw new ServiceUnavailableException('The AI assistant did not return an answer. Please try again.');
    return text;
  }
}
