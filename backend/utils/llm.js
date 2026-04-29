/**
 * backend/utils/llm.js
 * 
 * Reusable LLM API utility for calling Groq API.
 * Uses GROK_API_KEY and GROK_MODEL from environment variables.
 */

const GROK_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

/**
 * Calls the Grok API with a given prompt.
 * @param {string} prompt - The prompt to send to Grok
 * @returns {Promise<string>} - The text response from Grok
 * @throws {Error} - If API key is missing or API call fails
 */
async function callLLM(prompt) {
  const apiKey = process.env.GROK_API_KEY;
  
  if (!apiKey) {
    throw new Error('GROK_API_KEY environment variable is not set');
  }

  const model = process.env.GROK_MODEL || 'llama-3.1-8b-instant';

  const requestBody = {
    model: model,
    messages: [
      {
        role: 'user',
        content: prompt
      }
    ],
    temperature: 0.7,
    max_tokens: 4096
  };

  const MAX_RETRIES = 3;
  let lastError;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(GROK_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(requestBody)
      });

      if (response.status === 429) {
        const retryAfterMs = 30000;
        console.log(`[Rate limit] Attempt ${attempt}/${MAX_RETRIES}. Waiting ${retryAfterMs/1000}s...`);
        if (attempt < MAX_RETRIES) {
          await new Promise(resolve => setTimeout(resolve, retryAfterMs));
          continue;
        }
        const errorBody = await response.text();
        throw new Error(`Groq API rate limit exceeded (429): ${errorBody}`);
      }

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Grok API error (${response.status}): ${errorBody}`);
      }

      const data = await response.json();

      if (!data.choices || data.choices.length === 0) {
        throw new Error('No response choices returned from Grok API');
      }

      return data.choices[0].message.content;

    } catch (error) {
      lastError = error;
      if (error.message.includes('GROK_API_KEY')) {
        throw error;
      }
      if (!error.message.includes('429') && !error.message.includes('rate limit')) {
        throw new Error(
          `Grok API call failed. Check GROK_API_KEY, GROK_MODEL, quota, or model access. Details: ${error.message}`
        );
      }
    }
  }

  throw new Error(
    `Grok API call failed after ${MAX_RETRIES} retries. Check GROK_API_KEY, GROK_MODEL, quota, or model access. Last error: ${lastError.message}`
  );
}

/**
 * Cleans LLM output by removing markdown code blocks.
 * 
 * @param {string} text - The raw text from LLM
 * @returns {string} - Cleaned JSON string
 */
function cleanLLMOutput(text) {
  if (!text) return text;

  let cleaned = text.trim();

  // Remove markdown code blocks (e.g., ```json ... ``` or ``` ... ```)
  const codeBlockRegex = /```(?:json)?\s*([\s\S]*?)\s*```/g;
  const match = codeBlockRegex.exec(cleaned);
  
  if (match && match[1]) {
    return match[1].trim();
  }

  // Fallback for cases where only the starting fence is present or no fences
  cleaned = cleaned.replace(/^```(?:json)?\s*/, '');
  cleaned = cleaned.replace(/\s*```$/, '');

  return cleaned.trim();
}

/**
 * Safely parses JSON with error handling and a single retry.
 * 
 * @param {string} jsonString - The JSON string to parse
 * @param {Function} retryFn - Optional function to call if parsing fails to get a new string
 * @returns {Promise<object|null>} - Parsed object or null on failure
 */
async function safeJsonParse(jsonString, retryFn = null) {
  try {
    return JSON.parse(cleanLLMOutput(jsonString));
  } catch (error) {
    console.error('Initial JSON parsing error:', error.message);
    
    if (retryFn) {
      console.log('Retrying JSON generation...');
      try {
        const newString = await retryFn();
        return JSON.parse(cleanLLMOutput(newString));
      } catch (retryError) {
        console.error('Retry JSON parsing error:', retryError.message);
        return null;
      }
    }
    
    return null;
  }
}

module.exports = {
  callLLM,
  cleanLLMOutput,
  safeJsonParse
};
