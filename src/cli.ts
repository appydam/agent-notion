#!/usr/bin/env node
import { Command } from 'commander';
import { success, fail, list, wrap } from './output.js';
import * as notion from './notion.js';

const program = new Command();

program
  .name('agent-notion')
  .description('Agent-native CLI for Notion operations')
  .version('1.0.0');

// Search command
program
  .command('search <query>')
  .description('Search pages and databases')
  .option('-l, --limit <n>', 'Max results', '10')
  .action(async (query, opts) => {
    const results = await wrap(
      () => notion.search(query, parseInt(opts.limit)),
      'Check NOTION_API_KEY is set and has access to pages'
    );
    list(results);
  });

// Page commands
const page = program.command('page').description('Manage pages');

page
  .command('get <id>')
  .description('Get page content')
  .action(async (id) => {
    const pageData = await wrap(
      () => notion.getPage(id),
      'Check page ID is valid and integration has access'
    );
    success(pageData);
  });

page
  .command('create')
  .description('Create a new page')
  .requiredOption('--parent <id>', 'Parent page or database ID')
  .requiredOption('--title <title>', 'Page title')
  .option('--content <text>', 'Page content (paragraph)')
  .option('--database', 'Parent is a database (default: page)')
  .action(async (opts) => {
    const created = await wrap(
      () => notion.createPage({
        parentId: opts.parent,
        title: opts.title,
        content: opts.content,
        isDatabase: opts.database,
      }),
      'Check parent ID and integration permissions'
    );
    success(created, `Created page. View at ${created.url}`);
  });

// Database commands
const db = program.command('db').description('Manage databases');

db
  .command('list')
  .description('List accessible databases')
  .option('-l, --limit <n>', 'Max results', '20')
  .action(async (opts) => {
    const databases = await wrap(
      () => notion.listDatabases(parseInt(opts.limit)),
      'Check NOTION_API_KEY is set'
    );
    list(databases);
  });

db
  .command('get <id>')
  .description('Get database schema')
  .action(async (id) => {
    const database = await wrap(
      () => notion.getDatabase(id),
      'Check database ID is valid'
    );
    success(database);
  });

db
  .command('query <id>')
  .description('Query database entries')
  .option('-l, --limit <n>', 'Max results', '20')
  .action(async (id, opts) => {
    const items = await wrap(
      () => notion.queryDatabase(id, { limit: parseInt(opts.limit) }),
      'Check database ID and integration access'
    );
    list(items);
  });

program.parse();
