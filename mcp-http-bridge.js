#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

class MCPHttpBridge {
  constructor() {
    this.server = new Server(
      {
        name: 'local-browser-http-bridge',
        version: '1.0.0',
      }
    );
    this.httpBaseUrl = 'http://localhost:3045';
    this.setupToolHandlers();
  }

  async makeHttpRequest(toolName, args) {
    const response = await fetch(`${this.httpBaseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: {
          name: toolName,
          arguments: args || {}
        }
      })
    });

    const data = await response.json();
    if (data.success && data.response && data.response.result) {
      return data.response.result;
    }
    throw new Error(data.error || 'HTTP request failed');
  }

  setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'navigate_to_url',
            description: 'Navigate the browser to a specific URL',
            inputSchema: {
              type: 'object',
              properties: {
                url: {
                  type: 'string',
                  description: 'The URL to navigate to',
                },
              },
              required: ['url'],
            },
          },
          {
            name: 'take_screenshot',
            description: 'Take a screenshot of the current page',
            inputSchema: {
              type: 'object',
              properties: {
                fullPage: {
                  type: 'boolean',
                  description: 'Whether to capture the full page or just the viewport',
                  default: false,
                },
                selector: {
                  type: 'string',
                  description: 'CSS selector to screenshot a specific element',
                },
              },
              required: [],
            },
          },
          {
            name: 'click_element',
            description: 'Click on an element specified by CSS selector',
            inputSchema: {
              type: 'object',
              properties: {
                selector: {
                  type: 'string',
                  description: 'CSS selector of the element to click',
                },
                waitFor: {
                  type: 'number',
                  description: 'Milliseconds to wait after clicking',
                  default: 1000,
                },
              },
              required: ['selector'],
            },
          },
          {
            name: 'type_text',
            description: 'Type text into an input field specified by CSS selector',
            inputSchema: {
              type: 'object',
              properties: {
                selector: {
                  type: 'string',
                  description: 'CSS selector of the input element',
                },
                text: {
                  type: 'string',
                  description: 'Text to type into the element',
                },
                clear: {
                  type: 'boolean',
                  description: 'Whether to clear the field before typing',
                  default: true,
                },
              },
              required: ['selector', 'text'],
            },
          },
          {
            name: 'wait_for_element',
            description: 'Wait for an element to appear on the page',
            inputSchema: {
              type: 'object',
              properties: {
                selector: {
                  type: 'string',
                  description: 'CSS selector of the element to wait for',
                },
                timeout: {
                  type: 'number',
                  description: 'Timeout in milliseconds',
                  default: 5000,
                },
              },
              required: ['selector'],
            },
          },
          {
            name: 'get_page_info',
            description: 'Get information about the current page (title, URL, etc.)',
            inputSchema: {
              type: 'object',
              properties: {
                random_string: {
                  type: 'string',
                  description: 'Dummy parameter for no-parameter tools',
                },
              },
              required: ['random_string'],
            },
          },
          {
            name: 'scroll_page',
            description: 'Scroll the page up or down',
            inputSchema: {
              type: 'object',
              properties: {
                direction: {
                  type: 'string',
                  enum: ['up', 'down', 'top', 'bottom'],
                  description: 'Direction to scroll',
                },
                amount: {
                  type: 'number',
                  description: 'Amount to scroll in pixels (ignored for top/bottom)',
                  default: 500,
                },
              },
              required: ['direction'],
            },
          },
          {
            name: 'refresh_page',
            description: 'Refresh the current page',
            inputSchema: {
              type: 'object',
              properties: {
                random_string: {
                  type: 'string',
                  description: 'Dummy parameter for no-parameter tools',
                },
              },
              required: ['random_string'],
            },
          },
          {
            name: 'go_back',
            description: 'Navigate back in browser history',
            inputSchema: {
              type: 'object',
              properties: {
                random_string: {
                  type: 'string',
                  description: 'Dummy parameter for no-parameter tools',
                },
              },
              required: ['random_string'],
            },
          },
          {
            name: 'go_forward',
            description: 'Navigate forward in browser history',
            inputSchema: {
              type: 'object',
              properties: {
                random_string: {
                  type: 'string',
                  description: 'Dummy parameter for no-parameter tools',
                },
              },
              required: ['random_string'],
            },
          },
          {
            name: 'generate_image',
            description: 'Generate images using Google Gemini 2.0 Flash Preview Image Generation (requires GOOGLE_AI_KEY environment variable)',
            inputSchema: {
              type: 'object',
              properties: {
                description: {
                  type: 'string',
                  description: 'Text description of the image to generate',
                },
              },
              required: ['description'],
            },
          },
        ],
      };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        console.error(`[Bridge] Calling tool: ${name} with args:`, args);
        const result = await this.makeHttpRequest(name, args);
        console.error(`[Bridge] Tool ${name} completed successfully`);
        return result;
      } catch (error) {
        console.error(`[Bridge] Error in tool ${name}:`, error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        return {
          content: [
            {
              type: 'text',
              text: `Error: ${errorMessage}`,
            },
          ],
        };
      }
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Local Browser MCP HTTP Bridge running on stdio');
  }
}

const bridge = new MCPHttpBridge();
bridge.run().catch(console.error);






