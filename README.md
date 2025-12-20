# 🚀 MCP Orchestrator

**AI-Powered Development & Marketing Automation by Nexus Studio**

Automate your entire development workflow from feature request to deployment and marketing—all powered by AI orchestration.

---

## ✨ Features

- 🔐 **Admin Authentication** - Secure password-protected access (single admin)
- 🤖 **AI Code Generation** - Groq Llama 3.3 70B generates production-ready code
- 🔌 **MCP Ecosystem** - Auto-discovery and installation of MCP servers
- 🚀 **Automated Deployment** - Push to GitHub + deploy to staging automatically
- 📢 **Marketing Automation** - Auto-publish to Dev.to & Hashnode
- 💬 **Chat Interface** - Natural language feature requests
- 👥 **Workers Monitoring** - Track AI workers in real-time
- 📊 **Campaign Manager** - Manage multi-platform marketing campaigns
- 🌐 **MCP Registry Browser** - Browse and install 100+ MCP servers

---

## 🔌 MCP Integration

**Auto-connects to Claude Desktop MCP** by default and discovers 100+ servers from:

- **GitHub Official**: https://github.com/modelcontextprotocol
- **mcpservers.org**: Community-curated registry
- **Featured Servers**: Supabase, Cloudflare, Discord, Slack, GitHub

**Auto-installs recommended servers** on first launch:
- `github-mcp-server` - GitHub operations
- `filesystem-mcp-server` - File operations
- `fetch-mcp-server` - HTTP requests
- `postgres-mcp-server` - Database (optional)

---

## 🏗️ Architecture

**NEXUS AXION** - Multi-page frontend + unified API gateway + backend logic

```
mcp-orchestrator/
├── index.html          # Chat interface (with login)
├── workers.html        # Workers monitoring
├── campaigns.html      # Marketing campaigns
├── mcp-servers.html    # MCP servers browser
├── settings.html       # API credentials
├── api.js             # API Gateway
├── server.js          # Backend logic
├── mcp-discovery.js   # MCP registry integration
├── auth-middleware.js # Authentication
├── package.json       # Dependencies
└── .env               # Environment variables
```

---

## 🚀 Quick Start

### 1. Clone Repository

```bash
git clone https://github.com/Nexus-Studio-CEO/mcp-orchestrator.git
cd mcp-orchestrator
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment

```bash
cp .env.example .env
# Edit .env and add your API keys
```

**Required credentials:**
- **Admin Password**: Set your admin password (default: `nexus-studio-2024`)
- **Groq API Key**: https://console.groq.com/keys
- **GitHub Token**: https://github.com/settings/tokens (scopes: `repo`)
- **Dev.to API Key**: https://dev.to/settings/extensions
- **Hashnode API Key**: https://hashnode.com/settings/developer

**Optional (recommended):**
- **Claude Desktop**: Install for MCP integration
- **AUTO_INSTALL_MCP**: Set to `true` to auto-install recommended servers

### 4. Run Locally

```bash
npm start
```

Open http://localhost:3000

**First login:**
- Password: `nexus-studio-2024` (or your custom password from .env)
- You'll be greeted as "Nexus Studio CEO" (admin)

---

## 📦 Deployment (Render)

### 1. Create New Web Service

1. Go to https://render.com
2. Connect your GitHub repository
3. Configure:
   - **Name**: mcp-orchestrator
   - **Environment**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`

### 2. Add Environment Variables

In Render dashboard, add all variables from `.env`:
- `ADMIN_PASSWORD`
- `GROQ_API_KEY`
- `GITHUB_TOKEN`
- `DEVTO_API_KEY`
- `HASHNODE_API_KEY`
- `HASHNODE_PUB_ID`
- `AUTO_INSTALL_MCP` (set to `true`)

### 3. Deploy

Click "Create Web Service" - deployment starts automatically!

Your app will be live at: `https://mcp-orchestrator.onrender.com`

---

## 💡 Usage

### First Login

1. Open homepage: `/`
2. Enter admin password (default: `nexus-studio-2024`)
3. You'll be logged in as "Nexus Studio CEO"

### Chat Interface

1. Open homepage: `/`
2. Type feature request: "Add a dark mode toggle"
3. AI decomposes into tasks
4. Workers execute in parallel
5. Deploy to staging automatically
6. Validate and deploy to production

### Workers Monitoring

1. Open workers page: `/workers.html`
2. View real-time worker status
3. Monitor tasks completed
4. Check success rates
5. Restart workers if needed

### Marketing Campaigns

1. Open campaigns page: `/campaigns.html`
2. Click "New Campaign"
3. Fill in details (title, description, URL)
4. Select platforms (Dev.to, Hashnode)
5. Click "Launch Campaign"
6. Articles published automatically!

### Settings

1. Open settings page: `/settings.html`
2. Enter API credentials
3. Click "Save" for each platform
4. Click "Test" to verify connection

### MCP Servers Browser

1. Open MCP servers page: `/mcp-servers.html`
2. Browse 100+ available servers
3. Filter by category (Database, Cloud, Communication, etc.)
4. Click "Install" to add servers
5. Get installation instructions for Claude Desktop

---

## 🛠️ Tech Stack

- **Frontend**: HTML, CSS, JavaScript (Vanilla)
- **Backend**: Node.js, Express
- **Database**: Turso (libSQL) / SQLite
- **AI**: Groq (Llama 3.3 70B)
- **MCP**: Model Context Protocol (100+ servers)
- **Auth**: Simple password-based (single admin)
- **Deploy**: GitHub + Render
- **Marketing**: Dev.to, Hashnode APIs

---

## 🔧 Development

### Run in Development Mode

```bash
npm run dev
```

Auto-restarts server on file changes.

### Database

Uses Turso (cloud SQLite) by default. Falls back to local file if not configured.

**Tables:**
- `chat_history` - Chat messages
- `campaigns` - Marketing campaigns
- `credentials` - API keys (encrypted)

### Workers

**2 Workers (MVP):**
- **CodeGen** - Generates code via Groq API
- **Deployer** - Pushes to GitHub + triggers deploy

---

## 📝 Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `PORT` | Server port (default: 3000) | No |
| `NODE_ENV` | Environment (production/development) | No |
| `ADMIN_PASSWORD` | Admin login password | Yes |
| `GROQ_API_KEY` | Groq API key for AI | Yes |
| `GITHUB_TOKEN` | GitHub Personal Access Token | Yes |
| `DEVTO_API_KEY` | Dev.to API key | No |
| `HASHNODE_API_KEY` | Hashnode API key | No |
| `HASHNODE_PUB_ID` | Hashnode Publication ID | No |
| `TURSO_DATABASE_URL` | Turso database URL | No |
| `TURSO_AUTH_TOKEN` | Turso auth token | No |
| `AUTO_INSTALL_MCP` | Auto-install MCP servers (true/false) | No |
| `CLAUDE_CONFIG_PATH` | Claude Desktop config path | No |

---

## 🎯 Roadmap

### MVP (Current)
- ✅ Chat interface
- ✅ 2 Workers (CodeGen + Deployer)
- ✅ 2 Platforms (Dev.to + Hashnode)
- ✅ Basic orchestration

### Phase 2 (Next)
- [ ] Multi-workers (4 specialized)
- [ ] Reddit + HN integration
- [ ] Dashboard analytics
- [ ] Team collaboration

### Phase 3 (Future)
- [ ] Custom MCP servers
- [ ] Marketplace
- [ ] API access
- [ ] White-label option

---

## 🤝 Contributing

Contributions welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

---

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details.

---

## 🌟 Credits

**Created by Nexus Studio CEO**

- GitHub: [@Nexus-Studio-CEO](https://github.com/Nexus-Studio-CEO)
- Twitter: [@NexusStudioCEO](https://twitter.com/NexusStudioCEO)

**Powered by:**
- Groq (AI inference)
- Anthropic Claude (orchestration)
- Model Context Protocol (MCP)

---

## 📮 Support

- **Issues**: https://github.com/Nexus-Studio-CEO/mcp-orchestrator/issues
- **Email**: contact@nexus-studio.dev
- **Discord**: [Join our community](https://discord.gg/nexus-studio)

---

**Made with ❤️ by Nexus Studio**

*Automating the future, one feature at a time.*