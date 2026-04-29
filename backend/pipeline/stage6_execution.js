/**
 * backend/pipeline/stage6_execution.js
 * 
 * Stage 6: Execution Check
 * 
 * This stage simulates execution of the generated configuration to validate:
 * - Endpoint validity: Check if all endpoints are properly defined
 * - Database relations: Verify foreign keys and relationships
 * - UI data flow: Ensure UI can properly consume API data
 * 
 * This is a simulation - not actual execution against a running system.
 */

const { callLLM, cleanLLMOutput, safeJsonParse } = require('../utils/llm');

/**
 * Simulates execution of the complete configuration.
 * Validates endpoints, DB relations, and UI data flow.
 * 
 * @param {object} schema - The repaired schema from Stage 5
 * @param {object} intent - The intent object from Stage 1
 * @param {object} design - The design object from Stage 2
 * @returns {Promise<object>} - Execution check results
 */
async function executeCheck(schema, intent, design) {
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

  const executionResults = {
    stage: 'stage6_execution_check',
    timestamp: new Date().toISOString(),
    is_ready: true,
    checks: {
      endpoints: { valid: false, details: [] },
      database: { valid: false, details: [] },
      ui_data_flow: { valid: false, details: [] }
    },
    summary: {
      total_checks: 0,
      passed: 0,
      failed: 0,
      warnings: 0
    }
  };

  // 1. Validate endpoints
  const endpointValidation = validateEndpoints(schema);
  executionResults.checks.endpoints = endpointValidation;

  // 2. Validate database relations
  const dbValidation = validateDatabaseRelations(schema);
  executionResults.checks.database = dbValidation;

  // 3. Validate UI data flow
  const uiFlowValidation = validateUIDataFlow(schema);
  executionResults.checks.ui_data_flow = uiFlowValidation;

  // Calculate summary
  const allChecks = [
    ...executionResults.checks.endpoints.details,
    ...executionResults.checks.database.details,
    ...executionResults.checks.ui_data_flow.details
  ];
  
  executionResults.summary.total_checks = allChecks.length;
  executionResults.summary.passed = allChecks.filter(c => c.status === 'pass').length;
  executionResults.summary.failed = allChecks.filter(c => c.status === 'fail').length;
  executionResults.summary.warnings = allChecks.filter(c => c.status === 'warn').length;
  
  // Set overall readiness: Only failures make is_ready false. Warnings are okay.
  executionResults.is_ready = executionResults.summary.failed === 0;

  return executionResults;
}

/**
 * Validates all API endpoints for correctness.
 */
function validateEndpoints(schema) {
  const result = {
    valid: true,
    details: []
  };

  const endpoints = Array.isArray(schema.api_schema?.endpoints) ? schema.api_schema.endpoints : [];
  
  if (endpoints.length === 0) {
    result.valid = false;
    result.details.push({
      check: 'endpoint_count',
      status: 'fail',
      message: 'No endpoints defined'
    });
    return result;
  }

  // Check each endpoint
  endpoints.forEach(endpoint => {
    const checks = [];
    
    // Check method
    if (!endpoint.method) {
      checks.push({
        check: 'endpoint_method',
        status: 'fail',
        message: `Endpoint ${endpoint.path} missing HTTP method`
      });
      result.valid = false;
    } else if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(endpoint.method)) {
      checks.push({
        check: 'endpoint_method',
        status: 'fail',
        message: `Endpoint ${endpoint.path} has invalid method: ${endpoint.method}`
      });
      result.valid = false;
    }
    
    // Check path
    if (!endpoint.path) {
      checks.push({
        check: 'endpoint_path',
        status: 'fail',
        message: 'Endpoint missing path'
      });
      result.valid = false;
    } else if (!endpoint.path.startsWith('/api/')) {
      checks.push({
        check: 'endpoint_path',
        status: 'warn',
        message: `Endpoint ${endpoint.path} should start with /api/`
      });
    }
    
    // Check description
    if (!endpoint.description) {
      checks.push({
        check: 'endpoint_description',
        status: 'warn',
        message: `Endpoint ${endpoint.path} missing description`
      });
    }
    
    // Check request/response schemas
    if (!endpoint.request_schema) {
      checks.push({
        check: 'endpoint_request_schema',
        status: 'warn',
        message: `Endpoint ${endpoint.path} missing request schema`
      });
    }
    
    if (!endpoint.response_schema) {
      checks.push({
        check: 'endpoint_response_schema',
        status: 'warn',
        message: `Endpoint ${endpoint.path} missing response schema`
      });
    }
    
    result.details.push(...checks);
  });

  // Add overall endpoint check
  result.details.unshift({
    check: 'endpoints_defined',
    status: 'pass',
    message: `${endpoints.length} endpoints validated`
  });

  return result;
}

/**
 * Validates database relations and constraints.
 */
function validateDatabaseRelations(schema) {
  const result = {
    valid: true,
    details: []
  };

  const tables = Array.isArray(schema.db_schema?.tables) ? schema.db_schema.tables : [];
  const relationships = Array.isArray(schema.db_schema?.relationships) ? schema.db_schema.relationships : [];
  
  if (tables.length === 0) {
    result.valid = false;
    result.details.push({
      check: 'db_tables',
      status: 'fail',
      message: 'No database tables defined'
    });
    return result;
  }

  // Check each table
  tables.forEach(table => {
    const columns = Array.isArray(table.columns) ? table.columns : [];
    
    // Check table has columns
    if (columns.length === 0) {
      result.details.push({
        check: 'table_columns',
        status: 'fail',
        message: `Table "${table.name}" has no columns`
      });
      result.valid = false;
    }
    
    // Check table has primary key (id column)
    const hasId = columns.some(col => {
      const name = typeof col === 'string' ? col : col.name || '';
      return name === 'id' || name.endsWith('_id');
    });
    
    if (!hasId) {
      result.details.push({
        check: 'table_primary_key',
        status: 'warn',
        message: `Table "${table.name}" may be missing primary key (id column)`
      });
    }
  });

  // Check relationships
  relationships.forEach(rel => {
    if (!rel.from || !rel.to) {
      result.details.push({
        check: 'relationship_definition',
        status: 'fail',
        message: 'Invalid relationship: missing from/to fields'
      });
      result.valid = false;
    }
  });

  // Add overall DB check
  result.details.unshift({
    check: 'database_structure',
    status: 'pass',
    message: `${tables.length} tables, ${relationships.length} relationships validated`
  });

  return result;
}

/**
 * Validates UI to API data flow.
 */
function validateUIDataFlow(schema) {
  const result = {
    valid: true,
    details: []
  };

  const uiPages = Array.isArray(schema.ui_schema?.pages) ? schema.ui_schema.pages : [];
  const apiEndpoints = Array.isArray(schema.api_schema?.endpoints) ? schema.api_schema.endpoints : [];
  
  if (uiPages.length === 0) {
    result.valid = false;
    result.details.push({
      check: 'ui_pages',
      status: 'fail',
      message: 'No UI pages defined'
    });
    return result;
  }

  // Check each UI page has API connection
  uiPages.forEach(page => {
    const pageName = page.name || '';
    const pagePath = page.path || '';
    
    // Find related API endpoints
    const relatedEndpoints = apiEndpoints.filter(endpoint => {
      const endpointPath = endpoint.path || '';
      const pathPart = pagePath.split('/')[1] || '';
      return (pageName && endpointPath.toLowerCase().includes(pageName.toLowerCase())) ||
             (pathPart && endpointPath.toLowerCase().includes(pathPart.toLowerCase()));
    });
    
    if (relatedEndpoints.length === 0 && page.path !== '/') {
      result.details.push({
        check: 'ui_api_connection',
        status: 'warn',
        message: `Page "${page.name}" has no corresponding API endpoints`
      });
    }
  });

  // Check navigation
  const navigation = Array.isArray(schema.ui_schema?.navigation) ? schema.ui_schema.navigation : [];
  if (navigation.length === 0) {
    result.details.push({
      check: 'ui_navigation',
      status: 'warn',
      message: 'No navigation defined'
    });
  }

  // Add overall UI flow check
  result.details.unshift({
    check: 'ui_data_flow',
    status: 'pass',
    message: `${uiPages.length} pages validated for data flow`
  });

  return result;
}

module.exports = {
  executeCheck
};