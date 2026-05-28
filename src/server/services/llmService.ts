import { getAiConfig } from './aiConfig';

const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GEMINI_GENERATE_CONTENT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export const parseJsonObject = (text: string) => {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('No JSON object in model response');
  }
};

const errorBody = async (response: Response) => {
  const text = await response.text().catch(() => '');
  if (!text) return '';
  return `: ${text.slice(0, 500)}`;
};

const parseGeminiText = (data: unknown) => {
  const response = data as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return response.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .filter(Boolean)
    .join('\n');
};

export const generateJsonWithAi = async <T>({
  system,
  user,
  maxTokens = 900,
}: {
  system: string;
  user: unknown;
  maxTokens?: number;
}): Promise<{ value?: T; provider: 'gemini' | 'groq' | 'openai' | 'ai_unavailable'; error?: string }> => {
  const { provider, model, geminiKey, groqKey, openAiKey } = await getAiConfig();
  const modelFor = (candidate: 'gemini' | 'groq' | 'openai') =>
    candidate === provider
      ? model
      : candidate === 'gemini'
        ? 'gemini-2.5-flash-lite'
        : candidate === 'groq'
          ? 'llama-3.1-8b-instant'
          : 'gpt-4.1-mini';
  const attempts: Array<{ provider: 'gemini' | 'groq' | 'openai'; key: string; model: string }> = [];

  if (provider === 'gemini' && geminiKey) {
    attempts.push({ provider: 'gemini', key: geminiKey, model: modelFor('gemini') });
  }
  if (provider === 'groq' && groqKey) {
    attempts.push({ provider: 'groq', key: groqKey, model: modelFor('groq') });
  }
  if (provider === 'openai' && openAiKey) {
    attempts.push({ provider: 'openai', key: openAiKey, model: modelFor('openai') });
  }
  if (provider !== 'gemini' && geminiKey) {
    attempts.push({ provider: 'gemini', key: geminiKey, model: modelFor('gemini') });
  }
  if (provider !== 'openai' && openAiKey) {
    attempts.push({ provider: 'openai', key: openAiKey, model: modelFor('openai') });
  }

  const errors: string[] = [];
  for (const attempt of attempts) {
    try {
      if (attempt.provider === 'gemini') {
        const response = await fetch(
          `${GEMINI_GENERATE_CONTENT_BASE}/${encodeURIComponent(attempt.model)}:generateContent?key=${encodeURIComponent(attempt.key)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `${system}\n\nReturn only a valid JSON object.\n\nInput:\n${JSON.stringify(user)}`,
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.15,
                maxOutputTokens: maxTokens,
                responseMimeType: 'application/json',
              },
            }),
          }
        );

        if (!response.ok) {
          throw new Error(`Gemini returned ${response.status}${await errorBody(response)}`);
        }
        const content = parseGeminiText(await response.json());
        if (!content) throw new Error('Gemini returned no text');
        return { value: parseJsonObject(content) as T, provider: 'gemini' };
      }

      if (attempt.provider === 'groq') {
        const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${attempt.key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: attempt.model,
            temperature: 0.15,
            max_completion_tokens: maxTokens,
            top_p: 1,
            stream: false,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: `${system}\n\nYou must return a valid JSON object only.`,
              },
              { role: 'user', content: JSON.stringify(user) },
            ],
          }),
        });

        if (!response.ok) {
          throw new Error(`Groq returned ${response.status}${await errorBody(response)}`);
        }
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = data.choices?.[0]?.message?.content;
        if (!content) throw new Error('Groq returned no text');
        return { value: parseJsonObject(content) as T, provider: 'groq' };
      }

      const response = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${attempt.key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: attempt.model,
            temperature: 0.15,
            max_output_tokens: maxTokens,
            input: [
              { role: 'system', content: system },
              { role: 'user', content: JSON.stringify(user) },
            ],
          }),
        });

      if (!response.ok) {
        throw new Error(`OpenAI returned ${response.status}${await errorBody(response)}`);
      }
      const data = (await response.json()) as {
        output_text?: string;
        output?: Array<{ content?: Array<{ text?: string }> }>;
      };
      const content =
        data.output_text ??
        data.output
          ?.flatMap((item) => item.content ?? [])
          .map((item) => item.text)
          .filter(Boolean)
          .join('\n');
      if (!content) throw new Error('OpenAI returned no text');
      return { value: parseJsonObject(content) as T, provider: 'openai' };
    } catch (error) {
      errors.push(
        `${attempt.provider}: ${error instanceof Error ? error.message : 'generation failed'}`
      );
    }
  }

  return {
    provider: 'ai_unavailable',
    error: errors.length ? errors.join('; ') : 'AI provider key not configured',
  };
};
