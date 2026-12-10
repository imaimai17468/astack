#!/usr/bin/env node
import { parseArgs } from 'node:util';

import { COMMANDS } from './commands.ts';

function usage(): string {
  const lines = ['使い方: atemplate <command> [options]', '', 'コマンド:'];
  for (const [name, command] of Object.entries(COMMANDS)) lines.push(`  ${name.padEnd(12)} ${command.summary}`);
  lines.push('', '各コマンドの説明: atemplate <command> --help');
  return lines.join('\n');
}

async function main(argv: readonly string[]): Promise<number> {
  const [name, ...rest] = argv;
  if (name === undefined || name === '--help' || name === '-h') {
    console.log(usage());
    return name === undefined ? 2 : 0;
  }
  const command = COMMANDS[name];
  if (command === undefined) {
    console.error(`知らないコマンド: ${name}\n\n${usage()}`);
    return 2;
  }
  if (rest.includes('--help') || rest.includes('-h')) {
    console.log(command.help);
    return 0;
  }
  const { values, positionals } = parseArgs({
    args: [...rest],
    options: command.options,
    allowPositionals: true,
    strict: true,
  });
  return command.run(values as Record<string, string | boolean | string[] | undefined>, positionals);
}

process.exitCode = await main(process.argv.slice(2));
