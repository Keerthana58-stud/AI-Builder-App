/**
 * server.js
 * 
 * AI Platform Compiler - Main Entry Point
 * 
 * A compiler-style system that converts natural language app requests
 * into structured, validated, and executable application configurations.
 * 
 * Endpoints:
 * - POST /api/generate - Generate complete app configuration
 * - GET  /health       - Health check
 * 
 * Environment Variables:
 * - GROK_API_KEY      - Grok API key (required)
 * - PORT              - Server port (default: 3000)
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const generateRoutes = require('./backend/routes/generate');

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve frontend static files from 'public' directory
app.use(express.static('public'));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Root route - serve frontend or JSON message
app.get('/', (req, res) => {
  // If request is from browser, express.static will handle index.html if it exists in public/
  // This is a fallback
  res.json({ message: 'AI App Compiler backend is running' });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'AI App Compiler',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Backward compatibility or legacy health check (optional but keeping specified endpoints)
app.get('/health', (req, res) => {
  res.redirect('/api/health');
});

// API routes
app.use('/api/generate', generateRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Not found',
    message: `Cannot ${req.method} ${req.path}`
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(err.status || 500).json({
    success: false,
    error: err.name || 'Internal server error',
    message: err.message || 'An unexpected error occurred'
  });
});

// Start server
app.listen(PORT, () => {
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║     AI App Compiler - Server Started                ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log(`║  Server running on http://localhost:${PORT}                 ║`);
  console.log('║                                                          ║');
  console.log('║  Endpoints:                                              ║');
  console.log('║    GET  /              - API Status                      ║');
  console.log('║    GET  /api/health    - Health check                    ║');
  console.log('║    POST /api/generate - Generate app configuration       ║');
  console.log('║                                                          ║');
  
  if (process.env.GROK_API_KEY) {
    console.log('║  ✓ GROK_API_KEY is configured                         ║');
  } else {
    console.log('║  ✗ GROK_API_KEY is NOT set (set in .env file)         ║');
  }
  
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log('');
});

module.exports = app;