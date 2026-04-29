/**
 * backend/pipeline/stage1_intent.js
 * 
 * Stage 1: Intent Extraction
 * 
 * This stage analyzes the user's natural language request and extracts
 * a structured intent that captures:
 * - What the user wants to build
 * - The type of application
 * - Key features and requirements
 * - Target users and use cases
 * 
 * The intent serves as the foundation for all subsequent pipeline stages.
 */

const { callLLM, cleanLLMOutput, safeJsonParse } = require('../utils/llm');

/**
 * Processes the user's natural language prompt and extracts structured intent.
 * 
 * @param {string} userPrompt - The natural language request from the user
 * @returns {Promise<object>} - Structured intent object
 * @throws {Error} - If intent extraction fails
 */
async function extractIntent(userPrompt) {
  // Validate input
  if (!userPrompt || typeof userPrompt !== 'string') {
    throw new Error('Invalid input: userPrompt is required and must be a string');
  }

  if (userPrompt.trim().length === 0) {
    throw new Error('Invalid input: userPrompt cannot be empty');
  }

  // Create the prompt for the LLM to extract intent
  const prompt = `
You are an AI Platform Compiler. Your task is to analyze a natural language request 
and extract a structured intent that describes what the user wants to build.

Analyze the following user request and extract structured intent in JSON format:

User Request: "${userPrompt}"

Extract the following intent fields:
1. "app_type" - The type of application (e.g., web app, mobile app, API, dashboard, e-commerce, etc.)
2. "core_features" - Array of main features the user wants
3. "target_users" - Who will use this application
4. "industry" - The industry or domain (e.g., healthcare, finance, education, retail, etc.)
5. "complexity" - Estimated complexity (simple, medium, complex)
6. "key_requirements" - Array of specific technical or functional requirements mentioned
7. "integrations" - Any external services or APIs mentioned
8. "data_needs" - What kind of data the app will handle
9. "ui_preferences" - Any UI/UX preferences mentioned
10. "business_goal" - The main business goal or purpose

Return ONLY valid JSON, no markdown, no explanations. Start with { and end with }.
`;

  try {
    // Call LLM API
    const rawResponse = await callLLM(prompt);
    
    // Clean the output
    const cleanedResponse = cleanLLMOutput(rawResponse);
    
    // Parse JSON safely
    let intent = safeJsonParse(cleanedResponse);
    
    // If first parse fails, try to extract JSON from the response
    if (!intent) {
      console.log('First JSON parse failed, attempting retry...');
      
      // Try to find JSON in the response
      const jsonMatch = cleanedResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        intent = safeJsonParse(jsonMatch[0]);
      }
    }
    
    // If still no valid JSON, return a fallback intent
    if (!intent) {
      console.warn('Could not parse LLM response as JSON, using fallback intent');
      intent = createFallbackIntent(userPrompt);
    }
    
    // Add metadata
    intent.stage = 'stage1_intent';
    intent.original_prompt = userPrompt;
    intent.timestamp = new Date().toISOString();
    
    return intent;
    
  } catch (error) {
    console.error('Error in stage1_intent:', error.message);
    throw new Error(`Intent extraction failed: ${error.message}`);
  }
}

/**
 * Creates a fallback intent when LLM API fails or returns invalid JSON.
 * This ensures the pipeline can continue with basic information.
 * 
 * @param {string} userPrompt - The original user prompt
 * @returns {object} - Basic intent object
 */
function createFallbackIntent(userPrompt) {
  // Simple heuristic-based intent extraction as fallback
  const promptLower = userPrompt.toLowerCase();
  
  let appType = 'web app';
  if (promptLower.includes('api') || promptLower.includes('backend')) {
    appType = 'API';
  } else if (promptLower.includes('mobile') || promptLower.includes('ios') || promptLower.includes('android')) {
    appType = 'mobile app';
  } else if (promptLower.includes('dashboard') || promptLower.includes('admin')) {
    appType = 'dashboard';
  } else if (promptLower.includes('e-commerce') || promptLower.includes('shop') || promptLower.includes('store')) {
    appType = 'e-commerce';
  }
  
  let complexity = 'medium';
  if (promptLower.includes('simple') || promptLower.includes('basic')) {
    complexity = 'simple';
  } else if (promptLower.includes('complex') || promptLower.includes('enterprise')) {
    complexity = 'complex';
  }
  
  return {
    app_type: appType,
    core_features: ['user-defined feature'],
    target_users: ['general users'],
    industry: 'general',
    complexity: complexity,
    key_requirements: [],
    integrations: [],
    data_needs: 'user data',
    ui_preferences: [],
    business_goal: 'build application',
    stage: 'stage1_intent',
    original_prompt: userPrompt,
    timestamp: new Date().toISOString(),
    is_fallback: true
  };
}

module.exports = {
  extractIntent
};