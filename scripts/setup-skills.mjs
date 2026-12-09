#!/usr/bin/env node
/**
 * Links or installs `.agents/skills/*` so any AI coding tool can discover them.
 *
 * Usage:
 *   node scripts/setup-skills.mjs              # Create .claude/skills -> ../.agents/skills in this repo
 *   node scripts/setup-skills.mjs --global     # Link/copy skills into ~/.claude, ~/.agents, ~/.gemini/antigravity, ~/.codex, ~/.config/opencode
 *   node scripts/setup-skills.mjs --check      # Inspect repo and global skill locations
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SKILLS_SRC = path.join(ROOT, '.agents', 'skills');
const args = new Set(process.argv.slice(2));
const isGlobal = args.has('--global');
const isCheck = args.has('--check');
const useCopy = args.has('--copy');

function listSkills() {
  if (!fs.existsSync(SKILLS_SRC)) {
    throw new Error(`Missing skills directory: ${SKILLS_SRC}`);
  }
  return fs
    .readdirSync(SKILLS_SRC, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(SKILLS_SRC, d.name, 'SKILL.md')))
    .map((d) => d.name)
    .sort();
}

function linkOrCopyDir(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (fs.existsSync(dest)) {
    const stat = fs.lstatSync(dest);
    if (stat.isSymbolicLink()) {
      const target = path.resolve(path.dirname(dest), fs.readlinkSync(dest));
      if (target === path.resolve(src)) return 'already-linked';
      fs.unlinkSync(dest);
    } else {
      return 'exists-skip';
    }
  }
  if (useCopy) {
    fs.cpSync(src, dest, { recursive: true });
    return 'copied';
  }
  const type = process.platform === 'win32' ? 'junction' : 'dir';
  const relOrAbs = process.platform === 'win32' ? src : path.relative(path.dirname(dest), src);
  fs.symlinkSync(relOrAbs, dest, type);
  return 'linked';
}

const skills = listSkills();
console.log(`Found ${skills.length} skills in .agents/skills/: ${skills.join(', ')}`);

if (isCheck) {
  const claudeDir = path.join(ROOT, '.claude', 'skills');
  console.log(`Repo .claude/skills: ${fs.existsSync(claudeDir) ? 'present' : 'not linked'}`);
  const home = os.homedir();
  const globals = [
    ['Claude Code', path.join(home, '.claude', 'skills')],
    ['Agents (.agents)', path.join(home, '.agents', 'skills')],
    ['Antigravity', path.join(home, '.gemini', 'antigravity', 'skills')],
    ['Codex', path.join(home, '.codex', 'skills')],
    ['OpenCode', path.join(home, '.config', 'opencode', 'skills')],
  ];
  for (const [label, dir] of globals) {
    const found = skills.filter((s) => fs.existsSync(path.join(dir, s, 'SKILL.md')));
    console.log(`Global ${label} (${dir}): ${found.length}/${skills.length} installed`);
  }
  process.exit(0);
}

// 1. Always link .claude/skills -> .agents/skills in the repo (unless --global only? No, safe and helpful!)
const claudeSkills = path.join(ROOT, '.claude', 'skills');
const repoRes = linkOrCopyDir(SKILLS_SRC, claudeSkills);
console.log(`Repo .claude/skills: ${repoRes}`);

// 2. Optionally install each skill into global user skill directories
if (isGlobal) {
  const home = os.homedir();
  const targets = [
    ['Claude Code', path.join(home, '.claude', 'skills')],
    ['Agents (.agents)', path.join(home, '.agents', 'skills')],
    ['Antigravity', path.join(home, '.gemini', 'antigravity', 'skills')],
    ['Codex', path.join(home, '.codex', 'skills')],
    ['OpenCode', path.join(home, '.config', 'opencode', 'skills')],
  ];
  for (const [label, dir] of targets) {
    let changed = 0;
    let skipped = 0;
    for (const s of skills) {
      const res = linkOrCopyDir(path.join(SKILLS_SRC, s), path.join(dir, s));
      if (res === 'linked' || res === 'copied') changed++;
      else if (res === 'exists-skip') skipped++;
    }
    console.log(`Global ${label} (${dir}): ${changed} added, ${skipped} already existed`);
  }
}
