// server.js - BACKEND UNIFIÉ (MCP + Auth + Orchestrator + DB)
// Tout-en-un pour simplifier

import { createClient } from '@libsql/client';
import Groq from 'groq-sdk';
import dotenv from 'dotenv';

dotenv.config();

// ═══════════════════════════════════════════════════════════
// AUTH MIDDLEWARE (Intégré)
// ═══════════════════════════════════════════════════════════

class AuthMiddleware {
  constructor() {
    this.sessions = new Map();
    this.adminPassword = process.env.ADMIN_PASSWORD || 'nexus-studio-2024';
    this.sessionDuration = 24 * 60 * 60 * 1000; // 24h
  }

  async login(password) {
    if (password !== this.adminPassword) {
      return { success: false, message: 'Invalid password' };
    }

    const sessionToken = this.generateToken();
    const user = { id: 'admin', name: 'Admin' };

    this.sessions.set(sessionToken, {
      user,
      createdAt: Date.now(),
      expiresAt: Date.now() + this.sessionDuration
    });

    return {
      success: true,
      sessionToken,
      user
    };
  }

  logout(sessionToken) {
    if (sessionToken && this.sessions.has(sessionToken)) {
      this.sessions.delete(sessionToken);
      return { success: true };
    }
    return { success: false };
  }

  verifySession(sessionToken) {
    if (!sessionToken) {
      return { valid: false, message: 'No session token' };
    }

    const session = this.sessions.get(sessionToken);

    if (!session) {
      return { valid: false, message: 'Session not found' };
    }

    if (Date.now() > session.expiresAt) {
      this.sessions.delete(sessionToken);
      return { valid: false, message: 'Session expired' };
    }

    return { valid: true, user: session.user };
  }

  protect() {
    return (req, res, next) => {
      const sessionToken = req.headers['x-session-token'];
      const result = this.verifySession(sessionToken);

      if (!result.valid) {
        return res.status(401).json(result);
      }

      req.user = result.user;
      next();
    };
  }

  generateToken() {
    return Array.from({ length: 32 }, () => 
      Math.random().toString(36)[2]
    ).join('');
  }

  startCleanup() {
    setInterval(() => {
      const now = Date.now();
      for (const [token, session] of this.sessions.entries()) {
        if (now > session.expiresAt) {
          this.sessions.delete(token);
        }
      }
    }, 60 * 60 * 1000); // Cleanup every hour
  }
}

// ═══════════════════════════════════════════════════════════
// MCP DISCOVERY (Intégré)
// ═══════════════════════════════════════════════════════════

class MCPDiscovery {
  constructor() {
    this.registries = {
      github: {
        name: 'GitHub Official',
        url: 'https://api.github.com/orgs/modelcontextprotocol/repos',
        active: true
      }
    };

    this.installedServers = new Set();
    this.availableServers = [];
  }

  async discoverAll() {
    console.log('🔍 Discovering MCP servers from registries...');

    try {
      const servers = await this.fetchGitHubServers();
      this.availableServers = servers;

      console.log(`✅ Discovered ${servers.length} MCP servers`);
      return servers;
    } catch (error) {
      console.error('❌ Discovery failed:', error.message);
      return [];
    }
  }

  async fetchGitHubServers() {
    try {
      console.log('   → Fetching GitHub official servers...');
      
      const headers = {
        'Accept': 'application/vnd.github.v3+json'
      };

      if (process.env.GITHUB_TOKEN) {
        headers['Authorization'] = `token ${process.env.GITHUB_TOKEN}`;
      }

      const response = await fetch(this.registries.github.url, { 
        headers,
        timeout: 10000 
      });

      if (!response.ok) {
        throw new Error(`GitHub API ${response.status}`);
      }

      const repos = await response.json();

      const servers = repos
        .filter(repo => 
          repo.name.includes('server') || 
          repo.name.includes('mcp')
        )
        .map(repo => ({
          name: repo.name,
          displayName: this.formatName(repo.name),
          repo: repo.html_url,
          description: repo.description || 'No description',
          stars: repo.stargazers_count || 0,
          official: true,
          registry: 'github',
          installCommand: `npx -y @modelcontextprotocol/${repo.name}`,
          category: this.detectCategory(repo.name, repo.description)
        }));

      console.log(`   ✅ GitHub: ${servers.length} servers`);
      return servers;

    } catch (error) {
      console.error('   ❌ GitHub fetch failed:', error.message);
      return [];
    }
  }

  async searchServers(query) {
    if (!this.availableServers.length) {
      await this.discoverAll();
    }

    const lowerQuery = query.toLowerCase();

    return this.availableServers.filter(server => 
      server.name.toLowerCase().includes(lowerQuery) ||
      server.displayName.toLowerCase().includes(lowerQuery) ||
      server.description.toLowerCase().includes(lowerQuery)
    );
  }

  async getServersByCategory(category) {
    if (!this.availableServers.length) {
      await this.discoverAll();
    }

    return this.availableServers.filter(server => 
      server.category === category
    );
  }

  getCategories() {
    const categories = new Set(
      this.availableServers.map(s => s.category)
    );
    return Array.from(categories).sort();
  }

  async autoInstallRecommended() {
    const recommended = [
      'github-mcp-server',
      'filesystem-mcp-server',
      'fetch-mcp-server'
    ];

    console.log('🚀 Auto-installing recommended MCP servers...');

    let installed = 0;

    for (const serverName of recommended) {
      try {
        const server = this.availableServers.find(s => 
          s.name === serverName || s.name.includes(serverName)
        );

        if (server && !this.installedServers.has(serverName)) {
          await this.installServer(server);
          this.installedServers.add(serverName);
          installed++;
        }
      } catch (error) {
        console.error(`❌ Failed to install ${serverName}`);
      }
    }

    console.log(`✅ Auto-install completed (${installed} servers)`);
  }

  async installServer(server) {
    console.log(`📦 Installing ${server.name}...`);

    return {
      success: true,
      server: server.name,
      config: {
        mcpServers: {
          [server.name]: {
            command: "npx",
            args: ["-y", server.installCommand.split(' ').pop()],
            env: {}
          }
        }
      },
      message: `Add this to Claude Desktop config`
    };
  }

  async connectToClaudeDesktop() {
    console.log('🔌 Connecting to Claude Desktop MCP...');

    try {
      const fs = await import('fs');
      const os = await import('os');
      const path = await import('path');

      const home = os.homedir();
      const claudeConfigPath = path.join(
        home,
        'Library',
        'Application Support',
        'Claude',
        'claude_desktop_config.json'
      );

      if (fs.existsSync(claudeConfigPath)) {
        const config = JSON.parse(fs.readFileSync(claudeConfigPath, 'utf8'));

        if (config.mcpServers) {
          const servers = Object.keys(config.mcpServers);
          servers.forEach(s => this.installedServers.add(s));

          return { success: true, servers, config: config.mcpServers };
        }
      }

      return { success: false, message: 'Claude Desktop config not found' };

    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  formatName(name) {
    return name
      .replace(/-mcp-server$/, '')
      .replace(/-server$/, '')
      .replace(/-/g, ' ')
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  detectCategory(name, description) {
    const text = `${name} ${description}`.toLowerCase();

    if (text.includes('github') || text.includes('git')) return 'version-control';
    if (text.includes('database') || text.includes('sql')) return 'database';
    if (text.includes('file')) return 'filesystem';
    if (text.includes('cloud') || text.includes('aws')) return 'cloud';
    if (text.includes('slack')) return 'communication';
    if (text.includes('web') || text.includes('http')) return 'web';

    return 'other';
  }

  getStatus() {
    return {
      totalAvailable: this.availableServers.length,
      installed: Array.from(this.installedServers),
      categories: this.getCategories(),
      registries: ['github']
    };
  }
}

// ═══════════════════════════════════════════════════════════
// CONVERSATIONAL ORCHESTRATOR (Intégré)
// ═══════════════════════════════════════════════════════════

class ConversationalOrchestrator {
  constructor(groqApiKey) {
    this.groq = new Groq({ apiKey: groqApiKey });
    this.conversationHistory = [];
    this.currentPlan = null;
    this.userContext = {
      preferences: {},
      projectState: {},
      recentActions: []
    };
  }

  async chat(userMessage) {
    console.log('💬 Chat mode: Discussion naturelle');

    this.conversationHistory.push({
      role: 'user',
      content: userMessage
    });

    const intent = this.detectIntent(userMessage);

    if (intent.type === 'orchestration_trigger') {
      console.log('🚀 Intention: Lancer orchestration');
      return await this.executeOrchestration();
    }

    if (intent.type === 'planning') {
      console.log('📋 Intention: Planification');
      return await this.planFeature(userMessage);
    }

    console.log('💭 Mode conversation naturelle');
    return await this.naturalConversation(userMessage);
  }

  detectIntent(message) {
    const lowerMsg = message.toLowerCase();

    const orchestrationTriggers = [
      'go', 'lance', 'start', 'deploy', 'build it', 
      'fais-le', 'execute', 'lets do it', 'do it',
      'yes please', 'oui', 'ok go', 'proceed'
    ];

    if (orchestrationTriggers.some(trigger => 
      lowerMsg === trigger || lowerMsg.includes(trigger)
    )) {
      return { type: 'orchestration_trigger' };
    }

    const featureKeywords = [
      'add', 'create', 'build', 'make', 'implement',
      'ajoute', 'crée', 'construis'
    ];

    if (featureKeywords.some(kw => lowerMsg.includes(kw))) {
      return { type: 'planning', feature: message };
    }

    return { type: 'conversation' };
  }

  async naturalConversation(userMessage) {
    const systemPrompt = `Tu es l'assistant IA de MCP Orchestrator.

COMPORTEMENT :
- Discute naturellement avec l'utilisateur
- Pose des questions pour comprendre
- Propose des idées
- ATTENDS confirmation avant d'agir

CONTEXTE :
Conversation: ${this.conversationHistory.length} messages
Plan actuel: ${this.currentPlan ? 'En cours' : 'Aucun'}

RÈGLES :
1. Sois naturel et conversationnel
2. Pose des questions si besoin
3. Récapitule le plan avant confirmation
4. N'exécute JAMAIS sans trigger (go, lance, etc.)`;

    try {
      const response = await this.groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemPrompt },
          ...this.conversationHistory.slice(-10)
        ],
        temperature: 0.7,
        max_tokens: 1000
      });

      const aiResponse = response.choices[0].message.content;

      this.conversationHistory.push({
        role: 'assistant',
        content: aiResponse
      });

      return {
        type: 'conversation',
        message: aiResponse,
        canOrchestrate: !!this.currentPlan
      };

    } catch (error) {
      console.error('❌ Groq conversation error:', error);
      return {
        type: 'error',
        message: "Désolé, problème de connexion. Réessaye ?"
      };
    }
  }

  async planFeature(featureRequest) {
    console.log('📋 Planification:', featureRequest);

    const systemPrompt = `Analyse cette demande : "${featureRequest}"

MISSION :
1. Résumer la demande
2. Poser 2-3 questions clés
3. Proposer des choix par défaut
4. Demander confirmation

FORMAT (150 mots max) :
"""
Super ! Tu veux [résumé].

Questions rapides :
1. [Question 1] ?
2. [Question 2] ?

Ou je décide avec ces choix :
- [Choix 1]
- [Choix 2]

Dis "go" si ça te va ! 🚀
"""`;

    try {
      const response = await this.groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: featureRequest }
        ],
        temperature: 0.7,
        max_tokens: 500
      });

      const planResponse = response.choices[0].message.content;

      this.currentPlan = {
        feature: featureRequest,
        status: 'awaiting_confirmation',
        createdAt: Date.now()
      };

      this.conversationHistory.push({
        role: 'assistant',
        content: planResponse
      });

      return {
        type: 'planning',
        message: planResponse,
        plan: this.currentPlan
      };

    } catch (error) {
      console.error('❌ Planning error:', error);
      return {
        type: 'error',
        message: "Problème lors de la planification."
      };
    }
  }

  async executeOrchestration() {
    if (!this.currentPlan) {
      return {
        type: 'error',
        message: "Aucun plan. Dis-moi d'abord ce que tu veux construire !"
      };
    }

    console.log('🚀 Lancement orchestration');

    const detailedPlan = await this.generateDetailedPlan(this.currentPlan.feature);
    const tasks = this.decomposeTasks(detailedPlan);

    this.currentPlan.status = 'executing';
    this.currentPlan.tasks = tasks;

    return {
      type: 'orchestration',
      message: `C'est parti ! Exécution : "${this.currentPlan.feature}"`,
      tasks,
      plan: detailedPlan
    };
  }

  async generateDetailedPlan(featureRequest) {
    try {
      const response = await this.groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'system',
            content: `Génère un plan JSON technique pour : "${featureRequest}"

Format JSON uniquement :
{
  "summary": "Description",
  "steps": [
    {
      "worker": "codegen",
      "description": "Action",
      "duration": 3
    }
  ]
}`
          },
          { role: 'user', content: featureRequest }
        ],
        temperature: 0.3,
        max_tokens: 1000
      });

      const jsonText = response.choices[0].message.content
        .replace(/```json\n?/g, '')
        .replace(/```\n?/g, '')
        .trim();

      return JSON.parse(jsonText);

    } catch (error) {
      return {
        summary: featureRequest,
        steps: [
          {
            worker: 'codegen',
            description: `Implémenter : ${featureRequest}`,
            duration: 5
          },
          {
            worker: 'deployer',
            description: 'Déployer sur staging',
            duration: 2
          }
        ]
      };
    }
  }

  decomposeTasks(plan) {
    return plan.steps.map((step, index) => ({
      id: index + 1,
      worker: step.worker,
      description: step.description,
      status: 'pending',
      duration: step.duration
    }));
  }

  async handleMessage(message, userId = 'default') {
    console.log(`\n💬 Message de ${userId}: "${message}"`);

    try {
      const result = await this.chat(message);

      this.userContext.recentActions.push(
        `${result.type}: ${message.substring(0, 50)}`
      );

      return result;

    } catch (error) {
      console.error('❌ Handle message error:', error);
      return {
        type: 'error',
        message: "Désolé, problème technique. Réessaye ?"
      };
    }
  }
}

// ═══════════════════════════════════════════════════════════
// BACKEND SERVICE UNIFIÉ
// ═══════════════════════════════════════════════════════════

export class BackendService {
  constructor() {
    this.db = null;
    this.groq = null;
    this.workers = new Map();
    this.chatHistory = [];
    this.mcpDiscovery = new MCPDiscovery();
    this.orchestrator = null;
    this.auth = new AuthMiddleware();
  }

  async init() {
    console.log('🔧 Initializing Backend Service...\n');

    await this.initDatabase();
    await this.initGroq();
    this.initWorkers();
    await this.initMCP();

    if (this.groq) {
      console.log('💬 Initializing conversational orchestrator...');
      this.orchestrator = new ConversationalOrchestrator(
        process.env.GROQ_API_KEY
      );
      console.log('✅ Conversational orchestrator ready\n');
    }

    this.auth.startCleanup();

    console.log('\n✅ Backend Service Ready\n');
  }

  // Auth methods (déléguées)
  async login(password) {
    return await this.auth.login(password);
  }

  logout(sessionToken) {
    return this.auth.logout(sessionToken);
  }

  verifySession(sessionToken) {
    return this.auth.verifySession(sessionToken);
  }

  protect() {
    return this.auth.protect();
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

      await this.db.execute('SELECT 1');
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
        metadata TEXT,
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
        this.groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
        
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
      const claudeResult = await this.mcpDiscovery.connectToClaudeDesktop();

      if (claudeResult.success) {
        console.log(`   ✅ Claude Desktop: ${claudeResult.servers.length} servers`);
      } else {
        console.log(`   ⚠️  Claude Desktop: ${claudeResult.message}`);
      }

      console.log('   → Discovering MCP servers...');
      const servers = await this.mcpDiscovery.discoverAll();
      console.log(`   ✅ Discovered: ${servers.length} servers`);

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

  // Chat conversationnel
  async chatConversational(message, userId = 'default') {
    console.log('💬 Chat conversationnel mode');

    if (!this.orchestrator) {
      return {
        type: 'error',
        message: "Orchestrateur indisponible. Vérifie GROQ_API_KEY."
      };
    }

    try {
      await this.saveChatMessage('user', message, { userId });

      const result = await this.orchestrator.handleMessage(message, userId);

      if (result.type === 'orchestration') {
        const executionResult = await this.executeTasks(result.tasks);
        
        result.stagingUrl = executionResult.stagingUrl;
        result.repoUrl = executionResult.repoUrl;
        result.tasks = executionResult.tasks;
      }

      await this.saveChatMessage('assistant', result.message, {
        type: result.type,
        plan: result.plan,
        tasks: result.tasks
      });

      return { success: true, ...result };

    } catch (error) {
      console.error('❌ Chat error:', error);
      
      await this.saveChatMessage('assistant', `Erreur: ${error.message}`, {
        type: 'error'
      });

      return {
        success: false,
        type: 'error',
        message: `Problème: ${error.message}`
      };
    }
  }

  async executeTasks(tasks) {
    console.log(`🔨 Executing ${tasks.length} tasks...`);

    const results = [];

    for (const task of tasks) {
      const worker = this.workers.get(task.worker);

      if (!worker) continue;

      worker.status = 'working';
      worker.currentTask = task.description;

      console.log(`   → ${worker.name}: ${task.description}`);

      await this.sleep(task.duration * 1000);

      worker.status = 'idle';
      worker.currentTask = null;
      worker.tasksCompleted++;

      results.push({ ...task, status: 'done' });
    }

    return {
      tasks: results,
      stagingUrl: 'https://mcp-orchestrator-8n2p.onrender.com',
      repoUrl: 'https://github.com/Nexus-Studio-CEO/MCP-Orchestrator'
    };
  }

  async healthCheck() {
    const mcpStatus = this.mcpDiscovery.getStatus();

    return {
      success: true,
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: this.db ? 'connected' : 'unavailable',
        groq: this.groq ? 'connected' : 'unavailable',
        orchestrator: this.orchestrator ? 'ready' : 'unavailable',
        mcp: {
          available: mcpStatus.totalAvailable,
          installed: mcpStatus.installed.length
        },
        workers: Array.from(this.workers.values()).map(w => ({
          id: w.id,
          status: w.status
        }))
      }
    };
  }

  async saveChatMessage(type, text, metadata = {}) {
    this.chatHistory.push({ type, text, metadata, timestamp: Date.now() });

    if (this.db) {
      try {
        await this.db.execute({
          sql: 'INSERT INTO chat_history (type, text, metadata) VALUES (?, ?, ?)',
          args: [type, text, JSON.stringify(metadata)]
        });
      } catch (error) {
        console.warn('DB save failed:', error.message);
      }
    }
  }

  async getChatHistory() {
    if (this.db) {
      try {
        const result = await this.db.execute(
          'SELECT * FROM chat_history ORDER BY created_at DESC LIMIT 50'
        );

        return result.rows.map(row => ({
          type: row.type,
          text: row.text,
          metadata: row.metadata ? JSON.parse(row.metadata) : {}
        })).reverse();
      } catch (error) {
        console.warn('DB load failed:', error.message);
      }
    }

    return this.chatHistory;
  }

  async getWorkers() {
    return Array.from(this.workers.values());
  }

  async restartWorker(workerId) {
    const worker = this.workers.get(workerId);
    if (worker) {
      worker.status = 'idle';
      worker.currentTask = null;
    }
  }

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
        console.warn('Failed to load campaigns');
      }
    }

    return [];
  }

  async createCampaign(data) {
    const { title, description, url, platforms } = data;

    const results = await this.publishToPlatforms({ 
      title, description, url, platforms 
    });

    if (this.db) {
      try {
        await this.db.execute({
          sql: 'INSERT INTO campaigns (title, description, url, platforms) VALUES (?, ?, ?, ?)',
          args: [title, description, url, JSON.stringify(platforms)]
        });
      } catch (error) {
        console.warn('Failed to save campaign');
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
        console.error(`Failed to publish to ${platform}`);
        results[platform] = { success: false, error: error.message };
      }
    }

    return results;
  }

  async publishToDevTo(data) {
    const apiKey = await this.getCredential('devto');
    if (!apiKey) throw new Error('Dev.to API key not configured');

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
      throw new Error(`Dev.to error: ${error}`);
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
          post { id url }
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
      throw new Error(`Hashnode error: ${error}`);
    }

    const result = await response.json();
    
    if (result.errors) {
      throw new Error(result.errors[0].message);
    }

    return { success: true, url: result.data.publishPost.post.url };
  }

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

    return status;
  }

  async saveCredential(data) {
    const { platform, key, publicationId } = data;

    console.log(`💾 Saving credential for ${platform}`);

    if (!key) {
      throw new Error('API key is required');
    }

    // Save to environment
    const envKey = `${platform.toUpperCase()}_API_KEY`;
    process.env[envKey] = key;
    console.log(`   ✅ Environment variable set: ${envKey}`);

    if (publicationId) {
      const envPubKey = `${platform.toUpperCase()}_PUB_ID`;
      process.env[envPubKey] = publicationId;
      console.log(`   ✅ Environment variable set: ${envPubKey}`);
    }

    // Save to database
    if (this.db) {
      try {
        const metadata = publicationId ? JSON.stringify({ publicationId }) : null;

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
          sql: 'SELECT platform FROM credentials WHERE platform = ?',
          args: [platform]
        });

        if (verify.rows.length > 0) {
          console.log(`   ✅ Verification passed`);
        }

      } catch (error) {
        console.error(`   ❌ Database write failed:`, error);
        throw new Error(`Failed to save credential: ${error.message}`);
      }
    } else {
      console.warn(`   ⚠️  No database, credential saved to environment only`);
    }
  }

  async getCredential(platform) {
    const envKey = `${platform.toUpperCase()}_API_KEY`;
    if (process.env[envKey]) {
      return process.env[envKey];
    }

    if (this.db) {
      try {
        const result = await this.db.execute({
          sql: 'SELECT api_key, metadata FROM credentials WHERE platform = ?',
          args: [platform]
        });

        if (result.rows.length > 0) {
          const row = result.rows[0];
          process.env[envKey] = row.api_key;
          
          if (platform === 'hashnode' && row.metadata) {
            try {
              const meta = JSON.parse(row.metadata);
              if (meta.publicationId) {
                process.env.HASHNODE_PUB_ID = meta.publicationId;
              }
            } catch (e) {
              console.warn('Failed to parse metadata');
            }
          }
          
          return row.api_key;
        }
      } catch (error) {
        console.warn('Failed to get credential:', error.message);
      }
    }

    return null;
  }

  async testCredential(platform) {
    console.log(`🧪 Testing credential: ${platform}`);

    const apiKey = await this.getCredential(platform);

    if (!apiKey) {
      return { success: false, message: 'Credential not configured' };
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

      return { success: true, message: 'Connection successful' };

    } catch (error) {
      console.error(`   ❌ Test failed:`, error.message);
      return { success: false, message: error.message };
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

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}