/**
 * backend/pipeline/stage4_validation.js
 * 
 * Stage 4: Schema Validation
 * 
 * This stage validates the generated schemas for consistency and completeness:
 * - UI ↔ API mismatches: Check if UI components match API endpoints
 * - API ↔ DB mismatches: Verify API can interact with database
 * - Missing endpoints: Identify endpoints that should exist
 * - Undefined derived fields: Check computed/derived fields
 * - Schema inconsistencies: Find conflicting field definitions
 */

const { callLLM, cleanLLMOutput, safeJsonParse } = require('../utils/llm');

/**
 * Validates the generated schemas for consistency and completeness.
 * 
 * @param {object} schema - The schema object from Stage 3
 * @param {object} intent - The intent object from Stage 1
 * @param {object} design - The design object from Stage 2
 * @returns {object} - Validation results (Note: This is synchronous in the current implementation)
 */
function validateSchemas(schema, intent, design) {
  // Validate inputs
  if (!schema || typeof schema !== 'object') {
    throw new Error('Invalid input: schema object is required');
  }
  
  if (!intent || typeof intent !== 'object') {
    throw new Error('Invalid input: intent object is required');
  }
  
  if (!design || typeof design !== 'object') {
    throw new Error('Invalid input: design object is required');
  }

  const validationResults = {
    stage: 'stage4_validation',
    timestamp: new Date().toISOString(),
    is_valid: true,
    issues: [],
    warnings: [],
    summary: {
      total_checks: 0,
      passed: 0,
      failed: 0
    }
  };

  // 1. Validate UI ↔ API consistency
  const uiApiValidation = validateUIApiConsistency(schema);
  validationResults.issues.push(...uiApiValidation.issues);
  validationResults.warnings.push(...uiApiValidation.warnings);

  // 2. Validate API ↔ DB consistency
  const apiDbValidation = validateAPIDbConsistency(schema);
  validationResults.issues.push(...apiDbValidation.issues);
  validationResults.warnings.push(...apiDbValidation.warnings);

  // 3. Check for missing endpoints
  const missingEndpoints = checkMissingEndpoints(schema, intent);
  validationResults.issues.push(...missingEndpoints.issues);

  // 4. Check for undefined derived fields
  const derivedFields = checkDerivedFields(schema);
  validationResults.warnings.push(...derivedFields.warnings);

  // 5. Check schema inconsistencies
  const inconsistencies = checkSchemaInconsistencies(schema);
  validationResults.issues.push(...inconsistencies.issues);

  // 6. Validate API Endpoint Metadata (NEW)
  const endpointMetadata = validateAPIEndpointMetadata(schema);
  validationResults.issues.push(...endpointMetadata.issues);

  // Calculate summary
  validationResults.summary.total_checks = 
    validationResults.issues.length + validationResults.warnings.length;
  validationResults.summary.failed = validationResults.issues.length;
  validationResults.summary.passed = validationResults.warnings.length;
  
  // Set overall validity
  validationResults.is_valid = validationResults.issues.length === 0;

  return validationResults;
}

/**
 * Validates UI and API consistency.
 */
function validateUIApiConsistency(schema) {
  const result = { issues: [], warnings: [] };
  
  const uiPages = Array.isArray(schema.ui_schema?.pages) ? schema.ui_schema.pages : [];
  const apiEndpoints = Array.isArray(schema.api_schema?.endpoints) ? schema.api_schema.endpoints : [];
  
  // Check if each UI page has corresponding API endpoints
  uiPages.forEach(page => {
    const pagePath = page.path || '';
    const pageName = page.name || '';
    
    if (pagePath !== '/' && !pagePath.includes('about')) {
      // Check if there's a related API endpoint
      const hasRelatedApi = apiEndpoints.some(endpoint => {
        const endpointPath = endpoint.path || '';
        return endpointPath.toLowerCase().includes(pageName.toLowerCase());
      });
      
      if (!hasRelatedApi && pageName) {
        result.warnings.push({
          type: 'UI_API_MISMATCH',
          message: `Page "${pageName}" may not have corresponding API endpoints`,
          severity: 'warning'
        });
      }
    }
  });
  
  return result;
}

/**
 * Validates API and DB consistency.
 */
function validateAPIDbConsistency(schema) {
  const result = { issues: [], warnings: [] };
  
  const apiEndpoints = Array.isArray(schema.api_schema?.endpoints) ? schema.api_schema.endpoints : [];
  const dbTables = Array.isArray(schema.db_schema?.tables) ? schema.db_schema.tables : [];
  
  // Check if POST/PUT endpoints have corresponding tables
  apiEndpoints.forEach(endpoint => {
    const method = endpoint.method || '';
    const path = endpoint.path || '';
    
    if (method === 'POST' || method === 'PUT') {
      const tableName = path.split('/')[2] || ''; // Extract resource name safely
      const hasTable = dbTables.some(table => {
        const tName = table.name || '';
        return tName.toLowerCase() === tableName.toLowerCase();
      });
      
      if (!hasTable && tableName) {
        result.warnings.push({
          type: 'API_DB_MISMATCH',
          message: `Endpoint "${endpoint.method} ${endpoint.path}" may not have a corresponding database table`,
          severity: 'warning'
        });
      }
    }
  });
  
  return result;
}

/**
 * Checks for missing essential endpoints.
 */
function checkMissingEndpoints(schema, intent) {
  const result = { issues: [] };
  
  const apiEndpoints = Array.isArray(schema.api_schema?.endpoints) ? schema.api_schema.endpoints : [];
  const endpointPaths = apiEndpoints.map(e => e.path || '');
  
  // Check for common endpoints that should exist
  const essentialEndpoints = [
    { path: '/api/health', reason: 'Health check endpoint' },
    { path: '/api/me', reason: 'Current user endpoint (for authenticated users)' }
  ];
  
  essentialEndpoints.forEach(essential => {
    if (!endpointPaths.includes(essential.path)) {
      result.issues.push({
        type: 'MISSING_ENDPOINT',
        message: `Missing essential endpoint: ${essential.path} - ${essential.reason}`,
        severity: 'error',
        suggested_fix: essential.path
      });
    }
  });
  
  return result;
}

/**
 * Checks for undefined derived fields.
 */
function checkDerivedFields(schema) {
  const result = { warnings: [] };
  
  const dbTables = Array.isArray(schema.db_schema?.tables) ? schema.db_schema.tables : [];
  
  dbTables.forEach(table => {
    const columns = Array.isArray(table.columns) ? table.columns : [];
    const hasComputedColumns = columns.some(col => {
      const colName = (typeof col === 'string' ? col : col.name) || '';
      return colName.includes('_at') || colName.includes('_count') || colName.includes('total_');
    });
    
    if (hasComputedColumns) {
      result.warnings.push({
        type: 'DERIVED_FIELDS',
        message: `Table "${table.name}" may have derived/computed fields that need business logic`,
        severity: 'warning'
      });
    }
  });
  
  return result;
}

/**
 * Checks for schema inconsistencies.
 */
function checkSchemaInconsistencies(schema) {
  const result = { issues: [] };
  
  // Check for empty schemas
  if (!schema.ui_schema || Object.keys(schema.ui_schema).length === 0) {
    result.issues.push({
      type: 'EMPTY_SCHEMA',
      message: 'UI Schema is empty',
      severity: 'error'
    });
  }
  
  if (!schema.api_schema || Object.keys(schema.api_schema).length === 0) {
    result.issues.push({
      type: 'EMPTY_SCHEMA',
      message: 'API Schema is empty',
      severity: 'error'
    });
  }
  
  if (!schema.db_schema || Object.keys(schema.db_schema).length === 0) {
    result.issues.push({
      type: 'EMPTY_SCHEMA',
      message: 'DB Schema is empty',
      severity: 'error'
    });
  }
  
  return result;
}

/**
 * Validates that API endpoints have all required metadata fields and correct path prefix.
 */
function validateAPIEndpointMetadata(schema) {
  const result = { issues: [] };
  const endpoints = Array.isArray(schema.api_schema?.endpoints) ? schema.api_schema.endpoints : [];
  
  const requiredFields = [
    'method',
    'path',
    'auth_required',
    'allowed_roles',
    'request_schema',
    'response_schema',
    'validation_rules'
  ];
  
  endpoints.forEach((endpoint, index) => {
    const path = endpoint.path || '';
    
    // Check path prefix
    if (!path.startsWith('/api/')) {
      result.issues.push({
        type: 'INVALID_PATH_PREFIX',
        message: `Endpoint at index ${index} ("${path}") does not start with "/api/"`,
        severity: 'error',
        endpoint_index: index,
        suggested_fix: `/api${path.startsWith('/') ? '' : '/'}${path}`
      });
    }
    
    // Check required fields
    requiredFields.forEach(field => {
      if (endpoint[field] === undefined) {
        result.issues.push({
          type: 'MISSING_METADATA',
          message: `Endpoint "${endpoint.method || '??'} ${path}" is missing required field: ${field}`,
          severity: 'error',
          endpoint_index: index,
          field: field
        });
      }
    });
  });
  
  return result;
}

module.exports = {
  validateSchemas
};