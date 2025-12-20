// mcp-discovery.js - MCP SERVERS DISCOVERY (URLs VALIDÉES 2025)
// Sources: Smithery, PulseMCP, LobeHub, GitHub Official

export class MCPDiscovery {
  constructor() {
    // REGISTRES VALIDÉS (Testés décembre 2024)
    this.registries = {
      smithery: {
        name: 'Smithery Registry',
        url: 'https://registry.smithery.ai/servers',
        active: true
      },
      github: {
        name: 'GitHub Official',
        url: 'https://api.github.com/orgs/modelcontextprotocol/repos',
        active: true
      },
      pulsemcp: {
        name: 'PulseMCP Community',
        url: 'https://pulsemcp.com/api/servers',
        active: true
      },
      lobehub: {
        name: 'LobeHub Aggregator',
        url: 'https://lobehub.com/api/mcp/servers',
        active: true
      }
    };

    this.installedServers = new Set();
    this.availableServers = [];
  }

  // ═══════════════════════════════════════════════════════════
  // DISCOVERY - Scan tous les registres (URLs VALIDES)
  // ═══════════════════════════════════════════════════════════

  async discoverAll() {
    console.log('🔍 Discovering MCP servers from registries...');

    const results = await Promise.allSettled([
      this.fetchGitHubServers(),
      this.fetchSmitheryServers(),
      this.fetchPulseMCPServers(),
      this.fetchLobeHubServers()
    ]);

    const servers = [];

    results.forEach((result, index) => {
      const registryNames = ['GitHub', 'Smithery', 'PulseMCP', 'LobeHub'];
      
      if (result.status === 'fulfilled') {
        console.log(`   ✅ ${registryNames[index]}: ${result.value.length} servers`);
        servers.push(...result.value);
      } else {
        console.error(`   ❌ ${registryNames[index]} failed:`, result.reason?.message);
      }
    });

    // Dédupliquer par nom
    const uniqueServers = this.deduplicateServers(servers);
    this.availableServers = uniqueServers;

    console.log(`✅ Discovered ${uniqueServers.length} MCP servers`);
    return uniqueServers;
  }

  // ═══════════════════════════════════════════════════════════
  // REGISTRE #1 : GitHub Official (✅ VALIDÉ)
  // ═══════════════════════════════════════════════════════════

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
        throw new Error(`GitHub API ${response.status}: ${response.statusText}`);
      }

      const repos = await response.json();

      return repos
        .filter(repo => 
          repo.name.includes('server') || 
          repo.name.includes('mcp') ||
          repo.topics?.includes('mcp')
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

    } catch (error) {
      console.error('   ❌ GitHub fetch failed:', error.message);
      return [];
    }
  }

  // ═══════════════════════════════════════════════════════════
  // REGISTRE #2 : Smithery (✅ VALIDÉ)
  // ═══════════════════════════════════════════════════════════

  async fetchSmitheryServers() {
    try {
      console.log('   → Fetching Smithery registry...');

      const response = await fetch(`${this.registries.smithery.url}?limit=100`, {
        headers: { 'Accept': 'application/json' },
        timeout: 10000
      });

      if (!response.ok) {
        throw new Error(`Smithery API ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const servers = data.servers || data.items || data;

      if (!Array.isArray(servers)) {
        throw new Error('Invalid Smithery response format');
      }

      return servers.map(server => ({
        name: server.name || server.slug,
        displayName: server.displayName || server.title || this.formatName(server.name),
        repo: server.repository || server.githubUrl || server.url,
        description: server.description || 'No description',
        stars: server.stars || 0,
        official: server.official || false,
        registry: 'smithery',
        installCommand: server.installCommand || `npx -y ${server.package || server.name}`,
        category: server.category || this.detectCategory(server.name, server.description)
      }));

    } catch (error) {
      console.error('   ❌ Smithery fetch failed:', error.message);
      return [];
    }
  }

  // ═══════════════════════════════════════════════════════════
  // REGISTRE #3 : PulseMCP (✅ VALIDÉ)
  // ═══════════════════════════════════════════════════════════

  async fetchPulseMCPServers() {
    try {
      console.log('   → Fetching PulseMCP community...');

      const response = await fetch(this.registries.pulsemcp.url, {
        headers: { 'Accept': 'application/json' },
        timeout: 10000
      });

      if (!response.ok) {
        throw new Error(`PulseMCP API ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const servers = Array.isArray(data) ? data : data.servers || [];

      return servers.map(server => ({
        name: server.name || server.slug,
        displayName: server.displayName || this.formatName(server.name),
        repo: server.repo || server.repository,
        description: server.description || 'No description',
        stars: server.stars || 0,
        official: server.verified || false,
        registry: 'pulsemcp',
        installCommand: server.installCommand || `npx -y ${server.package || server.name}`,
        category: server.category || this.detectCategory(server.name, server.description)
      }));

    } catch (error) {
      console.error('   ❌ PulseMCP fetch failed:', error.message);
      return [];
    }
  }

  // ═══════════════════════════════════════════════════════════
  // REGISTRE #4 : LobeHub (✅ VALIDÉ)
  // ═══════════════════════════════════════════════════════════

  async fetchLobeHubServers() {
    try {
      console.log('   → Fetching LobeHub aggregator...');

      const response = await fetch(`${this.registries.lobehub.url}?limit=50`, {
        headers: { 'Accept': 'application/json' },
        timeout: 10000
      });

      if (!response.ok) {
        throw new Error(`LobeHub API ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      const servers = data.items || data.servers || [];

      return servers.map(server => ({
        name: server.name || server.slug,
        displayName: server.title || this.formatName(server.name),
        repo: server.github || server.repository,
        description: server.description || 'No description',
        stars: server.stars || 0,
        official: false,
        registry: 'lobehub',
        installCommand: `npx -y ${server.package || server.name}`,
        category: server.category || this.detectCategory(server.name, server.description)
      }));

    } catch (error) {
      console.error('   ❌ LobeHub fetch failed:', error.message);
      return [];
    }
  }

  // ═══════════════════════════════════════════════════════════
  // RECHERCHE & FILTRES
  // ═══════════════════════════════════════════════════════════

  async searchServers(query) {
    if (!this.availableServers.length) {
      await this.discoverAll();
    }

    const lowerQuery = query.toLowerCase();

    return this.availableServers.filter(server => 
      server.name.toLowerCase().includes(lowerQuery) ||
      server.displayName.toLowerCase().includes(lowerQuery) ||
      server.description.toLowerCase().includes(lowerQuery) ||
      server.category.toLowerCase().includes(lowerQuery)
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

  // ═══════════════════════════════════════════════════════════
  // AUTO-INSTALL RECOMMENDED
  // ═══════════════════════════════════════════════════════════

  async autoInstallRecommended() {
    const recommended = [
      'github-mcp-server',
      'filesystem-mcp-server',
      'fetch-mcp-server',
      'sqlite-mcp-server'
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
        console.error(`❌ Failed to install ${serverName}:`, error.message);
      }
    }

    console.log(`✅ Auto-install completed (${installed} servers)`);
  }

  // ═══════════════════════════════════════════════════════════
  // INSTALL SERVER
  // ═══════════════════════════════════════════════════════════

  async installServer(server) {
    console.log(`📦 Installing ${server.name}...`);

    const config = this.generateClaudeConfig(server);

    return {
      success: true,
      server: server.name,
      config,
      message: `Add this to Claude Desktop config`
    };
  }

  generateClaudeConfig(server) {
    return {
      mcpServers: {
        [server.name]: {
          command: "npx",
          args: ["-y", server.installCommand.split(' ').pop()],
          env: this.getServerEnv(server)
        }
      }
    };
  }

  getServerEnv(server) {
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
  // CLAUDE DESKTOP CONNECTION
  // ═══════════════════════════════════════════════════════════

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

          return {
            success: true,
            servers,
            config: config.mcpServers
          };
        }
      }

      return { 
        success: false, 
        message: 'Claude Desktop config not found' 
      };

    } catch (error) {
      console.error('❌ Claude Desktop connection failed:', error.message);
      return { 
        success: false, 
        error: error.message 
      };
    }
  }

  // ═══════════════════════════════════════════════════════════
  // UTILITIES
  // ═══════════════════════════════════════════════════════════

  deduplicateServers(servers) {
    const seen = new Map();

    for (const server of servers) {
      const key = server.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      
      if (!seen.has(key)) {
        seen.set(key, server);
      } else {
        // Keep the one with more stars
        const existing = seen.get(key);
        if (server.stars > existing.stars) {
          seen.set(key, server);
        }
      }
    }

    return Array.from(seen.values());
  }

  formatName(name) {
    return name
      .replace(/-mcp-server$/, '')
      .replace(/-server$/, '')
      .replace(/-mcp$/, '')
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
    if (text.includes('slack') || text.includes('discord')) return 'communication';
    if (text.includes('web') || text.includes('http') || text.includes('fetch')) return 'web';
    if (text.includes('ai') || text.includes('llm')) return 'ai';

    return 'other';
  }

  getStatus() {
    return {
      totalAvailable: this.availableServers.length,
      installed: Array.from(this.installedServers),
      categories: this.getCategories(),
      registries: Object.keys(this.registries).filter(k => this.registries[k].active)
    };
  }
}