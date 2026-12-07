const fs = require('node:fs');
const path = require('node:path');

const input = JSON.parse(fs.readFileSync(0, 'utf8'));

const logDirectory = path.join(__dirname, '../logs');

fs.mkdirSync(logDirectory, { recursive: true });

const entry = {
  timestamp: new Date().toISOString(),
  sessionId: input.session_id,
  event: input.hook_event_name,
  tool: input.tool_name,
};

fs.appendFileSync(
  path.join(logDirectory, 'tool-activity.jsonl'),
  JSON.stringify(entry) + '\n'
);