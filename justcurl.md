# Using the Browser MCP Server with cURL

This guide shows how to use the Local Browser MCP Server directly with cURL commands for testing and automation.

## Prerequisites

1. **Start the HTTP server:**
   ```bash
   npm run build
   npm run start:http
   ```

2. **Verify it's running:**
   ```bash
   curl http://localhost:3045/health
   ```

## Quick Test Endpoints

### Health Check
```bash
curl http://localhost:3045/health
```

### List Available Tools
```bash
curl http://localhost:3045/tools
```

### Quick Tests
```bash
# Navigate to Google
curl http://localhost:3045/test/google

# Take a screenshot
curl http://localhost:3045/test/screenshot
```

## Full MCP Tool Usage

All MCP tools use the `/mcp` endpoint with JSON-RPC format:

### Basic Request Format
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"TOOL_NAME","arguments":{...}},"id":1}' \
  http://localhost:3045/mcp
```

## Navigation Tools

### Navigate to URL
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"navigate_to_url","arguments":{"url":"https://example.com"}},"id":1}' \
  http://localhost:3045/mcp
```

### Go Back
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"go_back","arguments":{"random_string":"test"}},"id":2}' \
  http://localhost:3045/mcp
```

### Go Forward
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"go_forward","arguments":{"random_string":"test"}},"id":3}' \
  http://localhost:3045/mcp
```

### Refresh Page
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"refresh_page","arguments":{"random_string":"test"}},"id":4}' \
  http://localhost:3045/mcp
```

## Screenshot Tools

### Take Screenshot (Viewport)
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"take_screenshot","arguments":{"fullPage":false}},"id":5}' \
  http://localhost:3045/mcp
```

### Take Full Page Screenshot
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"take_screenshot","arguments":{"fullPage":true}},"id":6}' \
  http://localhost:3045/mcp
```

### Screenshot Specific Element
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"take_screenshot","arguments":{"selector":"h1","fullPage":false}},"id":7}' \
  http://localhost:3045/mcp
```

## Interaction Tools

### Click Element
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"click_element","arguments":{"selector":"button","waitFor":1000}},"id":8}' \
  http://localhost:3045/mcp
```

### Type Text
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"type_text","arguments":{"selector":"input[type=\"text\"]","text":"Hello World","clear":true}},"id":9}' \
  http://localhost:3045/mcp
```

### Wait for Element
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"wait_for_element","arguments":{"selector":".loading","timeout":5000}},"id":10}' \
  http://localhost:3045/mcp
```

## Scrolling Tools

### Scroll Down
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"scroll_page","arguments":{"direction":"down","amount":500}},"id":11}' \
  http://localhost:3045/mcp
```

### Scroll Up
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"scroll_page","arguments":{"direction":"up","amount":500}},"id":12}' \
  http://localhost:3045/mcp
```

### Scroll to Top
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"scroll_page","arguments":{"direction":"top"}},"id":13}' \
  http://localhost:3045/mcp
```

### Scroll to Bottom
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"scroll_page","arguments":{"direction":"bottom"}},"id":14}' \
  http://localhost:3045/mcp
```

## Information Tools

### Get Page Info
```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"get_page_info","arguments":{"random_string":"test"}},"id":15}' \
  http://localhost:3045/mcp
```

## AI-Powered Tools

### Generate Images with Google Gemini 2.0 Flash Preview
**Note**: Requires `GOOGLE_AI_KEY` environment variable to be set.

```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"generate_image","arguments":{"description":"a cute cat wearing sunglasses"}},"id":16}' \
  http://localhost:3045/mcp
```

This tool uses Google's latest [Gemini 2.0 Flash Preview Image Generation model](https://ai.google.dev/gemini-api/docs/models#gemini-2.0-flash-preview-image-generation) to generate actual images from text descriptions. 

**Features:**
- Generated images are automatically saved to `generated-images/` directory
- Response includes download links for easy access
- Images are returned as base64-encoded data in the response
- Timestamped filenames prevent conflicts

### Download Generated Images
Access previously generated images via HTTP:

```bash
# Download a specific generated image
curl -o my-image.png http://localhost:3045/download/generated-2024-09-02T17-09-08-123Z.png

# Check available endpoints
curl http://localhost:3045/
```

**Security Features:**
- Only files in `generated-images/` directory are accessible
- Directory traversal protection (blocks `../`, etc.)
- Proper content-type headers for images

## Example Workflows

### Complete Website Test
```bash
# 1. Navigate to website
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"navigate_to_url","arguments":{"url":"https://httpbin.org/forms/post"}},"id":1}' \
  http://localhost:3045/mcp

# 2. Take initial screenshot
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"take_screenshot","arguments":{"fullPage":false}},"id":2}' \
  http://localhost:3045/mcp

# 3. Fill out form
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"type_text","arguments":{"selector":"input[name=\"custname\"]","text":"John Doe"}},"id":3}' \
  http://localhost:3045/mcp

# 4. Click submit button
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"click_element","arguments":{"selector":"input[type=\"submit\"]"}},"id":4}' \
  http://localhost:3045/mcp

# 5. Take final screenshot
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"take_screenshot","arguments":{"fullPage":false}},"id":5}' \
  http://localhost:3045/mcp
```

### Local Development Testing
```bash
# Test your local website
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"navigate_to_url","arguments":{"url":"http://localhost:3000"}},"id":1}' \
  http://localhost:3045/mcp

# Take a screenshot to see how it looks
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"take_screenshot","arguments":{"fullPage":true}},"id":2}' \
  http://localhost:3045/mcp
```

### Image Generation Workflow
```bash
# Generate an image of a landscape
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"generate_image","arguments":{"description":"a beautiful mountain landscape at sunset with a lake"}},"id":1}' \
  http://localhost:3045/mcp

# Generate an image of a product mockup
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"generate_image","arguments":{"description":"modern smartphone mockup on a clean white background"}},"id":2}' \
  http://localhost:3045/mcp
```

## Response Format

All successful responses follow this format:
```json
{
  "success": true,
  "response": {
    "result": {
      "content": [
        {
          "type": "text",
          "text": "Successfully navigated to: https://example.com\nPage title: Example Domain"
        }
      ]
    },
    "jsonrpc": "2.0",
    "id": 1
  }
}
```

For screenshots, the response includes an image:
```json
{
  "success": true,
  "response": {
    "result": {
      "content": [
        {
          "type": "text",
          "text": "Screenshot captured"
        },
        {
          "type": "image",
          "data": "iVBORw0KGgoAAAANSUhEUgAA...",
          "mimeType": "image/png"
        }
      ]
    },
    "jsonrpc": "2.0",
    "id": 2
  }
}
```

## Error Handling

Errors are returned in this format:
```json
{
  "success": true,
  "response": {
    "result": {
      "content": [
        {
          "type": "text",
          "text": "Error: Element not found: .nonexistent"
        }
      ]
    },
    "jsonrpc": "2.0",
    "id": 1
  }
}
```

## Tips

1. **Use jq for pretty JSON**: `curl ... | jq`
2. **Save screenshots**: Extract the base64 data and decode it
3. **Chain commands**: Use the response from one command to inform the next
4. **Test selectors**: Use browser dev tools to test CSS selectors first
5. **Wait for elements**: Use `wait_for_element` before interacting with dynamic content
6. **AI Image Generation**: Requires `GOOGLE_AI_KEY` environment variable
7. **API Rate Limits**: Be mindful of Google AI API quotas and rate limits
8. **Image Data**: Generated images are returned as base64-encoded data in the response

## Browser Modes

- **Visible Mode**: `npm run start:http` - See the browser window
- **Headless Mode**: `npm run start:http:headless` - Browser runs in background

The server uses a separate Chrome profile (`/tmp/chrome-mcp-data`) so it won't interfere with your main Chrome browser.
