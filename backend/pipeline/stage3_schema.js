/**
 * backend/pipeline/stage3_schema.js
 * 
 * Stage 3: Schema Generation
 * 
 * This stage generates comprehensive schemas for the application:
 * - UI Schema: Frontend components, pages, layouts
 * - API Schema: REST endpoints, request/response formats
 * - DB Schema: Database tables, relationships, indexes
 * - Auth Schema: Authentication and authorization rules
 * - Business Rules: Validation rules, workflows, logic
 */

const { callLLM, cleanLLMOutput, safeJsonParse } = require('../utils/llm');

/**
 * Generates all application schemas based on intent and design.
 * 
 * @param {object} intent - The intent object from Stage 1
 * @param {object} design - The design object from Stage 2
 * @returns {Promise<object>} - Complete schema object
 * @throws {Error} - If schema generation fails
 */
async function generateSchemas(intent, design) {
  // Validate inputs
  if (!intent || typeof intent !== 'object') {
    throw new Error('Invalid input: intent object is required');
  }
  
  if (!design || typeof design !== 'object') {
    throw new Error('Invalid input: design object is required');
  }

  // Create the prompt for the LLM to generate schemas
  const prompt = `
You are an AI Platform Schema Generator. Your task is to generate comprehensive
application schemas based on the intent and design.

Intent (Stage 1):
${JSON.stringify(intent, null, 2)}

Architecture Design (Stage 2):
${JSON.stringify(design, null, 2)}

Generate a complete schema package in JSON format with the following sections:

1. "ui_schema" - Frontend schema with:
   - pages: Array of pages/routes
   - components: Key UI components
   - layouts: Page layouts
   - navigation: Navigation structure
   - forms: Form definitions

2. "api_schema" - API schema with:
   - endpoints: Array of API endpoints. 
   - CRITICAL: ALL paths must start with "/api/".
   - Each endpoint MUST include these fields:
     - "method": HTTP method (GET, POST, etc.)
     - "path": URL path starting with /api/
     - "description": what it does
     - "auth_required": boolean
     - "allowed_roles": array of strings (e.g. ["user", "admin"])
     - "request_schema": object describing input
     - "response_schema": object describing output
     - "validation_rules": array of specific validation requirements

3. "db_schema" - Database schema with:
   - tables: Database tables/collections
   - relationships: Foreign key relationships
   - indexes: Recommended indexes

4. "auth_schema" - Authentication schema with:
   - methods: Authentication methods (JWT, OAuth, etc.)
   - roles: User roles and permissions
   - protected_routes: Protected endpoint definitions

5. "business_rules" - Business logic with:
   - validations: Input validation rules
   - workflows: Business workflows
   - calculations: Business calculations

Return ONLY valid JSON, no markdown, no explanations. Start with { and end with }.
`;

  try {
    // Call LLM API
    const rawResponse = await callLLM(prompt);
    
    // Clean the output
    const cleanedResponse = cleanLLMOutput(rawResponse);
    
    // Parse JSON safely
    let schema = safeJsonParse(cleanedResponse);
    
    // If parse fails, try to extract JSON
    if (!schema) {
      console.log('First JSON parse failed in stage3, attempting recovery...');
      const jsonMatch = cleanedResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        schema = safeJsonParse(jsonMatch[0]);
      }
    }
    
    // If still no valid JSON, return fallback schema
    if (!schema) {
      console.warn('Could not parse LLM response in stage3, using fallback schema');
      schema = createFallbackSchema(intent, design);
    }
    
    // Add metadata
    schema.stage = 'stage3_schema';
    schema.intent_ref = intent.original_prompt;
    schema.timestamp = new Date().toISOString();
    
    return schema;
    
  } catch (error) {
    console.error('Error in stage3_schema:', error.message);
    throw new Error(`Schema generation failed: ${error.message}`);
  }
}

/**
 * Creates a fallback schema when LLM API fails.
 * 
 * @param {object} intent - The intent object
 * @param {object} design - The design object
 * @returns {object} - Basic schema object
 */
function createFallbackSchema(intent, design) {
  return {
    ui_schema: {
      pages: [
        { name: 'Home', path: '/', component: 'HomePage' },
        { name: 'About', path: '/about', component: 'AboutPage' }
      ],
      components: ['Header', 'Footer', 'Button', 'Input'],
      layouts: ['MainLayout'],
      navigation: [{ label: 'Home', path: '/' }],
      forms: []
    },
    api_schema: {
      endpoints: [
        { 
          method: 'GET', 
          path: '/api/health', 
          description: 'Health check',
          auth_required: false,
          allowed_roles: ['guest', 'user', 'admin'],
          request_schema: {},
          response_schema: { status: 'string' },
          validation_rules: []
        },
        { 
          method: 'GET', 
          path: '/api/users', 
          description: 'List users',
          auth_required: true,
          allowed_roles: ['admin'],
          request_schema: {},
          response_schema: { users: 'array' },
          validation_rules: []
        }
      ]
    },
    db_schema: {
      tables: [
        { name: 'users', columns: ['id', 'email', 'name', 'created_at'] }
      ],
      relationships: [],
      indexes: [{ table: 'users', columns: ['email'], unique: true }]
    },
    auth_schema: {
      methods: ['JWT'],
      roles: ['user', 'admin'],
      protected_routes: ['/api/users']
    },
    business_rules: {
      validations: ['email format', 'required fields'],
      workflows: [],
      calculations: []
    },
    stage: 'stage3_schema',
    intent_ref: intent.original_prompt,
    timestamp: new Date().toISOString(),
    is_fallback: true
  };
}

module.exports = {
  generateSchemas
};