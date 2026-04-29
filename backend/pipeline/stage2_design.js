/**
 * backend/pipeline/stage2_design.js
 * 
 * Stage 2: Architecture Design
 * 
 * This stage takes the structured intent from Stage 1 and converts it into
 * a high-level architecture design. It defines:
 * - The overall system architecture
 * - Component breakdown
 * - Technology stack recommendations
 * - Data flow between components
 * - API gateway and service structure
 */

const { callLLM, cleanLLMOutput, safeJsonParse } = require('../utils/llm');

/**
 * Converts the structured intent into an architecture design.
 * 
 * @param {object} intent - The intent object from Stage 1
 * @returns {Promise<object>} - Architecture design object
 * @throws {Error} - If design generation fails
 */
async function generateDesign(intent) {
  // Validate input
  if (!intent || typeof intent !== 'object') {
    throw new Error('Invalid input: intent object is required');
  }

  if (!intent.app_type) {
    throw new Error('Invalid input: intent must have app_type field');
  }

  // Create the prompt for the LLM to generate architecture
  const prompt = `
You are an AI Platform Architect. Your task is to design the system architecture
based on the extracted intent from a natural language request.

Intent from Stage 1:
${JSON.stringify(intent, null, 2)}

Based on this intent, generate a comprehensive architecture design in JSON format.
Include the following fields:

1. "architecture_type" - The architectural pattern (e.g., microservices, monolithic, serverless, SPA)
2. "components" - Array of main system components with:
   - name: component name
   - type: component type (frontend, backend, database, cache, queue, etc.)
   - description: what this component does
   - technologies: recommended technologies for this component
3. "data_flow" - Description of how data flows through the system
4. "api_gateway" - API gateway configuration if needed
5. "security_layers" - Security considerations
6. "scalability_approach" - How the system will scale
7. "infrastructure" - Recommended infrastructure (cloud, on-premise, hybrid)
8. "external_services" - Any external services to integrate
9. "deployment_strategy" - Recommended deployment approach

Return ONLY valid JSON, no markdown, no explanations. Start with { and end with }.
`;

  try {
    // Call LLM API
    const rawResponse = await callLLM(prompt);
    
    // Clean the output
    const cleanedResponse = cleanLLMOutput(rawResponse);
    
    // Parse JSON safely
    let design = safeJsonParse(cleanedResponse);
    
    // If parse fails, try to extract JSON
    if (!design) {
      console.log('First JSON parse failed in stage2, attempting recovery...');
      const jsonMatch = cleanedResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        design = safeJsonParse(jsonMatch[0]);
      }
    }
    
    // If still no valid JSON, return fallback design
    if (!design) {
      console.warn('Could not parse LLM response in stage2, using fallback design');
      design = createFallbackDesign(intent);
    }
    
    // Add metadata
    design.stage = 'stage2_design';
    design.intent_ref = intent.original_prompt;
    design.timestamp = new Date().toISOString();
    
    return design;
    
  } catch (error) {
    console.error('Error in stage2_design:', error.message);
    throw new Error(`Design generation failed: ${error.message}`);
  }
}

/**
 * Creates a fallback design when LLM API fails.
 * 
 * @param {object} intent - The intent object
 * @returns {object} - Basic design object
 */
function createFallbackDesign(intent) {
  const appType = intent.app_type || 'web app';
  
  let architectureType = 'monolithic';
  if (appType === 'API' || intent.complexity === 'complex') {
    architectureType = 'microservices';
  } else if (appType === 'mobile app') {
    architectureType = 'SPA with API';
  }
  
  return {
    architecture_type: architectureType,
    components: [
      {
        name: 'Frontend',
        type: 'frontend',
        description: 'User interface layer',
        technologies: ['React', 'HTML/CSS', 'JavaScript']
      },
      {
        name: 'Backend API',
        type: 'backend',
        description: 'Server-side logic and API endpoints',
        technologies: ['Node.js', 'Express']
      },
      {
        name: 'Database',
        type: 'database',
        description: 'Data persistence layer',
        technologies: ['PostgreSQL', 'MongoDB']
      }
    ],
    data_flow: 'User → Frontend → API → Database',
    api_gateway: { enabled: false },
    security_layers: ['HTTPS', 'Input validation'],
    scalability_approach: 'Vertical scaling initially',
    infrastructure: 'Cloud (AWS/Azure/GCP)',
    external_services: [],
    deployment_strategy: 'Containerized deployment',
    stage: 'stage2_design',
    intent_ref: intent.original_prompt,
    timestamp: new Date().toISOString(),
    is_fallback: true
  };
}

module.exports = {
  generateDesign
};