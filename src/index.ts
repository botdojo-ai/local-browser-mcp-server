#!/usr/bin/env node

import { config } from 'dotenv';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import puppeteer, { Browser, Page } from 'puppeteer';
import { GoogleGenerativeAI } from '@google/generative-ai';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

// Removed __dirname to avoid ES module issues

// Load environment variables from .env file
config();

class BrowserMCPServer {
  private server: Server;
  private browser: Browser | null = null;
  private page: Page | null = null;

  constructor() {
    this.server = new Server(
      {
        name: 'local-browser-mcp-server',
        version: '1.0.0',
      }
    );

    this.setupToolHandlers();
    this.setupErrorHandling();
  }

  private async ensureBrowser(): Promise<void> {
    try {
      if (!this.browser) {
        console.error('[MCP Browser] Launching browser...');

        this.browser = await puppeteer.launch({
          headless: process.env.MCP_HEADLESS === 'true', // Set to true for headless mode
          defaultViewport: { width: 1280, height: 720 },
          executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          userDataDir: '/tmp/chrome-mcp-data', // Use separate profile
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-web-security',
            '--allow-running-insecure-content',
            '--disable-features=VizDisplayCompositor',
            '--no-first-run',
            '--disable-default-apps',
            '--disable-sync',
            '--disable-translate',
            '--disable-extensions-except',
            '--disable-plugins-discovery',
            '--remote-debugging-port=9222'
          ],
          timeout: 60000
        });
        console.error('[MCP Browser] Browser launched successfully');
      }

      if (!this.page) {
        console.error('[MCP Browser] Creating new page...');
        this.page = await this.browser.newPage();
        await this.page.setViewport({ width: 1280, height: 720 });
        console.error('[MCP Browser] Page created successfully');
      }
    } catch (error) {
      console.error('[MCP Browser] Error in ensureBrowser:', error);
      
      // Clean up on error
      this.page = null;
      this.browser = null;
      
      throw new Error(`Failed to launch browser: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private setupToolHandlers(): void {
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
              properties: {},
              required: [],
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
              properties: {},
              required: [],
            },
          },
          {
            name: 'go_back',
            description: 'Navigate back in browser history',
            inputSchema: {
              type: 'object',
              properties: {},
              required: [],
            },
          },
          {
            name: 'go_forward',
            description: 'Navigate forward in browser history',
            inputSchema: {
              type: 'object',
              properties: {},
              required: [],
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
        console.error(`[MCP Browser] Calling tool: ${name} with args:`, args);
        
        // Skip browser initialization for AI-only tools
        if (name !== 'generate_image') {
          await this.ensureBrowser();
        }

        if (!args) {
          throw new Error('No arguments provided');
        }

        let result;
        switch (name) {
          case 'navigate_to_url':
            result = await this.navigateToUrl(args.url as string);
            break;

          case 'take_screenshot':
            result = await this.takeScreenshot(args.fullPage as boolean, args.selector as string);
            break;

          case 'click_element':
            result = await this.clickElement(args.selector as string, args.waitFor as number);
            break;

          case 'type_text':
            result = await this.typeText(args.selector as string, args.text as string, args.clear as boolean);
            break;

          case 'wait_for_element':
            result = await this.waitForElement(args.selector as string, args.timeout as number);
            break;

          case 'get_page_info':
            result = await this.getPageInfo();
            break;

          case 'scroll_page':
            result = await this.scrollPage(args.direction as string, args.amount as number);
            break;

          case 'refresh_page':
            result = await this.refreshPage();
            break;

          case 'go_back':
            result = await this.goBack();
            break;

          case 'go_forward':
            result = await this.goForward();
            break;

          case 'generate_image':
            result = await this.generateImage(args.description as string);
            break;

          default:
            throw new Error(`Unknown tool: ${name}`);
        }

        console.error(`[MCP Browser] Tool ${name} completed successfully`);
        return result;

      } catch (error) {
        console.error(`[MCP Browser] Error in tool ${name}:`, error);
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

  private async navigateToUrl(url: string) {
    console.error(`[MCP Browser] navigateToUrl called with: ${url}`);
    
    if (!this.page) throw new Error('Browser not initialized');

    console.error(`[MCP Browser] Navigating to: ${url}`);
    await this.page.goto(url, { waitUntil: 'networkidle2' });
    
    console.error(`[MCP Browser] Getting page title...`);
    const title = await this.page.title();
    
    console.error(`[MCP Browser] Navigation complete. Title: ${title}`);

    return {
      content: [
        {
          type: 'text',
          text: `Successfully navigated to: ${url}\nPage title: ${title}`,
        },
      ],
    };
  }

  private async takeScreenshot(fullPage: boolean = false, selector?: string) {
    if (!this.page) throw new Error('Browser not initialized');

    let screenshotBuffer: Buffer;

    if (selector) {
      const element = await this.page.$(selector);
      if (!element) {
        throw new Error(`Element not found: ${selector}`);
      }
      screenshotBuffer = await element.screenshot({ type: 'png' });
    } else {
      screenshotBuffer = await this.page.screenshot({
        type: 'png',
        fullPage,
      });
    }

    const base64Screenshot = screenshotBuffer.toString('base64');

    return {
      content: [
        {
          type: 'text',
          text: `Screenshot captured${selector ? ` of element: ${selector}` : ''}`,
        },
        {
          type: 'image',
          data: base64Screenshot,
          mimeType: 'image/png',
        },
      ],
    };
  }

  private async clickElement(selector: string, waitFor: number = 1000) {
    if (!this.page) throw new Error('Browser not initialized');

    await this.page.waitForSelector(selector, { timeout: 5000 });
    await this.page.click(selector);

    if (waitFor > 0) {
      await this.page.waitForTimeout(waitFor);
    }

    return {
      content: [
        {
          type: 'text',
          text: `Successfully clicked element: ${selector}`,
        },
      ],
    };
  }

  private async typeText(selector: string, text: string, clear: boolean = true) {
    if (!this.page) throw new Error('Browser not initialized');

    await this.page.waitForSelector(selector, { timeout: 5000 });

    if (clear) {
      await this.page.click(selector, { clickCount: 3 });
    }

    await this.page.type(selector, text);

    return {
      content: [
        {
          type: 'text',
          text: `Successfully typed "${text}" into element: ${selector}`,
        },
      ],
    };
  }

  private async waitForElement(selector: string, timeout: number = 5000) {
    if (!this.page) throw new Error('Browser not initialized');

    await this.page.waitForSelector(selector, { timeout });

    return {
      content: [
        {
          type: 'text',
          text: `Element found: ${selector}`,
        },
      ],
    };
  }

  private async getPageInfo() {
    if (!this.page) throw new Error('Browser not initialized');

    const title = await this.page.title();
    const url = this.page.url();
    const viewport = this.page.viewport();

    return {
      content: [
        {
          type: 'text',
          text: `Page Information:
Title: ${title}
URL: ${url}
Viewport: ${viewport?.width}x${viewport?.height}`,
        },
      ],
    };
  }

  private async scrollPage(direction: string, amount: number = 500) {
    if (!this.page) throw new Error('Browser not initialized');

    switch (direction) {
      case 'up':
        await this.page.evaluate((amount) => window.scrollBy(0, -amount), amount);
        break;
      case 'down':
        await this.page.evaluate((amount) => window.scrollBy(0, amount), amount);
        break;
      case 'top':
        await this.page.evaluate(() => window.scrollTo(0, 0));
        break;
      case 'bottom':
        await this.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        break;
      default:
        throw new Error(`Invalid scroll direction: ${direction}`);
    }

    return {
      content: [
        {
          type: 'text',
          text: `Scrolled ${direction}${direction === 'up' || direction === 'down' ? ` by ${amount}px` : ''}`,
        },
      ],
    };
  }

  private async refreshPage() {
    if (!this.page) throw new Error('Browser not initialized');

    await this.page.reload({ waitUntil: 'networkidle2' });

    return {
      content: [
        {
          type: 'text',
          text: 'Page refreshed successfully',
        },
      ],
    };
  }

  private async goBack() {
    if (!this.page) throw new Error('Browser not initialized');

    await this.page.goBack({ waitUntil: 'networkidle2' });

    return {
      content: [
        {
          type: 'text',
          text: 'Navigated back in history',
        },
      ],
    };
  }

  private async goForward() {
    if (!this.page) throw new Error('Browser not initialized');

    await this.page.goForward({ waitUntil: 'networkidle2' });

    return {
      content: [
        {
          type: 'text',
          text: 'Navigated forward in history',
        },
      ],
    };
  }

  private async generateImage(description: string) {
    console.error(`[MCP Browser] Generating image for: ${description}`);
    console.error(`[MCP Browser] Function started successfully`);

    try {
      // Get API key from environment
      const apiKey = process.env.GOOGLE_AI_KEY;
      if (!apiKey) {
        throw new Error('GOOGLE_AI_KEY environment variable is not set');
      }

      console.error(`[MCP Browser] Making direct REST API call to Google AI...`);
      
      // Use direct REST API call instead of SDK
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-preview-image-generation:generateContent?key=${apiKey}`;
      
      const requestBody = {
        contents: [{
          parts: [{ text: description }]
        }],
        generationConfig: {
          temperature: 0.4,
          topK: 32,
          topP: 1,
          maxOutputTokens: 4096,
          responseModalities: ["Text", "Image"]
        }
      };

      console.error(`[MCP Browser] Request body:`, JSON.stringify(requestBody, null, 2));

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`[MCP Browser] API Error Response:`, errorText);
        throw new Error(`API request failed: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const data = await response.json();
      console.error(`[MCP Browser] Received response from image generation API:`, JSON.stringify(data, null, 2));

      // Extract images and text from the response
      const content = [];
      
      if (data.candidates && data.candidates.length > 0) {
        const candidate = data.candidates[0];
        
        if (candidate.content && candidate.content.parts) {
          for (const part of candidate.content.parts) {
            if (part.text) {
              content.push({
                type: 'text',
                text: `Generated image for: "${description}"\n\n${part.text}`,
              });
            }
            
            if (part.inlineData && part.inlineData.data) {
              console.error(`[MCP Browser] Found generated image, size: ${part.inlineData.data.length} bytes`);
              
              // Generate unique filename with timestamp
              const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
              const extension = part.inlineData.mimeType === 'image/jpeg' ? 'jpg' : 'png';
              const filename = `generated-${timestamp}.${extension}`;
              // Hardcoded path for generated-images directory
              const imagesDir = '/Users/paulhenry/ys/localbrowser/generated-images';
              const filePath = path.join(imagesDir, filename);
              
              console.error(`[MCP Browser] Attempting to save to: ${filePath}`);
              console.error(`[MCP Browser] process.cwd(): ${process.cwd()}`);
              
              // Ensure directory exists
              if (!fs.existsSync(imagesDir)) {
                fs.mkdirSync(imagesDir, { recursive: true });
                console.error(`[MCP Browser] Created directory: ${imagesDir}`);
              }
              
              // Save image to disk
              try {
                const imageBuffer = Buffer.from(part.inlineData.data, 'base64');
                fs.writeFileSync(filePath, imageBuffer);
                console.error(`[MCP Browser] Image saved to: ${filePath}`);
                
                // Create download URL (assuming HTTP server runs on port 3045)
                const downloadUrl = `http://localhost:3045/download/${filename}`;
                
                content.push({
                  type: 'text',
                  text: `Image saved successfully!\n\nDownload link: ${downloadUrl}\nLocal path: ${filePath}`,
                });
                
                content.push({
                  type: 'image',
                  data: part.inlineData.data,
                  mimeType: part.inlineData.mimeType || 'image/png',
                });
              } catch (saveError) {
                console.error(`[MCP Browser] Error saving image:`, saveError);
                content.push({
                  type: 'text',
                  text: `Generated image but failed to save: ${saveError instanceof Error ? saveError.message : String(saveError)}`,
                });
              }
            }
          }
        }
      }

      if (content.length === 0) {
        content.push({
          type: 'text',
          text: `Image generation request completed for: "${description}"\n\nNo images were returned in the response. This might be due to content policies or model limitations.`,
        });
      }

      return { content };
    } catch (error) {
      console.error(`[MCP Browser] Error generating image:`, error);
      console.error(`[MCP Browser] Error stack:`, error instanceof Error ? error.stack : 'No stack trace');
      return {
        content: [
          {
            type: 'text',
            text: `Error generating image: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }

  private setupErrorHandling(): void {
    this.server.onerror = (error) => {
      console.error('[MCP Error]', error);
    };

    process.on('SIGINT', async () => {
      if (this.browser) {
        await this.browser.close();
      }
      process.exit(0);
    });
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Local Browser MCP Server running on stdio');
  }
}

const server = new BrowserMCPServer();
server.run().catch(console.error);