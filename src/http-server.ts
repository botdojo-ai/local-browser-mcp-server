#!/usr/bin/env node

import { config } from 'dotenv';
import http from 'http';
import { spawn, ChildProcess } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as fs from 'fs';
import * as path from 'path';

// Load environment variables from .env file
config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

class BrowserMCPHttpServer {
  private mcpProcess: ChildProcess | null = null;
  private httpServer: http.Server | null = null;

  constructor() {
    this.setupGracefulShutdown();
  }

  private setupGracefulShutdown() {
    process.on('SIGINT', () => {
      console.log('\nShutting down...');
      this.cleanup();
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      console.log('\nShutting down...');
      this.cleanup();
      process.exit(0);
    });
  }

  private cleanup() {
    if (this.mcpProcess) {
      this.mcpProcess.kill('SIGTERM');
      this.mcpProcess = null;
    }
    if (this.httpServer) {
      this.httpServer.close();
      this.httpServer = null;
    }
  }

  private startMCPProcess() {
    const mcpServerPath = join(__dirname, 'index.js');
    
    this.mcpProcess = spawn('node', [mcpServerPath], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.mcpProcess.stderr?.on('data', (data) => {
      console.log('MCP Server:', data.toString().trim());
    });

    this.mcpProcess.on('error', (error) => {
      console.error('MCP Process error:', error);
    });

    this.mcpProcess.on('exit', (code) => {
      console.log(`MCP Process exited with code ${code}`);
      this.mcpProcess = null;
    });

    return this.mcpProcess;
  }

  private async sendToMCP(message: any): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.mcpProcess || !this.mcpProcess.stdin || !this.mcpProcess.stdout) {
        reject(new Error('MCP process not available'));
        return;
      }

      let responseData = '';
      
      const onData = (data: Buffer) => {
        responseData += data.toString();
        try {
          const response = JSON.parse(responseData);
          this.mcpProcess!.stdout!.removeListener('data', onData);
          resolve(response);
        } catch (e) {
          // Continue collecting data
        }
      };

      this.mcpProcess.stdout.on('data', onData);
      
      this.mcpProcess.stdin.write(JSON.stringify(message) + '\n');
      
      // Timeout after 60 seconds
      setTimeout(() => {
        this.mcpProcess!.stdout!.removeListener('data', onData);
        reject(new Error('MCP request timeout'));
      }, 60000);
    });
  }

  private createHttpServer() {
    this.httpServer = http.createServer(async (req, res) => {
      // Enable CORS
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
      }

      // Health check endpoint
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ 
          status: 'ok', 
          server: 'Local Browser MCP HTTP Server',
          mcpProcess: this.mcpProcess ? 'running' : 'stopped'
        }));
        return;
      }

      // Test endpoints for browser automation
      if (req.url === '/test/google' && req.method === 'GET') {
        try {
          const response = await this.sendToMCP({
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: {
              name: 'navigate_to_url',
              arguments: { url: 'https://google.com' }
            }
          });
          
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, response }));
        } catch (error) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }));
        }
        return;
      }

      if (req.url === '/test/screenshot' && req.method === 'GET') {
        try {
          const response = await this.sendToMCP({
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/call',
            params: {
              name: 'take_screenshot',
              arguments: { fullPage: false }
            }
          });
          
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, response }));
        } catch (error) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }));
        }
        return;
      }

      // List available tools
      if (req.url === '/tools' && req.method === 'GET') {
        try {
          const response = await this.sendToMCP({
            jsonrpc: '2.0',
            id: 3,
            method: 'tools/list',
            params: {}
          });
          
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, response }));
        } catch (error) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }));
        }
        return;
      }

      // Custom MCP requests
      if (req.url === '/mcp' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => {
          body += chunk.toString();
        });

        req.on('end', async () => {
          try {
            const requestData = JSON.parse(body);
            
            // Convert simplified format to proper JSON-RPC 2.0 if needed
            let mcpRequest;
            if (requestData.method && requestData.params) {
              // Convert simplified format to JSON-RPC 2.0
              mcpRequest = {
                jsonrpc: '2.0',
                id: requestData.id || 1,
                method: requestData.method,
                params: requestData.params
              };
            } else {
              // Assume it's already properly formatted
              mcpRequest = requestData;
            }
            
            const response = await this.sendToMCP(mcpRequest);
            
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, response }));
          } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Parse error' }));
          }
        });
        return;
      }

      // Download generated images
      if (req.url?.startsWith('/download/') && req.method === 'GET') {
        const filename = req.url.split('/download/')[1];
        
        // Validate filename to prevent directory traversal
        if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid filename' }));
          return;
        }
        
        const filePath = path.join(process.cwd(), 'generated-images', filename);
        
        try {
          // Check if file exists
          if (!fs.existsSync(filePath)) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Image not found' }));
            return;
          }
          
          // Determine content type based on file extension
          const ext = path.extname(filename).toLowerCase();
          let contentType = 'application/octet-stream';
          if (ext === '.png') {
            contentType = 'image/png';
          } else if (ext === '.jpg' || ext === '.jpeg') {
            contentType = 'image/jpeg';
          }
          
          // Read and serve the file
          const imageBuffer = fs.readFileSync(filePath);
          res.writeHead(200, { 
            'Content-Type': contentType,
            'Content-Disposition': `attachment; filename="${filename}"`
          });
          res.end(imageBuffer);
        } catch (error) {
          console.error('Error serving image:', error);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Error reading image file' }));
        }
        return;
      }

      // Default response with available endpoints
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        message: 'Local Browser MCP HTTP Server',
        endpoints: {
          '/health': 'GET - Health check',
          '/tools': 'GET - List available MCP tools',
          '/test/google': 'GET - Navigate to Google',
          '/test/screenshot': 'GET - Take a screenshot',
          '/download/{filename}': 'GET - Download generated images',
          '/mcp': 'POST - Send custom MCP requests'
        },
        note: 'This is a test server. For full MCP functionality, use the stdio transport with Cursor.'
      }));
    });

    return this.httpServer;
  }

  async start() {
    console.log('Starting Local Browser MCP HTTP Server...');
    
    // Start the MCP process
    console.log('Starting MCP process...');
    this.startMCPProcess();
    
    // Wait a moment for MCP process to initialize
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Start HTTP server
    const server = this.createHttpServer();
    
    server.listen(3045, () => {
      console.log('🚀 HTTP Server running on http://localhost:3045');
      console.log('📊 Health check: http://localhost:3045/health');
      console.log('🔧 Available tools: http://localhost:3045/tools');
      console.log('🧪 Test Google: http://localhost:3045/test/google');
      console.log('📸 Test Screenshot: http://localhost:3045/test/screenshot');
      console.log('');
      console.log('For full MCP functionality with Cursor, use the stdio transport configuration.');
      console.log('This HTTP server is for testing purposes only.');
    });

    server.on('error', (error) => {
      console.error('HTTP Server error:', error);
    });
  }
}

const httpServer = new BrowserMCPHttpServer();
httpServer.start().catch(console.error);


