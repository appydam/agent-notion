# agent-notion

Agent-native CLI for Notion operations with token-efficient JSON output.

## Installation

```bash
npm install -g agent-notion
# or
npx agent-notion
```

## Setup

```bash
export NOTION_API_KEY=secret_xxxxx
```

Get your API key from [Notion Integrations](https://www.notion.so/my-integrations).

**Important:** After creating an integration, you must share pages/databases with it:
1. Open the page or database in Notion
2. Click "..." menu → "Add connections"
3. Select your integration

## Output Format

All commands return JSON with consistent structure:

```typescript
{
  ok: boolean;      // Success indicator
  data?: T;         // Response payload
  error?: string;   // Error message
  hint?: string;    // Recovery guidance
}
```

## Commands

### Search

```bash
agent-notion search "meeting notes"
agent-notion search "project" --limit 5
```

Returns:
```json
{"ok":true,"data":{"items":[{"id":"xxx","title":"Meeting Notes","type":"page","url":"https://notion.so/...","lastEdited":"2026-02-09T12:00:00Z"}],"count":1}}
```

### Get Page

```bash
agent-notion page get <page-id>
```

Returns page with properties and text content:
```json
{
  "ok": true,
  "data": {
    "id": "xxx",
    "title": "Project Plan",
    "url": "https://notion.so/...",
    "properties": { "Status": "In Progress" },
    "content": ["First paragraph...", "Second paragraph..."]
  }
}
```

### Create Page

```bash
# Create under a page
agent-notion page create --parent <page-id> --title "New Page" --content "Page content here"

# Create in a database
agent-notion page create --parent <database-id> --title "New Entry" --database
```

### List Databases

```bash
agent-notion db list
agent-notion db list --limit 10
```

### Get Database Schema

```bash
agent-notion db get <database-id>
```

Returns database structure:
```json
{
  "ok": true,
  "data": {
    "id": "xxx",
    "title": "Tasks",
    "url": "https://notion.so/...",
    "properties": {
      "Name": { "type": "title", "name": "Name" },
      "Status": { "type": "status", "name": "Status" }
    }
  }
}
```

### Query Database

```bash
agent-notion db query <database-id>
agent-notion db query <database-id> --limit 10
```

Returns simplified entries:
```json
{
  "ok": true,
  "data": {
    "items": [
      {
        "id": "xxx",
        "properties": { "Name": "Task 1", "Status": "Done" },
        "url": "https://notion.so/..."
      }
    ],
    "count": 1
  }
}
```

## Property Extraction

Properties are automatically simplified:
- `title`, `rich_text` → string
- `number` → number
- `select`, `status` → string (option name)
- `multi_select` → string[]
- `date` → ISO date string
- `checkbox` → boolean
- `url`, `email`, `phone_number` → string
- `people` → string[] (names)
- `relation` → string[] (page IDs)

## Agent Integration

```typescript
const result = JSON.parse(execSync('agent-notion search "docs"').toString());
if (result.ok) {
  result.data.items.forEach(item => {
    console.log(`${item.title} (${item.type}): ${item.url}`);
  });
} else {
  console.error(result.error);
}
```

## Error Handling

Errors include hints for recovery:

```json
{"ok":false,"error":"NOTION_API_KEY not set","hint":"Check NOTION_API_KEY is set"}
```

## License

MIT
