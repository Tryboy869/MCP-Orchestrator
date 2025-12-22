// server.js - MCP ORCHESTRATOR BACKEND (FIXED)
// Architecture NEXUS AXION - Bugs corrigés

import { createClient } from '@libsql/client';
import Groq from 'groq-sdk';
import dotenv from 'dotenv';
import { MCPDiscovery } from './mcp-discovery.js';

dotenv.config();

export class BackendService {
  constructor() {
    this.db = null;
    this.groq = null;
    this.workers = new Map();
    this.chatHistory = [];
    this.mcpDiscovery = new MCPDiscovery();
  }

  async init() {
    console.log('🔧 Initializing Backend Service...\n');

    // Initialize Database
    await this.initDatabase();

    // Initialize Groq
    await this.initGroq();

    // Initialize Workers
    this.initWorkers();

    // Initialize MCP
    await this.initMCP();

    console.log('\n✅ Backend Service Ready\n');
  }

  async initDatabase() {
    try {
      console.log('📦 Database initialization...');

      const dbUrl = process.env.TURSO_DATABASE_URL || 'file:local.db';
      const hasToken = !!process.env.TURSO_AUTH_TOKEN;

      console.log(`   URL: ${dbUrl}`);
      console.log(`   Auth Token: ${hasToken ? 'Present' : 'Not set'}`);

      this.db = createClient({
        url: dbUrl,
        authToken: process.env.TURSO_AUTH_TOKEN
      });

      // Test connection
      await this.db.execute('SELECT 1');

      // Create tables
      await this.createTables();

      console.log('✅ Database connected\n');
    } catch (error) {
      console.error('❌ Database init failed:', error.message);
      console.warn('⚠️  Using in-memory storage only\n');
      this.db = null;
    }
  }

  async createTables() {
    const tables = [
      `CREATE TABLE IF NOT EXISTS chat_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        text TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS campaigns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        url TEXT,
        platforms TEXT,
        views INTEGER DEFAULT 0,
        clicks INTEGER DEFAULT 0,
        engagement INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS credentials (
        platform TEXT PRIMARY KEY,
        api_key TEXT NOT NULL,
        metadata TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`
    ];

    for (const sql of tables) {
      try {
        await this.db.execute(sql);
      } catch (error) {
        console.error('Failed to create table:', error.message);
      }
    }
  }

  async initGroq() {
    console.log('🤖 AI initialization...');
    
    if (process.env.GROQ_API_KEY) {
      try {
        this.groq = new Groq({
          apiKey: process.env.GROQ_API_KEY
        });
        
        // Test connection
        await this.groq.chat.completions.create({
          model: 'llama-3.3-70b-versatile',
          messages: [{ role: 'user', content: 'test' }],
          max_tokens: 5
        });
        
        console.log('✅ Groq AI connected\n');
      } catch (error) {
        console.error('❌ Groq init failed:', error.message);
        this.groq = null;
      }
    } else {
      console.warn('⚠️  GROQ_API_KEY not set\n');
    }
  }

  initWorkers() {
    console.log('👷 Workers initialization...');

    this.workers.set('codegen', {
      id: 'codegen',
      name: 'CodeGen',
      icon: 'fa-solid fa-code',
      status: 'idle',
      tasksCompleted: 0,
      successRate: 100,
      currentTask: null
    });

    this.workers.set('deployer', {
      id: 'deployer',
      name: 'Deployer',
      icon: 'fa-solid fa-rocket',
      status: 'idle',
      tasksCompleted: 0,
      successRate: 100,
      currentTask: null
    });

    console.log('✅ Workers initialized (2)\n');
  }

  async initMCP() {
    console.log('🔌 Initializing MCP ecosystem...');

    try {
      // Connect to Claude Desktop
      const claudeResult = await this.mcpDiscovery.connectToClaudeDesktop();

      if (claudeResult.success) {
        console.log(`   ✅ Claude Desktop: ${claudeResult.servers.length} servers`);
      } else {
        console.log(`   ⚠️  Claude Desktop: ${claudeResult.message}`);
      }

      // Discover available servers
      console.log('   → Discovering MCP servers...');
      const servers = await this.mcpDiscovery.discoverAll();
      console.log(`   ✅ Discovered: ${servers.length} servers`);

      // Auto-install if enabled
      if (process.env.AUTO_INSTALL_MCP === 'true') {
        console.log('   → Auto-installing recommended servers...');
        await this.mcpDiscovery.autoInstallRecommended();
        console.log('   ✅ Auto-install completed');
      }

      console.log('✅ MCP ecosystem ready');
    } catch (error) {
      console.error('❌ MCP init failed:', error.message);
      console.log('⚠️  Continuing without MCP');
    }
  }

  // ═══════════════════════════════════════════════════════════
  // HEALTH CHECK
  // ═══════════════════════════════════════════════════════════

  async healthCheck() {
    const mcpStatus = this.mcpDiscovery.getStatus();

    return {
      success: true,
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: this.db ? 'connected' : 'unavailable',
        groq: this.groq ? 'connected' : 'unavailable',
        mcp: {
          available: mcpStatus.totalAvailable,
          installed: mcpStatus.installed.length,
          categories: mcpStatus.categories
        },
        workers: Array.from(this.workers.values()).map(w => ({
          id: w.id,
          status: w.status
        }))
      }
    };
  }

  // ═══════════════════════════════════════════════════════════
  // ORCHESTRATION (FIXED)
  // ═══════════════════════════════════════════════════════════

  async orchestrateFeature(request) {
    console.log('💬 Analyzing user message...');
    console.log(`   Request: "${request}"`);

    await this.saveChatMessage('user', request);

    // Detect orchestration trigger
    const orchestrationTriggers = [
      /\b(go|lance|exécute|démarre|build|créer|génère)\b/i,
      /\b(let's do it|allons-y|c'est parti)\b/i,
      /\b(ready|prêt|ok go)\b/i
    ];

    const isOrchestration = orchestrationTriggers.some(t => t.test(request));

    if (!isOrchestration) {
      // Mode conversation
      console.log('💬 Mode: Conversation');
      const response = `D'accord ! J'ai bien noté. Dis-moi "go" quand tu veux que je génère tout ça.`;
      await this.saveChatMessage('assistant', response);
      
      return {
        success: true,
        mode: 'conversation',
        message: response
      };
    }

    // Mode orchestration
    console.log('🚀 Mode: Orchestration');

    try {
      const tasks = await this.decomposeTasks(request);
      const results = await this.executeTasks(tasks);
      
      const summary = `✅ Génération terminée !`;
      await this.saveChatMessage('assistant', summary);

      return {
        success: true,
        mode: 'orchestration',
        tasks: results.tasks,
        stagingUrl: results.stagingUrl,
        repoUrl: results.repoUrl
      };

    } catch (error) {
      console.error('❌ Orchestration error:', error);
      await this.saveChatMessage('assistant', `Error: ${error.message}`);
      throw error;
    }
  }

  async decomposeTasks(request) {
    // Simple task breakdown for MVP
    return [
      {
        id: 1,
        worker: 'codegen',
        description: `Generate code for: ${request}`,
        status: 'pending',
        duration: 3
      },
      {
        id: 2,
        worker: 'deployer',
        description: 'Deploy to staging',
        status: 'pending',
        duration: 2
      }
    ];
  }

  async executeTasks(tasks) {
    const results = [];

    for (const task of tasks) {
      const worker = this.workers.get(task.worker);

      if (!worker) {
        console.warn(`Worker ${task.worker} not found`);
        continue;
      }

      // Update worker status
      worker.status = 'working';
      worker.currentTask = task.description;

      console.log(`   → ${worker.name}: ${task.description}`);

      // Simulate execution
      await this.sleep(task.duration * 1000);

      // Mark as done
      worker.status = 'idle';
      worker.currentTask = null;
      worker.tasksCompleted++;

      results.push({
        ...task,
        status: 'done'
      });
    }

    return {
      tasks: results,
      stagingUrl: 'https://mcp-orchestrator-8n2p.onrender.com',
      repoUrl: 'https://github.com/Nexus-Studio-CEO/MCP-Orchestrator'
    };
  }

  // ═══════════════════════════════════════════════════════════
  // CHAT HISTORY (FIXED)
  // ═══════════════════════════════════════════════════════════

  async saveChatMessage(type, text) {
    console.log(`💬 Saving chat message (${type})`);

    // Save to memory
    this.chatHistory.push({ 
      type, 
      text, 
      timestamp: Date.now() 
    });

    // Save to database
    if (this.db) {
      try {
        await this.db.execute({
          sql: 'INSERT INTO chat_history (type, text) VALUES (?, ?)',
          args: [type, text]
        });
        console.log(`   ✅ Saved to database`);
      } catch (error) {
        console.warn('   ⚠️  Database save failed:', error.message);
      }
    }
  }

  async getChatHistory() {
    console.log('📜 Loading chat history...');

    if (this.db) {
      try {
        const result = await this.db.execute(
          'SELECT * FROM chat_history ORDER BY created_at DESC LIMIT 50'
        );

        const messages = result.rows.map(row => ({
          type: row.type,
          text: row.text
        })).reverse();

        console.log(`   ✅ Loaded ${messages.length} messages from DB`);
        return messages;

      } catch (error) {
        console.warn('   ⚠️  Database load failed:', error.message);
      }
    }

    console.log(`   ℹ️  Using memory (${this.chatHistory.length} messages)`);
    return this.chatHistory;
  }

  // ═══════════════════════════════════════════════════════════
  // WORKERS
  // ═══════════════════════════════════════════════════════════

  async getWorkers() {
    return Array.from(this.workers.values());
  }

  async restartWorker(workerId) {
    const worker = this.workers.get(workerId);
    if (worker) {
      worker.status = 'idle';
      worker.currentTask = null;
      console.log(`🔄 Worker ${workerId} restarted`);
    }
  }

  // ═══════════════════════════════════════════════════════════
  // CAMPAIGNS
  // ═══════════════════════════════════════════════════════════

  async getCampaigns() {
    if (this.db) {
      try {
        const result = await this.db.execute(
          'SELECT * FROM campaigns ORDER BY created_at DESC'
        );

        return result.rows.map(row => ({
          id: row.id,
          title: row.title,
          description: row.description,
          url: row.url,
          platforms: JSON.parse(row.platforms || '[]'),
          views: row.views,
          clicks: row.clicks,
          engagement: row.engagement,
          createdAt: row.created_at
        }));
      } catch (error) {
        console.warn('Failed to load campaigns:', error);
      }
    }

    return [];
  }

  async createCampaign(data) {
    const { title, description, url, platforms } = data;

    // Publish to platforms
    const results = await this.publishToPlatforms({ 
      title, 
      description, 
      url, 
      platforms 
    });

    // Save to database
    if (this.db) {
      try {
        await this.db.execute({
          sql: 'INSERT INTO campaigns (title, description, url, platforms) VALUES (?, ?, ?, ?)',
          args: [title, description, url, JSON.stringify(platforms)]
        });
      } catch (error) {
        console.warn('Failed to save campaign:', error);
      }
    }

    return {
      id: Date.now(),
      title,
      description,
      platforms,
      results
    };
  }

  async publishToPlatforms(data) {
    const results = {};

    for (const platform of data.platforms) {
      try {
        if (platform === 'devto') {
          results.devto = await this.publishToDevTo(data);
        } else if (platform === 'hashnode') {
          results.hashnode = await this.publishToHashnode(data);
        }
      } catch (error) {
        console.error(`Failed to publish to ${platform}:`, error);
        results[platform] = { 
          success: false, 
          error: error.message 
        };
      }
    }

    return results;
  }

  async publishToDevTo(data) {
    const apiKey = await this.getCredential('devto');
    if (!apiKey) {
      throw new Error('Dev.to API key not configured');
    }

    const response = await fetch('https://dev.to/api/articles', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        article: {
          title: data.title,
          body_markdown: data.description,
          published: true,
          tags: ['ai', 'automation', 'mcp']
        }
      })
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Dev.to API error: ${error}`);
    }

    const result = await response.json();
    return { success: true, url: result.url };
  }

  async publishToHashnode(data) {
    const apiKey = await this.getCredential('hashnode');
    const pubId = await this.getCredential('hashnode_pub');

    if (!apiKey || !pubId) {
      throw new Error('Hashnode credentials not configured');
    }

    const query = `
      mutation PublishPost($input: PublishPostInput!) {
        publishPost(input: $input) {
          post {
            id
            url
          }
        }
      }
    `;

    const response = await fetch('https://gql.hashnode.com', {
      method: 'POST',
      headers: {
        'Authorization': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        query,
        variables: {
          input: {
            title: data.title,
            contentMarkdown: data.description,
            publicationId: pubId
          }
        }
      })
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Hashnode API error: ${error}`);
    }

    const result = await response.json();
    
    if (result.errors) {
      throw new Error(result.errors[0].message);
    }

    return { 
      success: true, 
      url: result.data.publishPost.post.url 
    };
  }

  // ═══════════════════════════════════════════════════════════
  // CREDENTIALS (FIXED)
  // ═══════════════════════════════════════════════════════════

  async getCredentialsStatus() {
    console.log('🔑 Checking credentials status...');

    const platforms = ['groq', 'github', 'devto', 'hashnode'];
    const status = {};

    for (const platform of platforms) {
      const key = await this.getCredential(platform);
      status[platform] = { 
        configured: !!key,
        source: key ? (process.env[`${platform.toUpperCase()}_API_KEY`] ? 'env' : 'db') : null
      };
    }

    console.log(`   Status:`, status);
    return status;
  }

  async saveCredential(data) {
    const { platform, key, publicationId } = data;

    console.log(`💾 Saving credential for ${platform}`);
    console.log(`   Key length: ${key?.length || 0}`);
    console.log(`   Publication ID: ${publicationId || 'none'}`);

    if (!key) {
      throw new Error('API key is required');
    }

    // Save to environment (current session)
    const envKey = `${platform.toUpperCase()}_API_KEY`;
    process.env[envKey] = key;
    console.log(`   ✅ Set environment variable: ${envKey}`);

    if (publicationId) {
      const envPubKey = `${platform.toUpperCase()}_PUB_ID`;
      process.env[envPubKey] = publicationId;
      console.log(`   ✅ Set environment variable: ${envPubKey}`);
    }

    // Save to database (persistent)
    if (this.db) {
      try {
        const metadata = publicationId ? JSON.stringify({ publicationId }) : null;

        console.log(`   → Writing to database...`);

        await this.db.execute({
          sql: `INSERT INTO credentials (platform, api_key, metadata, updated_at) 
                VALUES (?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(platform) DO UPDATE SET 
                  api_key = excluded.api_key,
                  metadata = excluded.metadata,
                  updated_at = CURRENT_TIMESTAMP`,
          args: [platform, key, metadata]
        });

        console.log(`   ✅ Database write successful`);

        // Verify
        const verify = await this.db.execute({
          sql: 'SELECT platform, LENGTH(api_key) as key_len FROM credentials WHERE platform = ?',
          args: [platform]
        });

        if (verify.rows.length > 0) {
          console.log(`   ✅ Verification: Found in DB (key length: ${verify.rows[0].key_len})`);
        } else {
          console.warn(`   ⚠️  Verification failed: Not found in DB`);
        }

      } catch (error) {
        console.error(`   ❌ Database write failed:`, error);
        throw new Error(`Failed to save credential: ${error.message}`);
      }
    } else {
      console.warn(`   ⚠️  No database, credential saved to environment only (not persistent)`);
    }
  }

  async getCredential(platform) {
    // Try environment first
    const envKey = `${platform.toUpperCase()}_API_KEY`;
    if (process.env[envKey]) {
      return process.env[envKey];
    }

    // Try database
    if (this.db) {
      try {
        const result = await this.db.execute({
          sql: 'SELECT api_key, metadata FROM credentials WHERE platform = ?',
          args: [platform]
        });

        if (result.rows.length > 0) {
          const row = result.rows[0];
          
          // Cache in environment
          process.env[envKey] = row.api_key;
          
          // Handle metadata
          if (platform === 'hashnode' && row.metadata) {
            try {
              const meta = JSON.parse(row.metadata);
              if (meta.publicationId) {
                process.env.HASHNODE_PUB_ID = meta.publicationId;
              }
            } catch (e) {
              console.warn('Failed to parse credential metadata');
            }
          }
          
          return row.api_key;
        }
      } catch (error) {
        console.warn('Failed to get credential from DB:', error.message);
      }
    }

    return null;
  }

  async testCredential(platform) {
    console.log(`🧪 Testing credential: ${platform}`);

    const apiKey = await this.getCredential(platform);

    if (!apiKey) {
      return { 
        success: false, 
        message: 'Credential not configured' 
      };
    }

    try {
      switch (platform) {
        case 'groq':
          await this.testGroq(apiKey);
          break;
        case 'github':
          await this.testGitHub(apiKey);
          break;
        case 'devto':
          await this.testDevTo(apiKey);
          break;
        case 'hashnode':
          await this.testHashnode(apiKey);
          break;
        default:
          throw new Error(`Unknown platform: ${platform}`);
      }

      return { 
        success: true, 
        message: 'Connection successful' 
      };

    } catch (error) {
      console.error(`   ❌ Test failed:`, error.message);
      return { 
        success: false, 
        message: error.message 
      };
    }
  }

  async testGroq(apiKey) {
    const groq = new Groq({ apiKey });
    await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: 'test' }],
      max_tokens: 5
    });
  }

  async testGitHub(apiKey) {
    const response = await fetch('https://api.github.com/user', {
      headers: { 'Authorization': `Bearer ${apiKey}` }
    });
    
    if (!response.ok) {
      throw new Error(`GitHub auth failed: ${response.statusText}`);
    }
  }

  async testDevTo(apiKey) {
    const response = await fetch('https://dev.to/api/articles/me', {
      headers: { 'api-key': apiKey }
    });
    
    if (!response.ok) {
      throw new Error(`Dev.to auth failed: ${response.statusText}`);
    }
  }

  async testHashnode(apiKey) {
    const response = await fetch('https://gql.hashnode.com', {
      method: 'POST',
      headers: {
        'Authorization': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        query: '{ me { id name } }'
      })
    });
    
    if (!response.ok) {
      throw new Error(`Hashnode auth failed: ${response.statusText}`);
    }

    const data = await response.json();
    
    if (data.errors) {
      throw new Error(data.errors[0].message);
    }
  }

  // ═══════════════════════════════════════════════════════════
  // MCP MANAGEMENT
  // ═══════════════════════════════════════════════════════════

  async getMCPServers(filters = {}) {
    if (filters.category) {
      return await this.mcpDiscovery.getServersByCategory(filters.category);
    }

    if (filters.query) {
      return await this.mcpDiscovery.searchServers(filters.query);
    }

    return this.mcpDiscovery.availableServers;
  }

  async installMCPServer(serverName) {
    const server = this.mcpDiscovery.availableServers.find(
      s => s.name === serverName
    );

    if (!server) {
      throw new Error(`Server ${serverName} not found`);
    }

    return await this.mcpDiscovery.installServer(server);
  }

  getMCPStatus() {
    return this.mcpDiscovery.getStatus();
  }

  // ═══════════════════════════════════════════════════════════
  // UTILITIES
  // ═══════════════════════════════════════════════════════════

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}