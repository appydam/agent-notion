// Notion API client

const NOTION_API = 'https://api.notion.com/v1';
const NOTION_VERSION = '2022-06-28';

function getToken(): string {
  const token = process.env.NOTION_API_KEY;
  if (!token) {
    throw new Error('NOTION_API_KEY not set');
  }
  return token;
}

async function request<T>(
  endpoint: string,
  method: 'GET' | 'POST' | 'PATCH' = 'GET',
  body?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(`${NOTION_API}${endpoint}`, {
    method,
    headers: {
      'Authorization': `Bearer ${getToken()}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(err.message || `Notion API error: ${res.status}`);
  }

  return res.json() as Promise<T>;
}

// Types for compact output
interface PageResult {
  id: string;
  title: string;
  type: 'page' | 'database';
  url: string;
  lastEdited: string;
}

interface DatabaseItem {
  id: string;
  properties: Record<string, unknown>;
  url: string;
}

// Extract title from Notion page/database object
function extractTitle(obj: Record<string, unknown>): string {
  // For pages with title property
  const props = obj.properties as Record<string, unknown> | undefined;
  if (props) {
    // Check for title property
    for (const [, value] of Object.entries(props)) {
      const v = value as Record<string, unknown>;
      if (v.type === 'title' && Array.isArray(v.title)) {
        return v.title.map((t: { plain_text?: string }) => t.plain_text || '').join('');
      }
    }
  }
  
  // For databases
  const title = obj.title as Array<{ plain_text?: string }> | undefined;
  if (Array.isArray(title)) {
    return title.map(t => t.plain_text || '').join('');
  }
  
  return 'Untitled';
}

// Extract property value to simple format
function extractPropertyValue(prop: Record<string, unknown>): unknown {
  const type = prop.type as string;
  
  switch (type) {
    case 'title':
    case 'rich_text':
      return (prop[type] as Array<{ plain_text?: string }>)?.map(t => t.plain_text).join('') || '';
    case 'number':
      return prop.number;
    case 'select':
      return (prop.select as { name?: string })?.name;
    case 'multi_select':
      return (prop.multi_select as Array<{ name: string }>)?.map(s => s.name);
    case 'date':
      return (prop.date as { start?: string })?.start;
    case 'checkbox':
      return prop.checkbox;
    case 'url':
      return prop.url;
    case 'email':
      return prop.email;
    case 'phone_number':
      return prop.phone_number;
    case 'status':
      return (prop.status as { name?: string })?.name;
    case 'people':
      return (prop.people as Array<{ name?: string }>)?.map(p => p.name);
    case 'relation':
      return (prop.relation as Array<{ id: string }>)?.map(r => r.id);
    default:
      return null;
  }
}

// Search pages and databases
export async function search(query: string, limit = 10): Promise<PageResult[]> {
  const data = await request<{
    results: Array<{
      id: string;
      object: string;
      url: string;
      last_edited_time: string;
      properties?: Record<string, unknown>;
      title?: Array<{ plain_text?: string }>;
    }>;
  }>('/search', 'POST', {
    query,
    page_size: limit,
  });

  return data.results.map(r => ({
    id: r.id,
    title: extractTitle(r as Record<string, unknown>),
    type: r.object === 'database' ? 'database' as const : 'page' as const,
    url: r.url,
    lastEdited: r.last_edited_time,
  }));
}

// Get page content
export async function getPage(pageId: string): Promise<{
  id: string;
  title: string;
  url: string;
  properties: Record<string, unknown>;
  content: string[];
}> {
  // Get page metadata
  const page = await request<{
    id: string;
    url: string;
    properties: Record<string, unknown>;
  }>(`/pages/${pageId}`);

  // Get page blocks (content)
  const blocks = await request<{
    results: Array<{
      type: string;
      [key: string]: unknown;
    }>;
  }>(`/blocks/${pageId}/children`);

  // Extract text content from blocks
  const content: string[] = [];
  for (const block of blocks.results) {
    const blockData = block[block.type] as { rich_text?: Array<{ plain_text?: string }> } | undefined;
    if (blockData?.rich_text) {
      const text = blockData.rich_text.map(t => t.plain_text || '').join('');
      if (text) content.push(text);
    }
  }

  // Simplify properties
  const props: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(page.properties)) {
    props[key] = extractPropertyValue(value as Record<string, unknown>);
  }

  return {
    id: page.id,
    title: extractTitle(page as unknown as Record<string, unknown>),
    url: page.url,
    properties: props,
    content,
  };
}

// Create a page
export async function createPage(opts: {
  parentId: string;
  title: string;
  content?: string;
  isDatabase?: boolean;
}): Promise<{
  id: string;
  url: string;
}> {
  const children: Array<Record<string, unknown>> = [];
  
  if (opts.content) {
    // Add content as paragraph block
    children.push({
      object: 'block',
      type: 'paragraph',
      paragraph: {
        rich_text: [{ type: 'text', text: { content: opts.content } }],
      },
    });
  }

  const body: Record<string, unknown> = {
    parent: opts.isDatabase 
      ? { database_id: opts.parentId }
      : { page_id: opts.parentId },
    properties: opts.isDatabase
      ? { title: { title: [{ text: { content: opts.title } }] } }
      : { title: { title: [{ text: { content: opts.title } }] } },
  };

  if (children.length) {
    body.children = children;
  }

  const page = await request<{ id: string; url: string }>('/pages', 'POST', body);

  return {
    id: page.id,
    url: page.url,
  };
}

// Query a database
export async function queryDatabase(
  databaseId: string,
  opts: { limit?: number; filter?: Record<string, unknown> } = {}
): Promise<DatabaseItem[]> {
  const body: Record<string, unknown> = {
    page_size: opts.limit || 20,
  };
  
  if (opts.filter) {
    body.filter = opts.filter;
  }

  const data = await request<{
    results: Array<{
      id: string;
      url: string;
      properties: Record<string, unknown>;
    }>;
  }>(`/databases/${databaseId}/query`, 'POST', body);

  return data.results.map(r => {
    const props: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(r.properties)) {
      props[key] = extractPropertyValue(value as Record<string, unknown>);
    }
    return {
      id: r.id,
      properties: props,
      url: r.url,
    };
  });
}

// List databases the integration has access to
export async function listDatabases(limit = 20): Promise<Array<{
  id: string;
  title: string;
  url: string;
}>> {
  const data = await request<{
    results: Array<{
      id: string;
      object: string;
      url: string;
      title?: Array<{ plain_text?: string }>;
    }>;
  }>('/search', 'POST', {
    filter: { property: 'object', value: 'database' },
    page_size: limit,
  });

  return data.results.map(r => ({
    id: r.id,
    title: r.title?.map(t => t.plain_text || '').join('') || 'Untitled',
    url: r.url,
  }));
}

// Get database schema
export async function getDatabase(databaseId: string): Promise<{
  id: string;
  title: string;
  url: string;
  properties: Record<string, { type: string; name: string }>;
}> {
  const db = await request<{
    id: string;
    url: string;
    title: Array<{ plain_text?: string }>;
    properties: Record<string, { type: string; name: string }>;
  }>(`/databases/${databaseId}`);

  const props: Record<string, { type: string; name: string }> = {};
  for (const [key, value] of Object.entries(db.properties)) {
    props[key] = { type: value.type, name: value.name };
  }

  return {
    id: db.id,
    title: db.title.map(t => t.plain_text || '').join('') || 'Untitled',
    url: db.url,
    properties: props,
  };
}
