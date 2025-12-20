// auth-middleware.js - SIMPLE ADMIN AUTHENTICATION
// MVP : Toi = Admin = Seul utilisateur

export class AuthMiddleware {
  constructor() {
    this.adminPassword = process.env.ADMIN_PASSWORD || 'nexus-studio-2024';
    this.sessions = new Map(); // In-memory sessions (MVP)
  }

  // ═══════════════════════════════════════════════════════════
  // MIDDLEWARE - Protect routes
  // ═══════════════════════════════════════════════════════════

  protect() {
    return (req, res, next) => {
      const sessionToken = req.headers['x-session-token'] || 
                          req.cookies?.sessionToken;

      console.log('🔒 Auth check:', {
        path: req.path,
        hasToken: !!sessionToken,
        token: sessionToken ? sessionToken.substring(0, 8) + '...' : 'none'
      });

      if (!sessionToken) {
        console.log('   ❌ No session token');
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      const session = this.sessions.get(sessionToken);

      if (!session || this.isExpired(session)) {
        console.log('   ❌ Invalid or expired session');
        this.sessions.delete(sessionToken);
        return res.status(401).json({
          success: false,
          message: 'Session expired'
        });
      }

      // Update last activity
      session.lastActivity = Date.now();
      req.user = session.user;
      
      console.log('   ✅ Auth successful:', session.user.name);

      next();
    };
  }

  // ═══════════════════════════════════════════════════════════
  // LOGIN
  // ═══════════════════════════════════════════════════════════

  async login(password) {
    console.log('🔐 Login attempt');
    console.log('   Expected password length:', this.adminPassword.length);
    console.log('   Provided password length:', password?.length || 0);
    
    if (password !== this.adminPassword) {
      console.log('   ❌ Invalid password');
      return {
        success: false,
        message: 'Invalid password'
      };
    }

    // Generate session token
    const sessionToken = this.generateToken();
    
    const session = {
      user: {
        id: 'admin',
        name: 'Nexus Studio CEO',
        role: 'admin'
      },
      createdAt: Date.now(),
      lastActivity: Date.now(),
      expiresAt: Date.now() + (24 * 60 * 60 * 1000) // 24h
    };

    this.sessions.set(sessionToken, session);

    console.log('✅ Admin logged in');
    console.log('   Session token:', sessionToken.substring(0, 8) + '...');
    console.log('   Active sessions:', this.sessions.size);

    return {
      success: true,
      sessionToken,
      user: session.user
    };
  }

  // ═══════════════════════════════════════════════════════════
  // LOGOUT
  // ═══════════════════════════════════════════════════════════

  logout(sessionToken) {
    if (this.sessions.has(sessionToken)) {
      this.sessions.delete(sessionToken);
      console.log('✅ Admin logged out');
      return { success: true };
    }

    return { success: false, message: 'Session not found' };
  }

  // ═══════════════════════════════════════════════════════════
  // VERIFY SESSION
  // ═══════════════════════════════════════════════════════════

  verifySession(sessionToken) {
    const session = this.sessions.get(sessionToken);

    if (!session) {
      return { valid: false, message: 'Session not found' };
    }

    if (this.isExpired(session)) {
      this.sessions.delete(sessionToken);
      return { valid: false, message: 'Session expired' };
    }

    return {
      valid: true,
      user: session.user,
      expiresAt: session.expiresAt
    };
  }

  // ═══════════════════════════════════════════════════════════
  // UTILITIES
  // ═══════════════════════════════════════════════════════════

  generateToken() {
    return Array.from({ length: 32 }, () => 
      Math.random().toString(36).charAt(2)
    ).join('');
  }

  isExpired(session) {
    return Date.now() > session.expiresAt;
  }

  // ═══════════════════════════════════════════════════════════
  // CLEANUP - Remove expired sessions
  // ═══════════════════════════════════════════════════════════

  cleanupExpiredSessions() {
    const now = Date.now();
    let cleaned = 0;

    for (const [token, session] of this.sessions.entries()) {
      if (now > session.expiresAt) {
        this.sessions.delete(token);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      console.log(`🧹 Cleaned ${cleaned} expired sessions`);
    }

    return cleaned;
  }

  // Run cleanup every hour
  startCleanup() {
    setInterval(() => {
      this.cleanupExpiredSessions();
    }, 60 * 60 * 1000); // 1 hour
  }
}