// api.js - MCP ORCHESTRATOR API GATEWAY (FIXED)
// Architecture NEXUS AXION - Auth corrigé

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { BackendService } from './server.js';
import { AuthMiddleware } from './auth-middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware de logging
app.use((req, res, next) => {
  const start = Date.now();
  const ip = req.ip || req.connection.remoteAddress;

  console.log(`\n📥 ${req.method} ${req.path}`);
  console.log(`   IP: ${ip}`);
  console.log(`   Headers: ${req.headers['x-session-token'] ? '***' : 'none'}`);

  if (req.body && Object.keys(req.body).length > 0) {
    console.log(`   Body: ${JSON.stringify(req.body, null, 2)}`);
  }

  const originalSend = res.send;
  res.send = function(data) {
    const duration = Date.now() - start;
    console.log(`📤 ${req.method} ${req.path} → ${res.statusCode} (${duration}ms)`);
    originalSend.call(this, data);
  };

  next();
});

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.static(__dirname));

// Backend Service & Auth
let backend;
const auth = new AuthMiddleware();

async function initBackend() {
  console.log('🔧 Initializing backend service...');
  try {
    backend = new BackendService();
    await backend.init();
    auth.startCleanup();
    console.log('✅ Backend service ready\n');
  } catch (error) {
    console.error('❌ Backend init failed:', error);
    throw error;
  }
}

// ═══════════════════════════════════════════════════════════
// FRONTEND PAGES (NO AUTH REQUIRED)
// ═══════════════════════════════════════════════════════════

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/workers.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'workers.html'));
});

app.get('/campaigns.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'campaigns.html'));
});

app.get('/settings.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'settings.html'));
});

app.get('/mcp-servers.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'mcp-servers.html'));
});

// ═══════════════════════════════════════════════════════════
// AUTH ENDPOINTS (PUBLIC)
// ═══════════════════════════════════════════════════════════

app.post('/api/auth/login', async (req, res) => {
  try {
    console.log('🔐 Login attempt');
    const result = await auth.login(req.body.password);
    
    if (result.success) {
      console.log(`✅ Login successful: ${result.user.name}`);
    } else {
      console.log(`❌ Login failed: ${result.message}`);
    }
    
    res.json(result);
  } catch (error) {
    console.error('❌ Login error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    const sessionToken = req.headers['x-session-token'];
    console.log('👋 Logout request');
    
    const result = auth.logout(sessionToken);
    res.json(result);
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

app.get('/api/auth/verify', async (req, res) => {
  try {
    const sessionToken = req.headers['x-session-token'];
    const result = auth.verifySession(sessionToken);

    if (!result.valid) {
      return res.status(401).json(result);
    }

    res.json(result);
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// ═══════════════════════════════════════════════════════════
// PUBLIC ENDPOINTS (No Auth)
// ═══════════════════════════════════════════════════════════

app.get('/api/health', async (req, res) => {
  try {
    const health = await backend.healthCheck();
    res.json(health);
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Credentials status (public - no sensitive data)
app.get('/api/credentials', async (req, res) => {
  try {
    const credentials = await backend.getCredentialsStatus();
    res.json({ success: true, credentials });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// ═══════════════════════════════════════════════════════════
// PROTECTED ENDPOINTS (Auth Required)
// ═══════════════════════════════════════════════════════════

// Chat - Orchestrate
app.post('/api/orchestrate', auth.protect(), async (req, res) => {
  try {
    console.log('🎯 Orchestration request');
    console.log(`   User: ${req.user.name}`);
    console.log(`   Request: ${req.body.request}`);

    if (!req.body.request) {
      return res.status(400).json({
        success: false,
        message: 'Request text is required'
      });
    }

    const result = await backend.orchestrateFeature(req.body.request);

    console.log(`✅ Orchestration completed`);
    console.log(`   Tasks: ${result.tasks?.length || 0}`);

    res.json(result);
  } catch (error) {
    console.error('❌ Orchestration error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Chat - History
app.get('/api/history', auth.protect(), async (req, res) => {
  try {
    console.log('📜 Loading chat history');
    const history = await backend.getChatHistory();
    
    console.log(`   Loaded: ${history.length} messages`);
    res.json({ success: true, messages: history });
  } catch (error) {
    console.error('❌ History error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Workers - Get Status
app.get('/api/workers', auth.protect(), async (req, res) => {
  try {
    const workers = await backend.getWorkers();
    res.json({ success: true, workers });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Workers - Restart
app.post('/api/workers/:id/restart', auth.protect(), async (req, res) => {
  try {
    console.log(`🔄 Restarting worker: ${req.params.id}`);
    await backend.restartWorker(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Campaigns - List
app.get('/api/campaigns', auth.protect(), async (req, res) => {
  try {
    const campaigns = await backend.getCampaigns();
    res.json({ success: true, campaigns });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Campaigns - Create
app.post('/api/campaigns', auth.protect(), async (req, res) => {
  try {
    console.log('📢 Creating campaign');
    console.log(`   Title: ${req.body.title}`);
    console.log(`   Platforms: ${req.body.platforms?.join(', ')}`);

    const campaign = await backend.createCampaign(req.body);

    console.log('✅ Campaign created');
    res.json({ success: true, campaign });
  } catch (error) {
    console.error('❌ Campaign error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Credentials - Save (PROTECTED)
app.post('/api/credentials', auth.protect(), async (req, res) => {
  try {
    console.log('🔑 Saving credential');
    console.log(`   Platform: ${req.body.platform}`);
    console.log(`   User: ${req.user.name}`);

    if (!req.body.platform || !req.body.key) {
      return res.status(400).json({
        success: false,
        message: 'Platform and key are required'
      });
    }

    await backend.saveCredential(req.body);

    console.log('✅ Credential saved');
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Credential save error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Credentials - Test
app.post('/api/credentials/:platform/test', auth.protect(), async (req, res) => {
  try {
    console.log(`🧪 Testing credential: ${req.params.platform}`);
    
    const result = await backend.testCredential(req.params.platform);
    
    if (result.success) {
      console.log('✅ Test successful');
    } else {
      console.log(`❌ Test failed: ${result.message}`);
    }
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// MCP - Get Servers
app.get('/api/mcp/servers', auth.protect(), async (req, res) => {
  try {
    const filters = {
      category: req.query.category,
      query: req.query.q
    };

    const servers = await backend.getMCPServers(filters);
    res.json({ success: true, servers });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// MCP - Status
app.get('/api/mcp/status', auth.protect(), async (req, res) => {
  try {
    const status = backend.getMCPStatus();
    res.json({ success: true, status });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// MCP - Install Server
app.post('/api/mcp/install', auth.protect(), async (req, res) => {
  try {
    console.log(`📦 Installing MCP server: ${req.body.serverName}`);
    
    const result = await backend.installMCPServer(req.body.serverName);
    
    console.log('✅ Server installed');
    res.json({ success: true, result });
  } catch (error) {
    console.error('❌ Install error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// ═══════════════════════════════════════════════════════════
// ERROR HANDLERS
// ═══════════════════════════════════════════════════════════

app.use((err, req, res, next) => {
  console.error('❌ Unhandled error:', err);
  console.error('   Stack:', err.stack);
  
  res.status(500).json({ 
    success: false, 
    message: 'Internal server error' 
  });
});

app.use((req, res) => {
  console.log(`⚠️  404 Not Found: ${req.method} ${req.path}`);
  
  res.status(404).json({ 
    success: false, 
    message: 'Route not found' 
  });
});

// ═══════════════════════════════════════════════════════════
// START SERVER
// ═══════════════════════════════════════════════════════════

async function startServer() {
  await initBackend();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`
═══════════════════════════════════════════════════════════
   MCP ORCHESTRATOR - NEXUS STUDIO
   
   Server:     http://0.0.0.0:${PORT}
   Frontend:   *.html (Multi-pages)
   Backend:    server.js
   Gateway:    api.js (This file)
   
   Status:     Ready ✅
═══════════════════════════════════════════════════════════
    `);
  });
}

// Graceful Shutdown
process.on('SIGTERM', () => {
  console.log('⚠️  SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('⚠️  SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Launch
startServer().catch(error => {
  console.error('❌ Server failed to start:', error);
  console.error('   Stack:', error.stack);
  process.exit(1);
});