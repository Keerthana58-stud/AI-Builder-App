/**
 * backend/pipeline/stage5_repair.js
 * 
 * Stage 5: Schema Repair
 * 
 * This stage fixes only the problematic parts identified in Stage 4.
 * It does NOT regenerate the entire schema - it only repairs what's broken.
 * 
 * Key principles:
 * - Only fix identified issues
 * - Preserve all valid schema parts
 * - Add missing endpoints like /api/me
 * - Don't regenerate, only repair
 */

const { callLLM, cleanLLMOutput, safeJsonParse } = require('../utils/llm');

/**
 * Repairs the schema based on validation results.
 * Only fixes problematic parts, does NOT regenerate entire schema.
 * 
 * @param {object} schema - The schema object from Stage 3
 * @param {object} validation - The validation results from Stage 4
 * @returns {Promise<object>} - Repaired schema
 * @throws {Error} - If repair fails
 */
async function repairSchemas(schema, validation) {
  // Validate inputs
  if (!schema || typeof schema !== 'object') {
    throw new Error('Invalid input: schema object is required');
  }
  
  if (!validation || typeof validation !== 'object') {
    throw new Error('Invalid input: validation object is required');
  }

  // Create a deep copy of the schema to avoid mutation
  let repairedSchema = JSON.parse(JSON.stringify(schema));
  
  // Track repairs made
  const repairs = {
    stage: 'stage5_repair',
    timestamp: new Date().toISOString(),
    repairs_made: [],
    endpoints_added: [],
    fixes_applied: 0
  };

  if (!validation.issues || validation.issues.length === 0) {
    return repairedSchema;
  }

  // 1. Fix missing endpoints
  const missingEndpoints = validation.issues.filter(
    issue => issue.type === 'MISSING_ENDPOINT'
  );
  
  for (const issue of missingEndpoints) {
    const addedEndpoint = addMissingEndpoint(repairedSchema, issue.suggested_fix);
    if (addedEndpoint) {
      repairs.endpoints_added.push(issue.suggested_fix);
      repairs.fixes_applied++;
    }
  }

  // 2. Fix empty schemas with minimal valid data
  const emptySchemas = validation.issues.filter(
    issue => issue.type === 'EMPTY_SCHEMA'
  );
  
  for (const issue of emptySchemas) {
    const fixed = fixEmptySchema(repairedSchema, issue.message);
    if (fixed) {
      repairs.repairs_made.push(issue.message);
      repairs.fixes_applied++;
    }
  }

  // 3. Fix invalid path prefixes (NEW)
  const invalidPaths = validation.issues.filter(
    issue => issue.type === 'INVALID_PATH_PREFIX'
  );
  
  for (const issue of invalidPaths) {
    const endpoint = repairedSchema.api_schema.endpoints[issue.endpoint_index];
    if (endpoint) {
      const oldPath = endpoint.path;
      endpoint.path = issue.suggested_fix;
      repairs.repairs_made.push(`Fixed path prefix: ${oldPath} -> ${endpoint.path}`);
      repairs.fixes_applied++;
    }
  }

  // 4. Fix missing metadata fields (NEW)
  const missingMetadata = validation.issues.filter(
    issue => issue.type === 'MISSING_METADATA'
  );
  
  for (const issue of missingMetadata) {
    const endpoint = repairedSchema.api_schema.endpoints[issue.endpoint_index];
    if (endpoint && issue.field) {
      // Inject missing metadata field with reasonable default
      const defaults = {
        auth_required: false,
        allowed_roles: ['user'],
        request_schema: {},
        response_schema: {},
        validation_rules: []
      };
      
      endpoint[issue.field] = defaults[issue.field] !== undefined ? defaults[issue.field] : null;
      repairs.repairs_made.push(`Added missing field "${issue.field}" to endpoint "${endpoint.path}"`);
      repairs.fixes_applied++;
    }
  }

  // 5. Use LLM to intelligently repair remaining complex issues
  if (validation.issues.length > repairs.fixes_applied) {
    const complexIssues = validation.issues.filter(issue => 
      !['MISSING_ENDPOINT', 'EMPTY_SCHEMA', 'INVALID_PATH_PREFIX', 'MISSING_METADATA'].includes(issue.type)
    );
    
    if (complexIssues.length > 0) {
      const llmRepair = await repairWithLLM(schema, complexIssues);
      if (llmRepair) {
        repairedSchema = mergeRepairs(repairedSchema, llmRepair);
        repairs.fixes_applied += complexIssues.length;
        repairs.repairs_made.push(`Performed LLM repair for ${complexIssues.length} issues`);
      }
    }
  }

  // Add repair metadata
  repairedSchema.stage = 'stage5_repair';
  repairedSchema.repair_info = repairs;
  repairedSchema.timestamp = new Date().toISOString();

  return repairedSchema;
}

/**
 * Adds a missing endpoint to the API schema.
 */
function addMissingEndpoint(schema, endpointPath) {
  if (!schema.api_schema) {
    schema.api_schema = { endpoints: [] };
  }
  
  if (!schema.api_schema.endpoints) {
    schema.api_schema.endpoints = [];
  }
  
  // Check if endpoint already exists
  const exists = schema.api_schema.endpoints.some(e => e.path === endpointPath);
  if (exists) {
    return false;
  }

  // Define endpoint templates
  const endpointTemplates = {
    '/api/health': {
      method: 'GET',
      path: '/api/health',
      description: 'Health check endpoint',
      auth_required: false,
      allowed_roles: ['guest', 'user', 'admin'],
      request_schema: {},
      response_schema: { status: 'string' },
      validation_rules: []
    },
    '/api/me': {
      method: 'GET',
      path: '/api/me',
      description: 'Get current authenticated user',
      auth_required: true,
      allowed_roles: ['user', 'admin'],
      request_schema: {},
      response_schema: { id: 'string', email: 'string', name: 'string' },
      validation_rules: []
    }
  };

  const template = endpointTemplates[endpointPath];
  if (template) {
    schema.api_schema.endpoints.push(template);
    return true;
  }

  // Generic endpoint for unknown paths
  schema.api_schema.endpoints.push({
    method: 'GET',
    path: endpointPath,
    description: `Auto-generated endpoint for ${endpointPath}`,
    auth_required: false,
    allowed_roles: ['user'],
    request_schema: {},
    response_schema: {},
    validation_rules: []
  });

  return true;
}

/**
 * Fixes empty schema sections.
 */
function fixEmptySchema(schema, message) {
  const schemaType = message.toLowerCase();
  
  if (schemaType.includes('ui') && (!schema.ui_schema || Object.keys(schema.ui_schema).length === 0)) {
    schema.ui_schema = {
      pages: [{ name: 'Home', path: '/', component: 'HomePage' }],
      components: ['Header', 'Footer'],
      layouts: ['MainLayout'],
      navigation: [{ label: 'Home', path: '/' }],
      forms: []
    };
    return true;
  }
  
  if (schemaType.includes('api') && (!schema.api_schema || Object.keys(schema.api_schema).length === 0)) {
    schema.api_schema = {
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
        }
      ]
    };
    return true;
  }
  
  if (schemaType.includes('db') && (!schema.db_schema || Object.keys(schema.db_schema).length === 0)) {
    schema.db_schema = {
      tables: [{ name: 'users', columns: ['id', 'email', 'name', 'created_at'] }],
      relationships: [],
      indexes: []
    };
    return true;
  }

  return false;
}

/**
 * Uses LLM to repair complex issues.
 */
async function repairWithLLM(schema, issues) {
  const prompt = `
You are a Schema Repair Agent. Your task is to fix specific issues in a schema
without regenerating the entire schema.

Current Schema:
${JSON.stringify(schema, null, 2)}

Issues to fix:
${JSON.stringify(issues, null, 2)}

Fix ONLY the issues mentioned above. Return the fixed schema parts in JSON format.
Do NOT regenerate the entire schema - only fix what's broken.

Return ONLY valid JSON with the fixed schema. Start with { and end with }.
`;

  try {
    const rawResponse = await callLLM(prompt);
    const cleanedResponse = cleanLLMOutput(rawResponse);
    return safeJsonParse(cleanedResponse);
  } catch (error) {
    console.error('LLM repair failed:', error.message);
    return null;
  }
}

/**
 * Merges repair results with the original schema.
 */
function mergeRepairs(original, repairs) {
  // Merge API endpoints
  if (repairs.api_schema && repairs.api_schema.endpoints) {
    if (!original.api_schema) {
      original.api_schema = { endpoints: [] };
    }
    
    repairs.api_schema.endpoints.forEach(endpoint => {
      const exists = original.api_schema.endpoints.some(
        e => e.path === endpoint.path && e.method === endpoint.method
      );
      
      if (!exists) {
        original.api_schema.endpoints.push(endpoint);
      }
    });
  }

  return original;
}

module.exports = {
  repairSchemas
};