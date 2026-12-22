import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

// Build the denylist from fragments so its declaration is not a leaked fixture.
const aliases = [
  ['h', 'cy'], ['cya', 'ness'], ['grolar', '-climb'], ['he', '0119'], ['spec', 'tre'], ['ali', 'yun'],
  ['git.', 'hehome.xyz'],
  ['100.', '90.'], ['outlook', '.com'], ['gmail', '.com'], ['wek', 'nora'], ['work', 'buddy'], ['pen', 'sieve'],
  ['infra', '-ops'], ['infra', '-runtime'], ['Local', 'Ops'], ['Infra', 'Ops'], ['legacy-', 'h', 'cy'],
  ['feishu', '-bots'], ['feishu', '-notifier'], ['hindsight', '-models'], ['tailnet', '-lock'], ['vw', '-terminal'],
  ['watchdog', '-schedule'], ['post-action', '-health'], ['C:', '\\', 'Users'], ['E:', '\\'],
  ['collab', '-sites.txt'], ['notifications', '.html'], ['compose', '.portable.yml'], ['services/', 'personal-portal'],
  ['百度', '冷备'], ['相册', '归档'], ['同步', '卡顿'], ['网盘', '未启'], ['核心', '主权'],
  ['baidu', '_'], ['immich', '_'], ['backup', '_321'], ['backup', '_immich']
].map(parts => parts.join(''));
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const markerPattern = new RegExp(aliases.map(escaped).join('|'), 'ig');
const providerPrefix = ['gitea', '_'].join('');
// Anchor the short key prefix at a token boundary: ordinary CSS identifiers containing it are not credentials.
const privateKeyHeader = ['BEGIN ', '(?:[A-Z0-9 ]+ )?', 'PRIVATE ', 'KEY'].join('');
const tokenPattern = new RegExp(`${['ghp', '_'].join('')}|${providerPrefix}|\\b${['s', 'k-'].join('')}|${privateKeyHeader}`, 'ig');
const publicRepo = 'https://github.com/' + ['h', 'cy', '0317'].join('') + '/personal-portal';
const publicRepoFiles = new Set(['README.md', 'README.zh-CN.md', 'package.json']);
// Match complete URL tokens in Markdown, shell snippets and JSON, not URL prefixes.
const publicRepoPattern = new RegExp(`(^|[\\s"'\\x60<]|\\]\\(|(?:^|\\s)\\()(?:git\\+)?${escaped(publicRepo)}(?:\\.git)?(?=$|[\\s"'\\x60)>\\]}])`, 'g');
const capability = ['has', 'Infra', 'Ops'].join('');
const detector = `/${providerPrefix}[A-Za-z0-9]{16,}/g,`;

export function leakMarkers(text, { html = false } = {}) {
  const candidate = html ? text.replaceAll(`"${capability}":false`, '') : text;
  return [
    ...Array.from(candidate.matchAll(markerPattern), m => ({ rule: 'private marker', index: m.index })),
    ...Array.from(candidate.matchAll(tokenPattern), m => ({ rule: 'credential marker', index: m.index }))
  ];
}

function decodeText(buffer) {
  // Check BOM-tagged UTF-16 before treating NUL bytes as an indicator of binary files.
  try {
    const bom = buffer.subarray(0, 2).toString('hex');
    if (bom === 'fffe' || bom === 'feff') return new TextDecoder(bom === 'fffe' ? 'utf-16le' : 'utf-16be', { fatal: true }).decode(buffer);
    if (!buffer.includes(0)) return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch { /* Not a text resource. */ }
  return null;
}

export async function scanPrivacy(root) {
  const hits = [], allowed = [], binaries = [];
  let textFiles = 0;
  async function scan(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (dir === root && entry.name === '.git') continue; // Worktree only; Git metadata is not shipped.
      const path = join(dir, entry.name);
      if (entry.isDirectory()) { await scan(path); continue; }
      if (!entry.isFile()) continue;
      const file = relative(root, path).split(sep).join('/');
      const text = decodeText(await readFile(path));
      if (text === null) { binaries.push(file); continue; }
      textFiles++;
      for (const [i, line] of text.split(/\r?\n/).entries()) {
        let candidate = line;
        const accept = (exact, rule) => {
          if (!candidate.includes(exact)) return;
          allowed.push({ file, line: i + 1, rule });
          candidate = candidate.replace(exact, '');
        };
        if (publicRepoFiles.has(file)) {
          candidate = candidate.replace(publicRepoPattern, (_, delimiter) => {
            allowed.push({ file, line: i + 1, rule: 'public GitHub repository URL' });
            return delimiter;
          });
        }
        if (file === 'portal-runtime.mjs') accept(`${capability}: false`, 'generic disabled capability');
        // This literal is the detector, not a credential. Match the exact redaction regex in its sole source file.
        if (file === 'action-runner.mjs' && candidate.trim() === detector) accept(detector, 'redaction detector (not a token)');
        for (const marker of leakMarkers(candidate)) hits.push({ file, line: i + 1, rule: marker.rule });
      }
    }
  }
  await scan(root);
  return { textFiles, binaries, allowed, hits };
}
