import { getAiConfig } from './aiConfig';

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

export const generateJsonWithAi = async <T>({
  system,
  user,
  maxTokens = 900,
}: {
  system: string;
  user: unknown;
  maxTokens?: number;
}): Promise<{ value?: T; provider: 'groq' | 'openai' | 'fallback'; error?: string }> => {
  const { provider, model, groqKey, openAiKey } = await getAiConfig();

  if (provider === 'groq' && groqKey) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.15,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: JSON.stringify(user) },
          ],
        }),
      });

      if (!response.ok) throw new Error(`Groq returned ${response.status}`);
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error('Groq returned no text');
      return { value: parseJsonObject(content) as T, provider: 'groq' };
    } catch (error) {
      return {
        provider: 'fallback',
        error: error instanceof Error ? error.message : 'Groq generation failed',
      };
    }
  }

  if (provider === 'openai' && openAiKey) {
    try {
      const response = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.15,
          max_output_tokens: maxTokens,
          input: [
            { role: 'system', content: system },
            { role: 'user', content: JSON.stringify(user) },
          ],
        }),
      });

      if (!response.ok) throw new Error(`OpenAI returned ${response.status}`);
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
      return {
        provider: 'fallback',
        error: error instanceof Error ? error.message : 'OpenAI generation failed',
      };
    }
  }

  return { provider: 'fallback' };
};
