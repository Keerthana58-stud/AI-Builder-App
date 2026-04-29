/**
 * backend/utils/gemini.js
 * 
 * Reusable LLM API utility for calling Groq API.
 * Uses GROK_API_KEY and GROK_MODEL from environment variables.
 * Default model: llama-3.1-8b-instant (high rate limits on free tier)
 */

const GROK_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

/**
 * Calls the Grok API with a given prompt.
 * @param {string} prompt - The prompt to send to Grok
 * @returns {Promise<string>} - The text response from Grok
 * @throws {Error} - If API key is missing or API call fails
 */
async function callLLM(prompt) {
  // Validate API key exists
  const apiKey = process.env.GROK_API_KEY;
  
  if (!apiKey) {
    throw new Error('GROK_API_KEY environment variable is not set');
  }

  // Read model from env, default to llama-3.1-8b-instant (Groq free tier friendly)
  const model = process.env.GROK_MODEL || 'llama-3.1-8b-instant';

  // Prepare the request body — keep max_tokens low to stay under free tier TPM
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

  // Retry up to 3 times on rate limit (429)
  const MAX_RETRIES = 3;
  let lastError;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      // Make the API call
      const response = await fetch(GROK_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(requestBody)
      });

      // Handle rate limit — wait and retry
      if (response.status === 429) {
        const retryAfterMs = 30000; // wait 30s before retry
        console.log(`[Rate limit] Attempt ${attempt}/${MAX_RETRIES}. Waiting ${retryAfterMs/1000}s...`);
        if (attempt < MAX_RETRIES) {
          await new Promise(resolve => setTimeout(resolve, retryAfterMs));
          continue;
        }
        const errorBody = await response.text();
        throw new Error(`Groq API rate limit exceeded after ${MAX_RETRIES} retries (429): ${errorBody}`);
      }

      // Check for other HTTP errors
      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Grok API error (${response.status}): ${errorBody}`);
      }

      // Parse the response
      const data = await response.json();

      // Extract the generated text from the response
      if (!data.choices || data.choices.length === 0) {
        throw new Error('No response choices returned from Grok API');
      }

      return data.choices[0].message.content;

    } catch (error) {
      lastError = error;
      // Re-throw API key errors immediately
      if (error.message.includes('GROK_API_KEY')) {
        throw error;
      }
      // Only retry on rate limit; throw everything else
      if (!error.message.includes('429') && !error.message.includes('rate limit')) {
        throw new Error(
          `Failed to call Groq API: ${error.message}. ` +
          'Check your API key, model name, quota, or model access.'
        );
      }
    }
  }

  // All retries exhausted
  throw new Error(
    `Failed to call Groq API after ${MAX_RETRIES} retries: ${lastError.message}. ` +
    'Check your API key, model name, quota, or model access.'
  );
}

/**
 * Cleans Gemini output by removing markdown code blocks.
 * Handles formats like:
 * - ```json ... ```
 * - ``` ... ```
 * - Plain JSON
 * 
 * @param {string} text - The raw text from Gemini
 * @returns {string} - Cleaned JSON string
 */
function cleanGeminiOutput(text) {
  if (!text) {
    return text;
  }

  let cleaned = text.trim();

  // Remove ```json code blocks
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.slice(7); // Remove ```json
    // Remove closing ``` if present
    const closingIndex = cleaned.lastIndexOf('```');
    if (closingIndex !== -1) {
      cleaned = cleaned.slice(0, closingIndex);
    }
    return cleaned.trim();
  }

  // Remove ``` code blocks (generic)
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.slice(3); // Remove ```
    const closingIndex = cleaned.lastIndexOf('```');
    if (closingIndex !== -1) {
      cleaned = cleaned.slice(0, closingIndex);
    }
    return cleaned.trim();
  }

  return cleaned;
}

/**
 * Safely parses JSON with error handling.
 * If parsing fails, returns null and logs error.
 * 
 * @param {string} jsonString - The JSON string to parse
 * @returns {object|null} - Parsed object or null on failure
 */
function safeJsonParse(jsonString) {
  try {
    return JSON.parse(jsonString);
  } catch (error) {
    console.error('JSON parsing error:', error.message);
    return null;
  }
}

module.exports = {
  callLLM,
  cleanGeminiOutput,
  safeJsonParse
};