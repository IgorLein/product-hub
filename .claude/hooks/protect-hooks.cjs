const fs = require('node:fs');
const path = require('node:path');

const input = JSON.parse(fs.readFileSync(0, 'utf8'));

const filePath = input.tool_input?.file_path;

if (!filePath) {
  process.exit(0);
}

const projectDir = process.env.CLAUDE_PROJECT_DIR;

const protectedDirectory = path.resolve(
  projectDir,
  '.claude/hooks'
);

const targetPath = path.resolve(
  input.cwd || projectDir,
  filePath
);

const isProtected =
  targetPath === protectedDirectory ||
  targetPath.startsWith(
    protectedDirectory + path.sep
  );

if (isProtected) {
  console.error(
    'Modification blocked: Claude hook scripts ' +
    'must be maintained manually by the developer.'
  );

  process.exit(2);
}

process.exit(0);