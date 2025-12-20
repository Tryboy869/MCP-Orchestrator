// mcp-discovery.js - MCP SERVERS DISCOVERY & AUTO-EVOLUTION
// Connexion aux registres officiels MCP

export class MCPDiscovery {
  constructor() {
    this.registries = {
      official: 'https://api.github.com/orgs/modelcontextprotocol/repos',
      community: 'https://mcpservers.org/api/servers',
      featured: 'https://mcpservers.org/api/featured'
    };
    
    this.installedServers = new Set();
    this.availableServers = [];
  }

  // ═══════════════════════════════════════════════════════════
  // DISCOVERY - Scan tous les registres
  // ═══════════════════════════════════════════════════════════

  async discoverAll() {
    console.log('🔍 Discovering MCP servers from registries...');
    
    try {
      const results = await Promise.allSettled([
        this.fetchOfficialServers(),
        this.fetchCommunityServers(),
        this.fetchFeaturedServers()
      ]);

      const servers = results
        .filter(r => r.status === 'fulfilled')
        .flatMap(r => r.value);

      this.availableServers = servers;
      
      console.log(`✅ Discovered ${servers.length} MCP servers`);
      return servers;
    } catch (error) {
      console.error('❌ Discovery failed:', error);
      return [];
    }
  }

  // ═══════════════════════════════════════════════════════════
  // REGISTRE #1 : GitHub modelcontextprotocol (OFFICIEL)
  // ═══════════════════════════════════════════════════════════

  async fetchOfficialServers() {
    try {
      const headers = {};
      
      if (process.env.GITHUB_TOKEN) {
        headers.Authorization = `token ${process.env.GITHUB_TOKEN}`;
      }

      console.log('   → Fetching GitHub official servers...');
      const response = await fetch(this.registries.official, { headers });
      
      if (!response.ok) {
        throw new Error(`GitHub API error: ${response.statusText}`);
      }

      const repos = await response.json();
      console.log(`   ✅ GitHub: ${repos.length} repositories found`);

      return repos
        .filter(repo => repo.name.includes('server') || repo.name.includes('mcp'))
        .map(repo => ({
          name: repo.name,
          displayName: this.formatName(repo.name),
          repo: repo.html_url,
          description: repo.description,
          stars: repo.stargazers_count,
          official: true,
          registry: 'github-official',
          installCommand: `npx -y ${repo.name}`,
          category: this.detectCategory(repo.name, repo.description)
        }));
    } catch (error) {
      console.error('   ❌ GitHub fetch failed:', error.message);
      return [];
    }
  }

  // ═══════════════════════════════════════════════════════════
  // REGISTRE #2 : mcpservers.org (COMMUNAUTÉ)
  // ═══════════════════════════════════════════════════════════

  async fetchCommunityServers() {
    try {
      console.log('   → Fetching mcpservers.org community...');
      const response = await fetch(this.registries.community);
      
      if (!response.ok) {
        throw new Error(`mcpservers.org API error: ${response.statusText}`);
      }

      const servers = await response.json();
      console.log(`   ✅ Community: ${servers.length} servers found`);

      return servers.map(server => ({
        name: server.name,
        displayName: server.displayName || server.name,
        repo: server.repo || server.url,
        description: server.description,
        stars: server.stars || 0,
        official: server.official || false,
        registry: 'mcpservers-org',
        installCommand: server.installCommand || `npx -y ${server.name}`,
        category: server.category || 'other'
      }));
    } catch (error) {
      console.error('   ❌ Community fetch failed:', error.message);
      return [];
    }
  }

  // ═══════════════════════════════════════════════════════════
  // REGISTRE #3 : Featured Servers (TOP)
  // ═══════════════════════════════════════════════════════════

  async fetchFeaturedServers() {
    try {
      console.log('   → Fetching featured servers...');
      const response = await fetch(this.registries.featured);
      
      if (!response.ok) {
        throw new Error(`Featured API error: ${response.statusText}`);
      }

      const servers = await response.json();
      console.log(`   ✅ Featured: ${servers.length} servers found`);

      return servers.map(server => ({
        name: server.name,
        displayName: server.displayName || server.name,
        repo: server.repo || server.url,
        description: server.description,
        stars: server.stars || 0,
        official: true,
        registry: 'featured',
        installCommand: server.installCommand || `npx -y ${server.name}`,
        category: server.category || 'featured',
        featured: true
      }));
    } catch (error) {
      console.error('   ❌ Featured fetch failed:', error.message);
      return [];
    }
  }

  // ═══════════════════════════════════════════════════════════
  // RECHERCHE - Find servers par query
  // ═══════════════════════════════════════════════════════════

  async searchServers(query) {
    if (!this.availableServers.length) {
      await this.discoverAll();
    }

    const lowerQuery = query.toLowerCase();

    return this.availableServers.filter(server => 
      server.name.toLowerCase().includes(lowerQuery) ||
      server.displayName.toLowerCase().includes(lowerQuery) ||
      (server.description && server.description.toLowerCase().includes(lowerQuery)) ||
      server.category.toLowerCase().includes(lowerQuery)
    );
  }

  // ═══════════════════════════════════════════════════════════
  // CATÉGORIES - Filter par category
  // ═══════════════════════════════════════════════════════════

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

  // ═══════════════════════════════════════════════════════════
  // AUTO-INSTALL - Install recommended servers
  // ═══════════════════════════════════════════════════════════

  async autoInstallRecommended() {
    // Servers recommandés pour MCP Orchestrator
    const recommended = [
      'github-mcp-server',      // GitHub operations
      'filesystem-mcp-server',  // File operations
      'fetch-mcp-server',       // HTTP requests
      'postgres-mcp-server'     // Database (if needed)
    ];

    console.log('🚀 Auto-installing recommended MCP servers...');

    for (const serverName of recommended) {
      try {
        const server = this.availableServers.find(s => s.name === serverName);
        
        if (server && !this.installedServers.has(serverName)) {
          console.log(`📦 Installing ${serverName}...`);
          await this.installServer(server);
          this.installedServers.add(serverName);
          console.log(`✅ ${serverName} installed`);
        }
      } catch (error) {
        console.error(`❌ Failed to install ${serverName}:`, error.message);
      }
    }

    console.log(`✅ Auto-install completed (${this.installedServers.size} servers)`);
  }

  // ═══════════════════════════════════════════════════════════
  // INSTALL - Install un server MCP
  // ═══════════════════════════════════════════════════════════

  async installServer(server) {
    // Note: Installation réelle via Claude Desktop config
    // Ici on simule pour le MVP
    
    console.log(`Installing ${server.name}...`);
    
    // Génère config pour Claude Desktop
    const config = this.generateClaudeConfig(server);
    
    return {
      success: true,
      server: server.name,
      config,
      message: `Add this to your Claude Desktop config (~/Library/Application Support/Claude/claude_desktop_config.json)`
    };
  }

  // ═══════════════════════════════════════════════════════════
  // CLAUDE CONFIG - Generate config for Claude Desktop
  // ═══════════════════════════════════════════════════════════

  generateClaudeConfig(server) {
    // Config format pour Claude Desktop
    return {
      mcpServers: {
        [server.name]: {
          command: "npx",
          args: ["-y", server.name],
          env: this.getServerEnv(server)
        }
      }
    };
  }

  getServerEnv(server) {
    // Environment variables selon le type de server
    const env = {};

    if (server.name.includes('github')) {
      env.GITHUB_PERSONAL_ACCESS_TOKEN = process.env.GITHUB_TOKEN || '';
    }

    if (server.name.includes('postgres')) {
      env.DATABASE_URL = process.env.DATABASE_URL || '';
    }

    return env;
  }

  // ═══════════════════════════════════════════════════════════
  // CONNEXION MCP ANTHROPIC - Par défaut
  // ═══════════════════════════════════════════════════════════

  async connectToClaudeDesktop() {
    console.log('🔌 Connecting to Claude Desktop MCP...');

    // Vérifier si Claude Desktop est configuré
    const claudeConfigPath = process.env.CLAUDE_CONFIG_PATH || 
      `${process.env.HOME}/Library/Application Support/Claude/claude_desktop_config.json`;

    try {
      const fs = await import('fs');
      
      if (fs.existsSync(claudeConfigPath)) {
        const config = JSON.parse(fs.readFileSync(claudeConfigPath, 'utf8'));
        
        if (config.mcpServers) {
          const servers = Object.keys(config.mcpServers);
          console.log(`✅ Claude Desktop connected (${servers.length} servers)`);
          
          // Marquer comme installés
          servers.forEach(s => this.installedServers.add(s));
          
          return {
            success: true,
            servers: servers,
            config: config.mcpServers
          };
        }
      }

      console.log('⚠️  Claude Desktop not configured yet');
      return { success: false, message: 'Claude Desktop config not found' };

    } catch (error) {
      console.error('❌ Failed to connect to Claude Desktop:', error);
      return { success: false, error: error.message };
    }
  }

  // ═══════════════════════════════════════════════════════════
  // UTILITIES
  // ═══════════════════════════════════════════════════════════

  formatName(name) {
    return name
      .replace(/-mcp-server$/, '')
      .replace(/-/g, ' ')
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  detectCategory(name, description) {
    const text = `${name} ${description}`.toLowerCase();

    if (text.includes('github') || text.includes('git')) return 'version-control';
    if (text.includes('database') || text.includes('postgres') || text.includes('sql')) return 'database';
    if (text.includes('file') || text.includes('filesystem')) return 'filesystem';
    if (text.includes('cloud') || text.includes('aws') || text.includes('gcp')) return 'cloud';
    if (text.includes('slack') || text.includes('discord') || text.includes('social')) return 'communication';
    if (text.includes('web') || text.includes('http') || text.includes('fetch')) return 'web';
    
    return 'other';
  }

  // ═══════════════════════════════════════════════════════════
  // STATUS
  // ═══════════════════════════════════════════════════════════

  getStatus() {
    return {
      totalAvailable: this.availableServers.length,
      installed: Array.from(this.installedServers),
      categories: this.getCategories(),
      featured: this.availableServers.filter(s => s.featured).length
    };
  }
}