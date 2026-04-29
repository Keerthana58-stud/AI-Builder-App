/**
 * backend/routes/generate.js
 * 
 * POST /api/generate
 * 
 * This endpoint accepts a natural language prompt and runs it through
 * the complete 6-stage pipeline:
 * 1. Intent Extraction
 * 2. Architecture Design
 * 3. Schema Generation
 * 4. Schema Validation
 * 5. Schema Repair
 * 6. Execution Check
 * 
 * Returns a complete, validated application configuration.
 */

const express = require('express');
const router = express.Router();

// Import pipeline stages
const { extractIntent } = require('../pipeline/stage1_intent');
const { generateDesign } = require('../pipeline/stage2_design');
const { generateSchemas } = require('../pipeline/stage3_schema');
const { validateSchemas } = require('../pipeline/stage4_validation');
const { repairSchemas } = require('../pipeline/stage5_repair');
const { executeCheck } = require('../pipeline/stage6_execution');

/**
 * POST /api/generate
 * 
 * Input:
 * {
 *   "prompt": "user natural language request"
 * }
 * 
 * Output:
 * {
 *   "stage1_intent": {},
 *   "stage2_design": {},
 *   "stage3_schema": {},
 *   "stage4_validation": {},
 *   "stage5_repair": {},
 *   "stage6_execution_check": {}
 * }
 */
router.post('/', async (req, res) => {
  try {
    // Extract input
    const { prompt } = req.body;

    // Validate input
    if (!prompt) {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: prompt',
        message: 'Please provide a "prompt" field with your natural language request'
      });
    }

    if (typeof prompt !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Invalid input type',
        message: 'The "prompt" field must be a string'
      });
    }

    if (prompt.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Empty prompt',
        message: 'The "prompt" field cannot be empty'
      });
    }

    console.log('\n========================================');
    console.log('Starting AI Platform Compiler Pipeline');
    console.log('========================================');
    console.log(`Input prompt: "${prompt.substring(0, 100)}..."`);

    // Stage 1: Intent Extraction
    console.log('\n[Stage 1/6] Extracting intent...');
    const stage1Intent = await extractIntent(prompt);
    console.log('[Stage 1/6] ✓ Intent extracted');

    // Stage 2: Architecture Design
    console.log('\n[Stage 2/6] Generating architecture design...');
    const stage2Design = await generateDesign(stage1Intent);
    console.log('[Stage 2/6] ✓ Design generated');

    // Stage 3: Schema Generation
    console.log('\n[Stage 3/6] Generating schemas...');
    const stage3Schema = await generateSchemas(stage1Intent, stage2Design);
    console.log('[Stage 3/6] ✓ Schemas generated');

    // Stage 4: Schema Validation
    console.log('\n[Stage 4/6] Validating schemas...');
    const stage4Validation = validateSchemas(stage3Schema, stage1Intent, stage2Design);
    console.log(`[Stage 4/6] ✓ Validation complete (${stage4Validation.issues.length} issues, ${stage4Validation.warnings.length} warnings)`);

    // Stage 5: Schema Repair
    console.log('\n[Stage 5/6] Repairing schemas...');
    const stage5Repair = await repairSchemas(stage3Schema, stage4Validation);
    console.log(`[Stage 5/6] ✓ Repair complete (${stage5Repair.repair_info?.fixes_applied || 0} fixes applied)`);

    // Stage 6: Execution Check
    console.log('\n[Stage 6/6] Running execution checks...');
    const stage6Execution = await executeCheck(stage5Repair, stage1Intent, stage2Design);
    console.log(`[Stage 6/6] ✓ Execution check complete (${stage6Execution.summary.passed}/${stage6Execution.summary.total_checks} checks passed)`);

    console.log('\n========================================');
    console.log('Pipeline Complete!');
    console.log('========================================\n');

    // Return complete response
    res.json({
      success: true,
      stage1_intent: stage1Intent,
      stage2_design: stage2Design,
      stage3_schema: stage3Schema,
      stage4_validation: stage4Validation,
      stage5_repair: stage5Repair,
      stage6_execution_check: stage6Execution
    });

  } catch (error) {
    console.error('\n❌ Pipeline Error:', error.message);
    
    // Handle specific error types
    if (error.message.includes('GROK_API_KEY')) {
      return res.status(500).json({
        success: false,
        error: 'Configuration error',
        message: 'GROK_API_KEY is not set. Please configure your environment variables.'
      });
    }

    if (error.message.includes('JSON parsing')) {
      return res.status(500).json({
        success: false,
        error: 'Parse error',
        message: 'Failed to parse LLM response. Please try again.',
        details: error.message
      });
    }

    // Generic server error
    res.status(500).json({
      success: false,
      error: 'Pipeline execution failed',
      message: error.message
    });
  }
});

module.exports = router;