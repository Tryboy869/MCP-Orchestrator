// server.js - MCP ORCHESTRATOR BACKEND
// Architecture NEXUS AXION - MVP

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

    // Initialize Turso Database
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
      
      await this.initDatabase();
      console.log('✅ Database connected\n');
    } catch (error) {
      console.error('❌ Database init failed:', error.message);
      console.warn('⚠️  Using in-memory storage only\n');
    }

    // Initialize Groq
    console.log('🤖 AI initialization...');
    if (process.env.GROQ_API_KEY) {
      try {
        this.groq = new Groq({
          apiKey: process.env.GROQ_API_KEY
        });
        console.log('✅ Groq AI connected\n');
      } catch (error) {
        console.error('❌ Groq init failed:', error.message);
      }
    } else {
      console.warn('⚠️  GROQ_API_KEY not set\n');
    }

    // Initialize Workers
    console.log('👷 Workers initialization...');
    this.initWorkers();
    console.log('✅ Workers initialized (2)\n');

    // Initialize MCP Discovery
    await this.initMCP();
    
    console.log('\n✅ Backend Service Ready\n');
  }

  async initDatabase() {
    // Create tables if not exist
    await this.db.execute(`
      CREATE TABLE IF NOT EXISTS chat_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        text TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await this.db.execute(`
      CREATE TABLE IF NOT EXISTS campaigns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        url TEXT,
        platforms TEXT,
        views INTEGER DEFAULT 0,
        clicks INTEGER DEFAULT 0,
        engagement INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await this.db.execute(`
      CREATE TABLE IF NOT EXISTS credentials (
        platform TEXT PRIMARY KEY,
        api_key TEXT NOT NULL,
        metadata TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
  }

  initWorkers() {
    // Worker 1: CodeGen
    this.workers.set('codegen', {
      id: 'codegen',
      name: 'CodeGen',
      icon: 'fa-solid fa-code',
      status: 'idle',
      tasksCompleted: 0,
      successRate: 100,
      currentTask: null
    });

    // Worker 2: Deployer
    this.workers.set('deployer', {
      id: 'deployer',
      name: 'Deployer',
      icon: 'fa-solid fa-rocket',
      status: 'idle',
      tasksCompleted: 0,
      successRate: 100,
      currentTask: null
    });

    console.log('✅ Workers initialized (2)');
  }

  async initMCP() {
    console.log('🔌 Initializing MCP ecosystem...');
    
    try {
      // Connect to Claude Desktop MCP (par défaut)
      console.log('   → Connecting to Claude Desktop...');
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

      // Auto-install recommended servers
      if (process.env.AUTO_INSTALL_MCP === 'true') {
        console.log('   → Auto-installing recommended servers...');
        await this.mcpDiscovery.autoInstallRecommended();
        console.log('   ✅ Auto-install completed');
      } else {
        console.log('   ℹ️  Auto-install disabled (set AUTO_INSTALL_MCP=true)');
      }

      console.log('✅ MCP ecosystem ready');
    } catch (error) {
      console.error('❌ MCP init failed:', error.message);
      console.error('   Stack:', error.stack);
      console.log('⚠️  Continuing without MCP (non-critical)');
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
  // ORCHESTRATION
  // ═══════════════════════════════════════════════════════════

  async orchestrateFeature(request) {
    // Save to chat history
    await this.saveChatMessage('user', request);

    // Decompose into tasks
    const tasks = await this.decomposeTasks(request);

    // Execute tasks
    const results = await this.executeTasks(tasks);

    // Save result to history
    await this.saveChatMessage('assistant', `Completed: ${request}`);

    return {
      success: true,
      tasks: results.tasks,
      stagingUrl: results.stagingUrl,
      repoUrl: results.repoUrl
    };
  }

  async decomposeTasks(request) {
    // Simple task breakdown (MVP - no complex AI analysis)
    return [
      {
        id: 1,
        worker: 'codegen',
        description: 'Generate code',
        status: 'pending',
        duration: 5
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
      
      // Update worker status
      worker.status = 'working';
      worker.currentTask = task.description;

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
      stagingUrl: 'https://mcp-orchestrator-staging.onrender.com',
      repoUrl: 'https://github.com/Nexus-Studio-CEO/mcp-orchestrator'
    };
  }

  // ═══════════════════════════════════════════════════════════
  // CHAT HISTORY
  // ═══════════════════════════════════════════════════════════

  async saveChatMessage(type, text) {
    this.chatHistory.push({ type, text, timestamp: Date.now() });

    if (this.db) {
      try {
        await this.db.execute({
          sql: 'INSERT INTO chat_history (type, text) VALUES (?, ?)',
          args: [type, text]
        });
      } catch (error) {
        console.warn('Failed to save chat message:', error);
      }
    }
  }

  async getChatHistory() {
    if (this.db) {
      try {
        const result = await this.db.execute('SELECT * FROM chat_history ORDER BY created_at DESC LIMIT 50');
        return result.rows.map(row => ({
          type: row.type,
          text: row.text
        })).reverse();
      } catch (error) {
        console.warn('Failed to load chat history:', error);
      }
    }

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
        const result = await this.db.execute('SELECT * FROM campaigns ORDER BY created_at DESC');
        return result.rows.map(row => ({
          id: row.id,
          title: row.title,
          description: row.description,
          url: row.url,
          platforms: JSON.parse(row.platforms),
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
    const results = await this.publishToPlatforms({ title, description, url, platforms });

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
        results[platform] = { success: false, error: error.message };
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
      throw new Error(`Dev.to API error: ${response.statusText}`);
    }

    const result = await response.json();
    return { success: true, url: result.url };
  }

  async publishToHashnode(data) {
    const apiKey = await this.getCredential('hashnode');
    if (!apiKey) {
      throw new Error('Hashnode API key not configured');
    }

    // Hashnode GraphQL API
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
            publicationId: await this.getCredential('hashnode_pub')
          }
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Hashnode API error: ${response.statusText}`);
    }

    const result = await response.json();
    return { success: true, url: result.data.publishPost.post.url };
  }

  // ═══════════════════════════════════════════════════════════
  // CREDENTIALS
  // ═══════════════════════════════════════════════════════════

  async getCredentialsStatus() {
    const platforms = ['groq', 'github', 'devto', 'hashnode'];
    const status = {};

    for (const platform of platforms) {
      const key = await this.getCredential(platform);
      status[platform] = { configured: !!key };
    }

    return status;
  }

  async saveCredential(data) {
    const { platform, key, publicationId } = data;

    console.log(`💾 Saving credential for ${platform}`);
    console.log(`   Key length: ${key?.length || 0}`);
    console.log(`   Has publicationId: ${!!publicationId}`);

    if (this.db) {
      try {
        const metadata = publicationId ? JSON.stringify({ publicationId }) : null;

        console.log(`   → Writing to database...`);
        await this.db.execute({
          sql: 'INSERT OR REPLACE INTO credentials (platform, api_key, metadata) VALUES (?, ?, ?)',
          args: [platform, key, metadata]
        });
        
        console.log(`   ✅ Database write successful`);

        // Verify write
        const verify = await this.db.execute({
          sql: 'SELECT * FROM credentials WHERE platform = ?',
          args: [platform]
        });
        
        console.log(`   ✅ Verification: ${verify.rows.length} row(s) found`);
      } catch (error) {
        console.error(`   ❌ Database write failed:`, error);
        console.error(`      Error details:`, error.message);
        throw error;
      }
    } else {
      console.warn(`   ⚠️  No database available, using environment only`);
    }

    // Also save to environment variable for current session
    const envKey = `${platform.toUpperCase()}_API_KEY`;
    process.env[envKey] = key;
    console.log(`   ✅ Environment variable set: ${envKey}`);

    if (publicationId) {
      const envPubKey = `${platform.toUpperCase()}_PUB_ID`;
      process.env[envPubKey] = publicationId;
      console.log(`   ✅ Environment variable set: ${envPubKey}`);
    }
  }

  async getCredential(platform) {
    // Try environment variable first
    const envKey = `${platform.toUpperCase()}_API_KEY`;
    if (process.env[envKey]) {
      return process.env[envKey];
    }

    // Try database
    if (this.db) {
      try {
        const result = await this.db.execute({
          sql: 'SELECT api_key FROM credentials WHERE platform = ?',
          args: [platform]
        });

        if (result.rows.length > 0) {
          return result.rows[0].api_key;
        }
      } catch (error) {
        console.warn('Failed to get credential:', error);
      }
    }

    return null;
  }

  async testCredential(platform) {
    const apiKey = await this.getCredential(platform);

    if (!apiKey) {
      return { success: false, message: 'Credential not configured' };
    }

    try {
      if (platform === 'groq') {
        const groq = new Groq({ apiKey });
        await groq.chat.completions.create({
          model: 'llama-3.3-70b-versatile',
          messages: [{ role: 'user', content: 'test' }],
          max_tokens: 10
        });
      } else if (platform === 'github') {
        const response = await fetch('https://api.github.com/user', {
          headers: { 'Authorization': `Bearer ${apiKey}` }
        });
        if (!response.ok) throw new Error('GitHub auth failed');
      } else if (platform === 'devto') {
        const response = await fetch('https://dev.to/api/articles/me', {
          headers: { 'api-key': apiKey }
        });
        if (!response.ok) throw new Error('Dev.to auth failed');
      } else if (platform === 'hashnode') {
        const response = await fetch('https://gql.hashnode.com', {
          method: 'POST',
          headers: {
            'Authorization': apiKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            query: '{ me { id } }'
          })
        });
        if (!response.ok) throw new Error('Hashnode auth failed');
      }

      return { success: true, message: 'Connection successful' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  // ═══════════════════════════════════════════════════════════
  // UTILITIES
  // ═══════════════════════════════════════════════════════════

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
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
    const server = this.mcpDiscovery.availableServers.find(s => s.name === serverName);
    
    if (!server) {
      throw new Error(`Server ${serverName} not found`);
    }

    return await this.mcpDiscovery.installServer(server);
  }

  getMCPStatus() {
    return this.mcpDiscovery.getStatus();
  }
}